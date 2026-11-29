-- LGPD: exportar e excluir os próprios dados.

-- A auditoria da denúncia fica só no tratamento do admin. Com o gatilho em qualquer update, a
-- cascata da exclusão de conta (user_id vira null) era registrada em nome do próprio aluno, que já
-- não existe, e a chave estrangeira do audit_log barrava a exclusão.
drop trigger audit_change on public.video_reports;
create trigger audit_change after update of status, resolved_at on public.video_reports
  for each row execute function private.audit_change();

-- Exporta em JSON tudo o que o aluno tem guardado. Roda com o RLS de quem chama (security invoker)
-- e ainda filtra pelo dono, porque o admin lê as denúncias de todos e exportaria as dos outros.
-- O e-mail vem do JWT: o aluno não lê auth.users.
create function public.export_my_data() returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object(
    'exported_at', now(),
    'email', auth.jwt() ->> 'email',
    'profile', (select to_jsonb(p) from public.profiles p where p.id = auth.uid()),
    'user_season_state', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.user_season_state t where t.user_id = auth.uid()),
    'episode_progress', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.episode_progress t where t.user_id = auth.uid()),
    'flashcard_reviews', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.flashcard_reviews t where t.user_id = auth.uid()),
    'my_list', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.my_list t where t.user_id = auth.uid()),
    'exam_attempts', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.exam_attempts t where t.user_id = auth.uid()),
    'xp_events', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.xp_events t where t.user_id = auth.uid()),
    'user_badges', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.user_badges t where t.user_id = auth.uid()),
    'certificates', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.certificates t where t.user_id = auth.uid()),
    'video_reports', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.video_reports t where t.user_id = auth.uid())
  )
$$;
grant execute on function public.export_my_data() to authenticated;

-- Exclui a conta de quem chama. O perfil e os dados do aluno vão junto em cascata; as denúncias
-- ficam anônimas para o admin ainda tratar o vídeo. SECURITY DEFINER: só assim alcança auth.users.
create function public.delete_my_account() returns void
language sql security definer set search_path = ''
as $$
  delete from auth.users where id = auth.uid()
$$;
grant execute on function public.delete_my_account() to authenticated;
