-- Busca do catálogo do aluno (Fase 4): radical em português e em inglês, mais trigram para o erro de digitação.
-- shortcut: sem índice, cada busca lê o texto de todas as temporadas publicadas (ele junta 3 tabelas, e indexar
-- pediria uma coluna mantida por gatilho). Rever quando o B2 for publicado ou passar de uns 1.000 episódios.

create extension if not exists pg_trgm with schema extensions;

-- Temporadas que casam com o termo, da mais relevante para a menos; o app filtra nível e categoria e corta.
-- O texto procurado é o título, a descrição, o título e o canal dos episódios publicados e as categorias, sem
-- caixa nem acento nos dois lados. Entra na lista por um destes caminhos: todas as palavras do termo, pelo
-- radical, num dos idiomas; ou semelhança de trigrams de pelo menos 0,5. Esse limite é o de uma letra errada
-- numa palavra de 7 ou 8 (rotine e routine, negosios e negocios); travel e trabalho, que só começam igual, dão 0,43.
-- A semelhança com o título entra de novo na ordem: quem se chama assim vem antes de quem só cita o termo.
-- SECURITY DEFINER: assim o aluno não precisa de permissão nas funções dos schemas private e extensions. Mas
-- aqui dentro o RLS não vale: quem esconde o rascunho são o season_cards e o filtro dos episódios, e o estado
-- no card é o de quem chama.
create function public.search_seasons(p_query text) returns setof public.season_cards
language sql stable security definer set search_path = ''
as $$
  with term as (
    select t.q, websearch_to_tsquery('portuguese', t.q) as pt, websearch_to_tsquery('english', t.q) as en
      from (select private.normalize_answer(left(p_query, 100)) as q) t
     where t.q <> ''
  ), season as (
    select s.id,
           private.normalize_answer(s.title) as title,
           private.normalize_answer(concat_ws(' ', s.title, s.description,
             (select string_agg(concat_ws(' ', e.title, e.channel_name), ' ')
                from public.episodes e
               where e.season_id = s.id and e.status = 'published'),
             (select string_agg(c.name, ' ')
                from public.season_categories sc join public.categories c on c.id = sc.category_id
               where sc.season_id = s.id)
           )) as body
      from public.seasons s
  )
  select c.*
    from term t
    cross join season s
    join public.season_cards c on c.id = s.id
    cross join lateral (
      select to_tsvector('portuguese', s.body) as pt,
             to_tsvector('english', s.body) as en,
             extensions.word_similarity(t.q, s.body) as similarity
    ) m
   where m.pt @@ t.pt or m.en @@ t.en or m.similarity >= 0.5
   order by extensions.word_similarity(t.q, s.title) + m.similarity + ts_rank(m.pt, t.pt) + ts_rank(m.en, t.en) desc,
            c.level_position, c.position
$$;
grant execute on function public.search_seasons(text) to authenticated;
