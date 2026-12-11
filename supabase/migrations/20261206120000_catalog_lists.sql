-- Listas do catálogo do aluno (Fase 4): o card da temporada e as fileiras da home.
-- Cada função devolve os cards já na ordem da fileira; o app só corta no tamanho que mostra.
-- shortcut: cada lista sai inteira do banco e o app aplica o limite; com milhares de temporadas, paginar por cursor aqui.

-- Card de temporada: uma linha por temporada publicada, com o estado de quem consulta (null = bloqueada).
-- security_invoker: vale o RLS de quem consulta (sem ele, a view roda como o dono e o advisor 0010 é ERROR).
-- Ainda assim filtra a publicada e o próprio aluno: o admin lê rascunhos pelo RLS, e o popular_seasons
-- (SECURITY DEFINER) lê a view sem RLS.
create view public.season_cards with (security_invoker = true) as
select s.id,
       s.title,
       -- Sem capa, a miniatura do primeiro episódio publicado que tem uma.
       coalesce(s.cover_url, (
         select e.thumbnail_url
           from public.episodes e
          where e.season_id = s.id and e.status = 'published' and e.thumbnail_url is not null
          order by e.position
          limit 1
       )) as cover,
       s.level_id,
       l.code as level_code,
       l.position as level_position,
       s.position,
       s.featured,
       s.published_at,
       array(
         select c.slug
           from public.season_categories sc join public.categories c on c.id = sc.category_id
          where sc.season_id = s.id
          order by c.slug
       ) as category_slugs,
       u.state::text as state
  from public.seasons s
  join public.levels l on l.id = s.level_id
  left join public.user_season_state u on u.season_id = s.id and u.user_id = (select auth.uid())
 where s.status = 'published';
grant select on public.season_cards to authenticated;

-- Lançamentos: publicadas nos últimos 30 dias, da mais nova para a mais antiga.
create function public.launch_seasons() returns setof public.season_cards
language sql stable security invoker set search_path = ''
as $$
  select c.*
    from public.season_cards c
   where c.published_at >= now() - interval '30 days'
   order by c.published_at desc, c.level_position, c.position
$$;
grant execute on function public.launch_seasons() to authenticated;

-- Continuar assistindo: temporadas liberadas (não concluídas) em que o aluno tem progresso num episódio
-- publicado, da atividade mais recente para a mais antiga.
create function public.continue_watching() returns setof public.season_cards
language sql stable security invoker set search_path = ''
as $$
  select c.*
    from public.season_cards c
    join (
      select e.season_id, max(p.updated_at) as last_activity
        from public.episode_progress p
        join public.episodes e on e.id = p.episode_id
       where p.user_id = (select auth.uid()) and e.status = 'published'
       group by e.season_id
    ) a on a.season_id = c.id
   where c.state = 'unlocked'
   order by a.last_activity desc, c.level_position, c.position
$$;
grant execute on function public.continue_watching() to authenticated;

-- Recomendado para o nível: o da temporada liberada mais adiantada na trilha; sem ela, o nível do perfil;
-- sem ele, o primeiro nível com temporada publicada. Devolve as do nível que o aluno não concluiu, na ordem da trilha.
create function public.recommended_seasons() returns setof public.season_cards
language sql stable security invoker set search_path = ''
as $$
  select c.*
    from public.season_cards c
   where c.level_id = coalesce(
           (select u.level_id from public.season_cards u where u.state = 'unlocked'
             order by u.level_position desc, u.position desc limit 1),
           (select p.current_level_id from public.profiles p where p.id = (select auth.uid())),
           (select f.level_id from public.season_cards f order by f.level_position, f.position limit 1)
         )
     and c.state is distinct from 'completed'
   order by c.level_position, c.position
$$;
grant execute on function public.recommended_seasons() to authenticated;

-- Minha lista: as temporadas publicadas que o aluno guardou, da adicionada por último.
create function public.my_list_seasons() returns setof public.season_cards
language sql stable security invoker set search_path = ''
as $$
  select c.*
    from public.my_list m
    join public.season_cards c on c.id = m.season_id
   where m.user_id = (select auth.uid())
   order by m.created_at desc, c.level_position, c.position
$$;
grant execute on function public.my_list_seasons() to authenticated;

-- Mais populares: temporadas publicadas com mais alunos distintos ativos nos últimos 30 dias (pelo menos um).
-- SECURITY DEFINER: o RLS esconde do aluno o progresso dos outros, e contar exige vê-lo. Por isso devolve
-- só os cards, na ordem: nem a contagem nem quem estudou saem daqui, e o estado no card é o de quem chama.
create function public.popular_seasons() returns setof public.season_cards
language sql stable security definer set search_path = ''
as $$
  select c.*
    from public.season_cards c
    join (
      select e.season_id, count(distinct p.user_id) as students
        from public.episode_progress p
        join public.episodes e on e.id = p.episode_id
       where p.updated_at >= now() - interval '30 days'
       group by e.season_id
    ) a on a.season_id = c.id
   order by a.students desc, c.level_position, c.position
$$;
grant execute on function public.popular_seasons() to authenticated;

-- Os populares filtram a atividade dos últimos 30 dias.
create index episode_progress_updated_at_idx on public.episode_progress (updated_at);
