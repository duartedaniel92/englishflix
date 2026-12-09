# Contratos das Fases 4 a 9 — EnglishFlix

Atualização: 08/12/2026. Fonte da regra: [PROMPT_MESTRE.md](PROMPT_MESTRE.md) §4 a §8. Este arquivo é o combinado entre o banco e as telas: as funções abaixo têm exatamente estes nomes, argumentos e formatos de retorno, e os tipos em `lib/database.types.ts` já os descrevem. Quem mudar um contrato muda aqui, nos tipos e nos dois lados.

Decisões do plano da Fase 4 (TASKS.md), tomadas pelas recomendações, com o "finalize" do autor em 08/12: "Começar pelo B1" já na Fase 4; continuar assistindo por episódio; populares sem número; fileira para toda categoria com temporada publicada; listas com limite fixo; capa só de `i.ytimg.com`; card da prova com status real (Fase 7 junto).

## Erros

Toda função lança exceção com um código em inglês na mensagem; o app traduz para `{ code, message }` em PT-BR (`lib/student-errors.ts`). Códigos novos: `placement_done`, `placement_unavailable`, `flashcard_unavailable`, `invalid_grade`, `certificate_not_eligible`, `attempt_not_found`. Os antigos estão no ARCHITECTURE.

## Banco

### Fase 4 — catálogo (migration `20261208120000_catalog_lists.sql`)

- **View `public.season_cards`** (`security_invoker = true`, só temporadas `published`): `id, level_id, level_code, level_position, position, title, description, cover_url` (a capa ou, sem ela, a miniatura do 1º episódio publicado), `featured, published_at, episode_count` (publicados), `category_ids uuid[]`, `my_state` (estado do aluno logado; `null` = bloqueada).
- Listas feitas pelo app sobre a view: Em destaque (`featured`), Lançamentos (`published_at` nos últimos 30 dias), por categoria (`category_ids` contém), Minha lista (ids da `my_list`).
- `continue_watching(p_limit int default 12)` → `table(season_id, season_title, episode_id, episode_title, episode_position, position_s, watched_pct, duration_s, start_s, thumbnail_url, updated_at)`, `security invoker`. Uma linha por temporada liberada (não concluída) em que o aluno tem progresso: o episódio mexido por último, se não concluído; se concluído, o próximo publicado ainda não concluído (com `position_s` 0). Temporada sem nada a fazer fica fora. Ordem: `updated_at` desc.
- `popular_seasons(p_limit int default 12)` → `setof uuid`, `security definer`: temporadas publicadas com mais alunos distintos com progresso nos últimos 30 dias. Não devolve contagem.
- `recommended_seasons(p_limit int default 12)` → `setof uuid`, `security invoker`: nível = `profiles.current_level_id`; sem ele, o da temporada liberada mais adiantada; sem ela, o primeiro nível. Temporadas publicadas desse nível que o aluno não concluiu, pela ordem.
- `search_seasons(p_query text, p_level_id uuid default null, p_category_id uuid default null, p_limit int default 30)` → `setof uuid`, `security invoker`, na ordem da relevância. Procura no título e descrição da temporada, títulos e canais dos episódios publicados e nomes das categorias; sem caixa e sem acento; tolera erro de digitação (trigram). Texto vazio com filtro devolve o filtro pela ordem da trilha.
- Índice `episode_progress (user_id, updated_at desc)`.

### Fase 6 — prática (migration `20261208120100_practice.sql`)

- `due_flashcards(p_limit int default 20)` → `table(vocabulary_id, term, definition_pt, example, episode_id, episode_title, due_at, is_new)`, `security invoker`. Cartas do vocabulário dos episódios que o aluno já abriu (tem `episode_progress`) e ainda pode estudar; vencidas (`due_at <= now()`) primeiro, depois as novas.
- `review_flashcard(p_vocabulary_id uuid, p_grade int)` → `jsonb { vocabulary_id, due_at, interval_days, repetitions, ease, xp }`, `security definer`. Nota 0 = errei, 1 = difícil, 2 = bom, 3 = fácil (SM-2 com qualidade 1, 3, 4, 5). Errou: repetições 0 e volta em 10 min. Acertou: 1 dia, 6 dias, depois intervalo × facilidade. Facilidade nunca abaixo de 1,3. XP `review` uma vez por carta por dia (São Paulo) e streak. Erros: `invalid_grade`, `flashcard_unavailable`.
- Shadowing e escrita: o aluno grava `shadowing_done` e `writing_text` direto (privilégio de coluna e RLS da Fase 1). As tarefas obrigatórias para concluir o episódio são o vídeo e o quiz (prompt §4); shadowing e escrita são marcadas, não obrigatórias.

### Fase 7 — prova e nivelamento (migration `20261208120200_placement.sql`)

- `exam_status(p_season_id uuid)` → `jsonb`, `security definer` (conta o banco da prova sem expô-lo):
  `{ state: "locked"|"unlocked"|"completed", completed_episodes, total_episodes, required_episodes, eligible, available, cooldown_until, open_attempt: {id, expires_at}|null, last_score, best_score, passed, previous_season: {id, title}|null }`. Mesma regra do `start_exam`. Temporada não publicada: exceção `season_locked`.
