-- Prova reprovada não rende XP (decisão do autor, 30/11/2026): só a aprovada rende o de exam e o de
-- season. O resto do submit_exam fica igual ao da migration exam; o replace mantém o grant.
create or replace function public.submit_exam(p_attempt_id uuid, p_answers jsonb) returns jsonb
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

  perform private.touch_streak(me);
  if attempt.passed then
    perform private.award_xp(me, 'exam', attempt.id);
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
