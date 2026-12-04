-- Painel admin (Fase 3). As funções do painel são security invoker: o RLS do admin continua valendo.
-- Cada uma junta passos que precisam acontecer juntos e confere o que as tabelas sozinhas não conferem.

-- Questão do quiz e gabarito na mesma transação: questão sem gabarito deixa o quiz indisponível e trava
-- a conclusão do episódio. A opção certa precisa existir. Sem p_id, cria no fim da lista do episódio.
-- Os opcionais têm default null: assim os tipos gerados os marcam como opcionais.
create function public.admin_save_quiz_question(
  p_episode_id uuid, p_prompt text, p_options jsonb, p_correct_option integer, p_id uuid default null
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_id uuid := p_id;
begin
  if not private.is_admin() then
    raise exception 'not_admin';
  end if;
  if not coalesce(
    case when jsonb_typeof(p_options) = 'array' then p_correct_option between 0 and jsonb_array_length(p_options) - 1 end,
    false
  ) then
    raise exception 'invalid_answer_key';
  end if;

  if v_id is null then
    insert into public.quiz_questions (episode_id, position, prompt, options)
    values (
      p_episode_id,
      coalesce((select max(q.position) from public.quiz_questions q where q.episode_id = p_episode_id), 0) + 1,
      p_prompt,
      p_options
    )
    returning id into v_id;
  else
    update public.quiz_questions set prompt = p_prompt, options = p_options where id = v_id;
    if not found then
      raise exception 'question_not_found';
    end if;
  end if;

  insert into public.quiz_answer_keys (question_id, correct_option) values (v_id, p_correct_option)
  on conflict (question_id) do update set correct_option = excluded.correct_option;
  return v_id;
end
$$;
grant execute on function public.admin_save_quiz_question(uuid, text, jsonb, integer, uuid) to authenticated;

-- Questão da prova (da temporada ou do nivelamento) e gabarito juntos, com a regra do sorteio do
-- start_exam: lacuna com respostas aceitas; as outras com uma opção que existe.
create function public.admin_save_exam_question(
  p_type public.exam_question_type, p_prompt text, p_season_id uuid default null, p_placement_level_id uuid default null,
  p_options jsonb default null, p_media_video_id text default null, p_media_start_s integer default null,
  p_media_end_s integer default null, p_correct_option integer default null, p_accepted_answers text[] default null,
  p_id uuid default null
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_id uuid := p_id;
begin
  if not private.is_admin() then
    raise exception 'not_admin';
  end if;
  if not (case when p_type = 'cloze'
               then p_correct_option is null and coalesce(cardinality(p_accepted_answers), 0) > 0
               else p_accepted_answers is null and coalesce(
                      case when jsonb_typeof(p_options) = 'array'
                           then p_correct_option between 0 and jsonb_array_length(p_options) - 1 end,
                      false)
          end) then
    raise exception 'invalid_answer_key';
  end if;

  if v_id is null then
    insert into public.exam_questions (season_id, placement_level_id, type, prompt, options, media_video_id, media_start_s, media_end_s)
    values (p_season_id, p_placement_level_id, p_type, p_prompt, p_options, p_media_video_id, p_media_start_s, p_media_end_s)
    returning id into v_id;
  else
    update public.exam_questions
       set season_id = p_season_id, placement_level_id = p_placement_level_id, type = p_type, prompt = p_prompt,
           options = p_options, media_video_id = p_media_video_id, media_start_s = p_media_start_s, media_end_s = p_media_end_s
     where id = v_id;
    if not found then
      raise exception 'question_not_found';
    end if;
  end if;

  insert into public.exam_answer_keys (question_id, correct_option, accepted_answers)
  values (v_id, p_correct_option, p_accepted_answers)
  on conflict (question_id) do update
    set correct_option = excluded.correct_option, accepted_answers = excluded.accepted_answers;
  return v_id;
end
$$;
grant execute on function public.admin_save_exam_question(
  public.exam_question_type, text, uuid, uuid, jsonb, text, integer, integer, integer, text[], uuid
) to authenticated;

-- Quantas questões a prova da temporada tem e quantas entram no sorteio. "Válida" segue a mesma regra
-- do start_exam (um teste confere as duas juntas); o sorteio exige o dobro das questões da prova.
-- Confere o admin por dentro, como as outras: sem isso, só o RLS das tabelas esconderia o banco do aluno.
create function public.admin_exam_bank(p_season_id uuid) returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_admin';
  end if;
  return (
    select jsonb_build_object(
      'total', count(*),
      'valid', count(*) filter (where case when q.type = 'cloze' then k.accepted_answers is not null
                                           else k.correct_option < jsonb_array_length(q.options) end),
      'needed', 2 * (select s.exam_question_count from public.seasons s where s.id = p_season_id)
    )
      from public.exam_questions q
      left join public.exam_answer_keys k on k.question_id = q.id
     where q.season_id = p_season_id
  );
end
$$;
grant execute on function public.admin_exam_bank(uuid) to authenticated;

-- Ao publicar, quem já concluiu a temporada anterior da trilha ganha a nova. O submit_exam só libera a
-- seguinte que existe na hora: sem isto, quem terminou o conteúdo disponível nunca receberia a temporada
-- publicada depois. Vale também quando uma publicada muda de lugar (nível ou ordem): a anterior dela muda.
-- SECURITY DEFINER: o admin não grava o estado dos alunos.
create function private.release_published_season() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.user_season_state (user_id, season_id, state, source)
  select u.user_id, new.id, 'unlocked', 'exam'
    from public.user_season_state u
   where u.state = 'completed'
     and u.season_id = (
       select p.id
         from public.seasons p join public.levels pl on pl.id = p.level_id
        where p.status = 'published'
          and (pl.position, p.position) < ((select l.position from public.levels l where l.id = new.level_id), new.position)
        order by pl.position desc, p.position desc
        limit 1
     )
  on conflict (user_id, season_id) do nothing;
  return null;
end
$$;

create trigger release_published_season after insert or update of status, level_id, position on public.seasons
  for each row when (new.status = 'published') execute function private.release_published_season();