- `start_placement()` → mesmo formato do `start_exam` (`{ attempt_id, expires_at, answers, questions[] }`), `kind = 'placement'`, até 6 questões por nível com questões válidas, 40 min, retoma a aberta. Erros: `placement_done` (já fez ou recusou), `placement_unavailable`, `exam_in_progress`.
- `submit_placement(p_attempt_id uuid, p_answers jsonb)` → `{ attempt_id, score, level_id, level_code, season_id, results: [{question_id, correct}] }`. Passa no nível com ≥ 70% das questões dele; o resultado é o primeiro nível não passado (todos passados: o último). Temporadas publicadas dos níveis abaixo ficam `completed` (`source = placement`); a primeira publicada do nível do resultado em diante fica `unlocked`; sem conteúdo lá, a última publicada fica `unlocked`. Grava `placement_done` e `current_level_id`. Rascunho: `exam_attempts.answers`, como na prova.
- `start_track()` passa a gravar `placement_done = true` (recusar o nivelamento é definitivo).
- `exam_review(p_attempt_id uuid)` → `{ attempt_id, kind, season_id, score, passed, submitted_at, questions: [{ id, type, prompt, options, media_video_id, media_start_s, media_end_s, answer, correct }] }`, `security definer`: só a tentativa enviada do próprio aluno (prova ou nivelamento), na ordem do sorteio, com a resposta dele e se acertou; nunca a resposta certa. Serve à revisão dos erros numa visita posterior (o aluno não lê `exam_questions`). Erro: `attempt_not_found`.
- Tentativa vencida: `submit_placement` trata o atraso como o `submit_exam` (aceita o envio até 2 min depois do prazo; depois, corrige o rascunho salvo). Uma tentativa aberta, vencida ou não, bloqueia começar outra (`exam_in_progress`); o app a fecha enviando o rascunho antes de oferecer uma nova.
- Rascunho da prova: o app grava `exam_attempts.answers` direto (RLS da Fase 1).

### Fase 8 — engajamento (migration `20261208120300_engagement_week.sql`)

- Tabela `public.study_days (user_id, day date, seconds int)`, RLS de leitura do dono. `record_progress` passa a somar nela os segundos a mais de vídeo assistido (aumento do `watched_pct` × duração do trecho), no dia de São Paulo.
- `my_week()` → `{ goal_minutes, seconds, streak_current, streak_best, days: [{day, seconds}] }`, semana de segunda a domingo (São Paulo).
- Medalha de temporada criada sozinha ao publicar (gatilho), com as publicadas de antes preenchidas.
- `issue_certificate(p_level_id uuid)` → `{ code, level_code, issued_at }`. Exige o nível com temporada publicada e todas as publicadas dele concluídas. Repetir devolve o mesmo. Código: 12 caracteres `[0-9A-F]` de `gen_random_uuid()`. Erro: `certificate_not_eligible`.
- `verify_certificate(p_code text)` → `{ display_name, level_code, issued_at }` ou `null`. Execute só para `service_role`: a página pública chama pelo servidor com `createAdminClient()` (`lib/supabase/admin.ts`), e o visitante continua sem acesso a nenhuma função (guarda do CONSTRAINTS).

## Rotas do app

| Rota | Fase | Conteúdo |
| --- | --- | --- |
| `/` (logado) | 4 | Cabeçalho `Olá, {nome}` (o E2E depende dele); chamada ao nivelamento ou "Começar pelo B1" se o aluno não tem trilha; fileiras: Continuar assistindo, Recomendado para você, Em destaque, Lançamentos, Mais populares, Minha lista, uma por categoria. Fileira vazia some |
| `/busca?q=&nivel=&categoria=` | 4 | Formulário GET; parâmetro inválido é ignorado |
| `/temporadas/[id]` | 4, 7 | Episódios com progresso, estado, o que falta, card da prova (`exam_status`), Minha lista otimista |
| `/episodios/[id]` | 5, 6 | Player facade (`youtube-nocookie.com`), posição salva a cada ~10 s e ao pausar, retomada; abas Tarefas (quiz, shadowing), Vocabulário, Escrita; denunciar vídeo |
| `/flashcards` | 6 | Revisão com as 4 notas |
| `/nivelamento` | 7 | Começar, responder (rascunho salvo, timer), enviar com confirmação, resultado; ou recusar e começar do B1 |
| `/temporadas/[id]/prova` | 7 | Começar ou retomar, timer, rascunho, confirmação, resultado e revisão dos erros (também depois de recarregar, por `exam_review`), espera; fecha a tentativa vencida antes de oferecer outra |
| `/perfil` | 8 | Streak, meta da semana, XP, medalhas, certificados (emitir e baixar o PDF), conta |
| `/certificados/[code]/pdf` | 8 | PDF do certificado (só o dono) |
| `/certificado/[code]` | 8 | Verificação pública |
| `/api/cron/revalidar-videos` | 9 | Cron da Vercel (com `CRON_SECRET`): revalida os vídeos no YouTube em lotes de 50 e marca `is_broken`; também mantém o Supabase acordado |
