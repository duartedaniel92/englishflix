-- Prática: flashcards do vocabulário com repetição espaçada (SM-2 simplificado, ADR 0007). O aluno só lê
-- flashcard_reviews: a revisão passa pela função, que aplica a regra, dá o XP e conta o streak.
-- Erros de regra saem como exceção com um código em inglês (o app traduz para a mensagem da tela).

-- Cartas para revisar: o vocabulário dos episódios que o aluno começou (tem progresso) e ainda pode estudar.
-- Primeiro as vencidas, da mais atrasada para a menos; depois as novas, na ordem da trilha. A que não venceu
-- fica de fora. Lê pelo RLS de quem chama (security invoker).
create function public.due_flashcards(p_limit integer default 20) returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select coalesce(
           jsonb_agg(
             jsonb_build_object('vocabulary_id', c.id, 'term', c.term, 'definition_pt', c.definition_pt, 'example', c.example,
                                'episode_title', c.episode_title, 'is_new', c.is_new)
             order by c.n),
           '[]'::jsonb)
    from (
      select v.id, v.term, v.definition_pt, v.example, e.title as episode_title, r.id is null as is_new,
             row_number() over (order by r.id is null, r.due_at, l.position, s.position, e.position, v.term) as n
        from public.vocabulary v
        join public.episodes e on e.id = v.episode_id
        join public.seasons s on s.id = e.season_id
        join public.levels l on l.id = s.level_id
        join public.episode_progress p on p.episode_id = e.id and p.user_id = (select auth.uid())
        left join public.flashcard_reviews r on r.vocabulary_id = v.id and r.user_id = (select auth.uid())
       where (r.id is null or r.due_at <= now())
         and private.can_study(e.id)
       order by n
       limit least(greatest(coalesce(p_limit, 20), 1), 50)
    ) c
$$;
grant execute on function public.due_flashcards(integer) to authenticated;

-- Revisão de uma carta. Nota 0 = Errei, 1 = Difícil, 2 = Bom, 3 = Fácil (qualidade 1, 3, 4 e 5 do SM-2).
-- A facilidade muda pela fórmula do SM-2 e nunca fica abaixo de 1,3. Errou: a carta recomeça e volta em
-- 10 min. Acertou: 1 dia, depois 6, depois o intervalo anterior × a facilidade nova. Carta que ainda não
-- venceu não muda: clique repetido ou aba velha não mexem na agenda. XP uma vez por carta por dia.
create function public.review_flashcard(p_vocabulary_id uuid, p_grade integer) returns jsonb
language plpgsql strict security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  quality integer;
  card public.flashcard_reviews;
  points integer := 0;
begin
  if p_grade not between 0 and 3 then
    raise exception 'invalid_grade';
  end if;
  -- Só carta do baralho: episódio que o aluno começou e ainda pode estudar (can_study também barra quem
  -- chega sem sessão).
  if not exists (
    select 1
      from public.vocabulary v
      join public.episode_progress p on p.episode_id = v.episode_id and p.user_id = me
     where v.id = p_vocabulary_id and private.can_study(v.episode_id)
  ) then
    raise exception 'flashcard_unavailable';
  end if;

  insert into public.flashcard_reviews (user_id, vocabulary_id) values (me, p_vocabulary_id)
  on conflict (user_id, vocabulary_id) do nothing;
  select * into card from public.flashcard_reviews r where r.user_id = me and r.vocabulary_id = p_vocabulary_id for update;

  if card.due_at <= now() then
    quality := (array[1, 3, 4, 5])[p_grade + 1];
    card.ease := greatest(1.3, card.ease + 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
    if quality < 3 then
      card.repetitions := 0;
      card.interval_days := 0;
      card.due_at := now() + interval '10 minutes';
    else
      card.interval_days := case card.repetitions when 0 then 1 when 1 then 6 else round(card.interval_days * card.ease)::integer end;
      card.repetitions := card.repetitions + 1;
      card.due_at := now() + make_interval(days => card.interval_days);
    end if;
    update public.flashcard_reviews r
       set ease = card.ease, repetitions = card.repetitions, interval_days = card.interval_days, due_at = card.due_at
     where r.id = card.id;

    -- O xp_events dá XP uma vez por referência: a da revisão é o MD5 da carta com o dia de São Paulo.
    points := private.award_xp(me, 'review',
      md5(p_vocabulary_id::text || ':' || to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'))::uuid);
    perform private.touch_streak(me);
  end if;

  return jsonb_build_object('vocabulary_id', card.vocabulary_id, 'due_at', card.due_at, 'interval_days', card.interval_days,
                            'repetitions', card.repetitions, 'ease', card.ease, 'xp', points);
end
$$;
grant execute on function public.review_flashcard(uuid, integer) to authenticated;
