-- Trilha, progresso do vídeo e quiz do episódio. O aluno não escreve watched_pct, quiz_score nem
-- completed_at direto (privilégio de coluna): só por estas funções, que validam a sessão e a regra.
-- Erros de regra saem como exceção com um código em inglês (o app traduz para a mensagem da tela).

-- record_progress divide pela duração do trecho do episódio: ela precisa ser positiva.
alter table public.episodes
  add constraint episodes_clip_not_empty check (start_s is null or start_s < coalesce(end_s, duration_s));

-- "Começar do zero": libera a primeira temporada publicada da trilha. Repetir não muda nada.
create function public.start_track() returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  first_season uuid;
begin
  if me is null then
    raise exception 'not_authenticated';
  end if;

  select s.id into first_season
    from public.seasons s join public.levels l on l.id = s.level_id
   where s.status = 'published'
   order by l.position, s.position
   limit 1;
  if first_season is null then
    raise exception 'track_unavailable';
  end if;

  insert into public.user_season_state (user_id, season_id, state, source)
  values (me, first_season, 'unlocked', 'start')
  on conflict (user_id, season_id) do nothing;
  return first_season;
end
$$;
grant execute on function public.start_track() to authenticated;

-- Conclui o episódio com o vídeo assistido (min_watched_pct da temporada) e o quiz feito, quando o
-- episódio tem quiz: um episódio publicado sem quiz não pode travar o aluno. XP e streak na 1ª vez.
create function private.complete_episode(p_user_id uuid, p_episode_id uuid) returns void
language plpgsql set search_path = ''
as $$
begin
  update public.episode_progress p
     set completed_at = now()
    from public.episodes e
    join public.seasons s on s.id = e.season_id
   where e.id = p.episode_id
     and p.user_id = p_user_id and p.episode_id = p_episode_id and p.completed_at is null
     and p.watched_pct >= s.min_watched_pct
     and (p.quiz_score is not null or not exists (select 1 from public.quiz_questions q where q.episode_id = p.episode_id));
  if found then
    perform private.award_xp(p_user_id, 'episode', p_episode_id);
    perform private.touch_streak(p_user_id);
  end if;
end
$$;

-- Progresso do vídeo (o app envia a cada ~10 s e ao pausar). watched_pct nunca diminui e não passa
-- do que o tempo real permite desde o primeiro registro do episódio: 2x a velocidade, mais 30 s de
-- folga. O limite é sobre o tempo total, então disparar envios seguidos não adianta.
create function public.record_progress(p_episode_id uuid, p_position_s integer, p_watched_pct numeric)
returns public.episode_progress
language plpgsql strict security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  clip_s integer;
  progress public.episode_progress;
begin
  -- can_study também barra quem chega sem sessão.
  if not private.can_study(p_episode_id) then
    raise exception 'episode_unavailable';
  end if;

  select coalesce(e.end_s, e.duration_s) - coalesce(e.start_s, 0) into clip_s
    from public.episodes e where e.id = p_episode_id;

  insert into public.episode_progress (user_id, episode_id) values (me, p_episode_id)
  on conflict (user_id, episode_id) do nothing;

  update public.episode_progress p
     set position_s = p_position_s,
         watched_pct = greatest(p.watched_pct, least(p_watched_pct, 100, (2 * extract(epoch from now() - p.created_at) + 30) * 100 / clip_s))
   where p.user_id = me and p.episode_id = p_episode_id;

  perform private.complete_episode(me, p_episode_id);

  select * into progress from public.episode_progress p where p.user_id = me and p.episode_id = p_episode_id;
  return progress;
end
$$;
grant execute on function public.record_progress(uuid, integer, numeric) to authenticated;

-- Quiz do episódio: corrige no servidor e guarda a melhor nota. Como é prática, a resposta traz a
-- opção certa de cada questão; o gabarito da prova, ao contrário, nunca sai do banco.
create function public.submit_quiz(p_episode_id uuid, p_answers jsonb) returns jsonb
language plpgsql strict security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  score integer;
  results jsonb;
begin
  if not private.can_study(p_episode_id) then
    raise exception 'episode_unavailable';
  end if;

  select round(100.0 * count(*) filter (where g.correct) / nullif(count(*), 0)),
         jsonb_agg(jsonb_build_object('question_id', g.id, 'correct', g.correct, 'correct_option', g.correct_option) order by g.position)
    into score, results
    from (
      select q.id, q.position, k.correct_option,
             (p_answers -> q.id::text) is not distinct from to_jsonb(k.correct_option) as correct
        from public.quiz_questions q join public.quiz_answer_keys k on k.question_id = q.id
       where q.episode_id = p_episode_id
    ) g;
  if score is null then
    raise exception 'quiz_unavailable';
  end if;

  insert into public.episode_progress (user_id, episode_id, quiz_score) values (me, p_episode_id, score)
  on conflict (user_id, episode_id) do update set quiz_score = greatest(public.episode_progress.quiz_score, excluded.quiz_score);

  perform private.award_xp(me, 'quiz', p_episode_id);
  perform private.touch_streak(me);
  perform private.complete_episode(me, p_episode_id);
  return jsonb_build_object('score', score, 'results', results);
end
$$;
grant execute on function public.submit_quiz(uuid, jsonb) to authenticated;
