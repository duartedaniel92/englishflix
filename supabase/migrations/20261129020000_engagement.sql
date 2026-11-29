-- XP e streak. Funções internas: só as funções do servidor as chamam, e o aluno não tem execute nelas.

-- O valor vem do xp_config; a mesma ação (tipo + referência) rende uma vez só. Devolve o XP ganho.
create function private.award_xp(p_user_id uuid, p_kind text, p_ref_id uuid) returns integer
language plpgsql set search_path = ''
as $$
declare
  points integer;
begin
  select c.amount into strict points from public.xp_config c where c.kind = p_kind;

  insert into public.xp_events (user_id, kind, amount, ref_id)
  values (p_user_id, p_kind, points, p_ref_id)
  on conflict (user_id, kind, ref_id) do nothing;
  if not found then
    return 0;
  end if;

  update public.profiles set xp = xp + points where id = p_user_id;
  return points;
end
$$;

-- Conta o dia pelo calendário de São Paulo. p_at só muda nos testes das bordas do dia.
create function private.touch_streak(p_user_id uuid, p_at timestamptz default now()) returns void
language plpgsql set search_path = ''
as $$
declare
  today date := (p_at at time zone 'America/Sao_Paulo')::date;
begin
  update public.profiles
     set streak_current = case when last_activity_date = today - 1 then streak_current + 1 else 1 end,
         last_activity_date = today
   where id = p_user_id and last_activity_date is distinct from today;

  update public.profiles set streak_best = streak_current where id = p_user_id and streak_current > streak_best;
end
$$;
