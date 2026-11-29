-- Prova da temporada: sorteio, correção e desbloqueio, tudo no servidor. O aluno não lê o banco de
-- questões nem os gabaritos (RLS): recebe só as questões sorteadas, sem resposta, e a correção diz
-- o que ele errou, sem mostrar a resposta certa.

create extension if not exists unaccent with schema extensions;

-- Lacuna: compara sem caixa, espaços e acentos. O dicionário vai com o schema porque o search_path é vazio.
create function private.normalize_answer(p_text text) returns text
language sql stable set search_path = ''
as $$
  select lower(trim(regexp_replace(extensions.unaccent('extensions.unaccent'::regdictionary, p_text), '\s+', ' ', 'g')))
$$;

-- Libera a seguinte da trilha: a próxima publicada do mesmo nível ou, no fim dele, a primeira
-- publicada do nível seguinte.
create function private.unlock_next_season(p_user_id uuid, p_season_id uuid) returns void
language sql set search_path = ''
as $$
  insert into public.user_season_state (user_id, season_id, state, source)
  select p_user_id, n.id, 'unlocked', 'exam'
    from public.seasons cur
    join public.levels cur_level on cur_level.id = cur.level_id
    cross join public.seasons n
    join public.levels n_level on n_level.id = n.level_id
   where cur.id = p_season_id
     and n.status = 'published'
     and (n_level.position, n.position) > (cur_level.position, cur.position)
   order by n_level.position, n.position
   limit 1
  on conflict (user_id, season_id) do nothing
$$;

-- Começa a prova da temporada ou retoma a tentativa aberta dela. Exige a temporada liberada, a
-- espera cumprida depois de reprovar, exam_eligibility_pct dos episódios concluídos e o banco com o
-- dobro das questões sorteadas. Devolve as questões sem resposta, na ordem do sorteio, e o rascunho.
create function public.start_exam(p_season_id uuid) returns jsonb
language plpgsql strict security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  season public.seasons;
  attempt public.exam_attempts;
  pool uuid[];
begin
  select s.* into season
    from public.seasons s join public.user_season_state u on u.season_id = s.id
   where s.id = p_season_id and s.status = 'published' and u.user_id = me and u.state = 'unlocked';
  if not found then
    raise exception 'season_locked';
  end if;

  -- Uma tentativa aberta por vez, e uma vencida também conta: o app a fecha com o submit_exam, que
  -- corrige o rascunho. Corrigir aqui não daria: um erro depois desfaria a correção.
  select * into attempt from public.exam_attempts a where a.user_id = me and a.submitted_at is null;
  if attempt.id is not null and (attempt.season_id is distinct from p_season_id or now() > attempt.expires_at) then
    raise exception 'exam_in_progress';
  end if;

  if attempt.id is null then
    if exists (
      select 1 from public.exam_attempts a
       where a.user_id = me and a.season_id = p_season_id and not a.passed
         and a.submitted_at > now() - make_interval(hours => season.retake_cooldown_hours)
    ) then
      raise exception 'exam_cooldown';
    end if;

    if (select count(p.completed_at) * 100 < season.exam_eligibility_pct * count(*)
          from public.episodes e
          left join public.episode_progress p on p.episode_id = e.id and p.user_id = me
         where e.season_id = p_season_id and e.status = 'published') then
      raise exception 'exam_not_eligible';
    end if;

    -- Só entra no sorteio questão com gabarito que serve para ela: lacuna com respostas aceitas; as
    -- outras com uma das opções. Sem isso, nenhuma resposta acertaria e o aluno perderia o ponto.
    pool := array(
      select q.id from public.exam_questions q join public.exam_answer_keys k on k.question_id = q.id
       where q.season_id = p_season_id
         and case when q.type = 'cloze' then k.accepted_answers is not null
                  else k.correct_option < jsonb_array_length(q.options) end
    );
    if cardinality(pool) < 2 * season.exam_question_count then
      raise exception 'exam_unavailable';
    end if;

    insert into public.exam_attempts (user_id, season_id, question_ids, expires_at)
    values (
      me,
      p_season_id,
      array(select id from unnest(pool) id order by random() limit season.exam_question_count),
      now() + make_interval(mins => season.exam_time_limit_minutes)
    )
    returning * into attempt;
  end if;

  return jsonb_build_object(
    'attempt_id', attempt.id,
    'expires_at', attempt.expires_at,
    'answers', attempt.answers,
    'questions', (
      select jsonb_agg(jsonb_build_object(
               'id', q.id, 'type', q.type, 'prompt', q.prompt, 'options', q.options,
               'media_video_id', q.media_video_id, 'media_start_s', q.media_start_s, 'media_end_s', q.media_end_s
             ) order by o.n)
        from unnest(attempt.question_ids) with ordinality o(id, n)
        join public.exam_questions q on q.id = o.id
    )
  );
end
$$;
grant execute on function public.start_exam(uuid) to authenticated;

-- Envia a prova. Vale até 2 min depois do prazo (tolerância de rede); depois disso, corrige o
-- rascunho salvo a tempo e ignora o envio atrasado. Passou: conclui a temporada, libera a próxima,
-- dá o XP da temporada e a medalha. Devolve a nota e, por questão, só se acertou.
create function public.submit_exam(p_attempt_id uuid, p_answers jsonb) returns jsonb
language plpgsql strict security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  attempt public.exam_attempts;
  graded jsonb;
  points integer;
begin
  select * into attempt from public.exam_attempts a
   where a.id = p_attempt_id and a.user_id = me and a.kind = 'season' and a.submitted_at is null
   for update;
  if not found then
    raise exception 'attempt_not_open';
  end if;

  if now() > attempt.expires_at + interval '2 minutes' then
    p_answers := attempt.answers;
  end if;

  -- A nota arredonda para baixo: 66,7% vira 66, e quem ficou abaixo do mínimo não passa.
  select coalesce(jsonb_agg(jsonb_build_object('question_id', c.id, 'correct', c.correct) order by c.n), '[]'),
         floor(100.0 * count(*) filter (where c.correct) / greatest(count(*), 1))
    into graded, points
    from (
      select o.id, o.n,
             coalesce(case q.type
               when 'cloze' then private.normalize_answer(p_answers ->> o.id::text)
                                 in (select private.normalize_answer(accepted) from unnest(k.accepted_answers) accepted)
               else (p_answers -> o.id::text) = to_jsonb(k.correct_option)
             end, false) as correct
        from unnest(attempt.question_ids) with ordinality o(id, n)
        join public.exam_questions q on q.id = o.id
        join public.exam_answer_keys k on k.question_id = o.id
    ) c;

  -- A espera conta do envio ou, se ele veio atrasado, do fim do prazo.
  update public.exam_attempts a
     set answers = p_answers,
         results = graded,
         score = points,
         passed = points >= (select s.exam_pass_score from public.seasons s where s.id = a.season_id),
         submitted_at = least(now(), a.expires_at)
   where a.id = attempt.id
  returning * into attempt;

  perform private.award_xp(me, 'exam', attempt.id);
  perform private.touch_streak(me);
  if attempt.passed then
    update public.user_season_state set state = 'completed', completed_at = now()
     where user_id = me and season_id = attempt.season_id;
    perform private.unlock_next_season(me, attempt.season_id);
    perform private.award_xp(me, 'season', attempt.season_id);
    insert into public.user_badges (user_id, badge_id)
    select me, b.id from public.badges b where b.season_id = attempt.season_id
    on conflict (user_id, badge_id) do nothing;
  end if;

  return jsonb_build_object('attempt_id', attempt.id, 'score', attempt.score, 'passed', attempt.passed, 'results', attempt.results);
end
$$;
grant execute on function public.submit_exam(uuid, jsonb) to authenticated;
