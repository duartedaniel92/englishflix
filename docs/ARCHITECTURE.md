# ARCHITECTURE — EnglishFlix

Status: Fase 6 (tarefas do episódio). Atualização: 16/12/2026. Marcação: **implementado** (existe e foi verificado) ou **planejado** (fase indicada).

Decisões registradas em [`adr/`](adr/). Fonte da especificação: [PROMPT_MESTRE.md](PROMPT_MESTRE.md) §2, §5, §6 e §8.

## Visão geral

```mermaid
flowchart LR
  A["Navegador / PWA"] -->|"RSC + Server Actions"| N["Next.js na Vercel"]
  A -->|"iframe youtube-nocookie.com"| Y["Player do YouTube"]
  N -->|"@supabase/ssr, cookies httpOnly"| S[("Supabase: Postgres + RLS + funções, Auth")]
  N -->|"videos.list, chave só no servidor"| YA["YouTube Data API v3"]
  N --> U["Upstash Ratelimit"]
  N --> T["Cloudflare Turnstile"]
  G["GitHub Actions"] -->|"CI + pg_dump agendado"| S
```

- **Regra de negócio fica no Postgres:** funções `SECURITY DEFINER` com `search_path` fixo + RLS em todas as tabelas. O Next.js orquestra, valida com Zod e renderiza.
- **Sem servidor separado:** Server Actions e Route Handlers fazem o papel de API.
- **Vídeo não passa pelo servidor:** o navegador toca o player oficial do YouTube; o servidor só consulta metadados.

## Stack e decisões

| Camada | Tecnologia | Motivo | Limitação | Status |
| --- | --- | --- | --- | --- |
| Framework | Next.js (App Router) + TypeScript estrito | Server Components por padrão, pouco JS no cliente | Versão nova: ler `node_modules/next/dist/docs` | Implementado (Fase 0) |
| Estilo | Tailwind CSS + shadcn/ui | Tokens centralizados em `app/globals.css` | — | Implementado (Fase 0) |
| Banco e Auth | Supabase (Postgres, Auth, RLS) | RLS e funções SQL resolvem autorização perto do dado | Plano gratuito pausa por inatividade, sem recuperação pontual | Implementado (Fase 1): esquema, RLS e funções; projeto de dev em São Paulo ([ADR 0002](adr/0002-supabase-remoto-e-testes-no-ci.md)) |
| Validação | Zod em toda fronteira | Tipo e regra no mesmo lugar | — | Env na Fase 0 |
| Testes | Vitest (unitários e banco com PGlite) + Playwright | Comportamento, não implementação; banco testado sem Docker ([ADR 0003](adr/0003-testes-e-deploy-do-banco.md)) | E2E só em fluxo crítico; o PGlite é um dublê (o Postgres real do Supabase valida no CI) | Fase 0 (unitários e E2E); Fase 1 (banco) |
| Hospedagem | Vercel (Hobby) e Supabase em São Paulo ([ADR 0004](adr/0004-regiao-sao-paulo.md)) | Preview por PR; banco e funções perto do aluno | Uso não comercial; funções vão para `gru1` na Fase 2 | Fase 0 (Vercel); Fase 1 (banco) |
| Rate limit | Upstash Ratelimit | Funciona entre instâncias serverless | Cota do plano gratuito | Implementado (Fase 2): cadastro, login e recuperação, 5 por minuto por IP; sem Upstash, falha fechada em produção |
| CAPTCHA | Cloudflare Turnstile | Gratuito e sem rastreamento invasivo | — | Implementado (Fase 2) pelo CAPTCHA do Supabase Auth: cadastro, login e recuperação |

## Pastas e responsabilidades

```text
app/            rotas (App Router); Server Components por padrão
components/     UI (components/ui = shadcn)
lib/            domínio, validação (Zod), clientes Supabase, segurança
supabase/       config.jsonc, migrations/, tests/ (Vitest + PGlite)
e2e/            testes Playwright (fluxos críticos)
docs/           PRD, ARCHITECTURE, RULES, DESIGN, TASKS, MEMORY, adr/
```

## Dados e contratos (implementado, Fase 1)

Todas as tabelas com `id uuid`, `created_at`, `updated_at` e **RLS ligado** (um teste de guarda confere). Migrations em `supabase/migrations/`; detalhe do modelo no prompt mestre §5.

| Grupo | Tabelas | Acesso do aluno |
| --- | --- | --- |
| Catálogo | `levels`, `categories`, `seasons`, `season_categories`, `episodes`, `vocabulary` | Leitura do que estiver publicado |
| Avaliação | `quiz_questions`, `exam_questions` | Leitura só via função (sorteio) |
| Gabaritos | `quiz_answer_keys`, `exam_answer_keys` | **Nenhum** |
| Progresso | `user_season_state`, `episode_progress`, `flashcard_reviews`, `exam_attempts`, `my_list` | Só os próprios dados; escrita via função quando houver regra |
| Engajamento | `profiles`, `xp_events`, `badges`, `user_badges`, `certificates` | Só os próprios dados |
| Operação | `video_reports`, `audit_log` | Cria denúncia; `audit_log` só admin |

Funções do aluno (RPC no schema `public`; `SECURITY DEFINER` com `search_path` vazio, validam a sessão por dentro):

| Função | O que faz |
| --- | --- |
| `start_track()` | Libera a primeira temporada publicada da trilha ("começar do zero") |
| `record_progress(episode, position_s, watched_pct)` | Salva a posição; o assistido nunca diminui e não passa de 2× o tempo real desde o primeiro registro, mais 30 s |
| `submit_quiz(episode, answers)` | Corrige, guarda a melhor nota e devolve a opção certa (é prática) |
| `due_flashcards(limit)` | Cartas para revisar: o vocabulário dos episódios que o aluno começou e ainda pode estudar, vencidas primeiro e depois as novas, na ordem da trilha (20 por padrão, no máximo 50; `security invoker`: o RLS vale) |
| `review_flashcard(vocabulary, grade)` | SM-2 simplificado (notas 0 a 3), 1 XP por carta por dia e streak; carta que ainda não venceu não muda ([ADR 0007](adr/0007-flashcards-sm2.md)) |
| `start_exam(season)` | Sorteia as questões (só as de gabarito válido para o tipo) e as entrega sem a resposta, ou retoma a tentativa aberta da temporada |
| `submit_exam(attempt, answers)` | Corrige, com a nota arredondada para baixo; passou, conclui a temporada, libera a seguinte e rende XP (a reprovada não rende). Devolve só se acertou cada questão |
| `launch_seasons()`, `continue_watching()`, `recommended_seasons()`, `my_list_seasons()` | Fileiras da home, já na ordem (`security invoker`: o RLS vale) |
| `popular_seasons()` | Temporadas com mais alunos distintos ativos em 30 dias. Devolve só os cards, na ordem, sem a contagem |
| `search_seasons(termo)` | Busca pelo radical, em português e em inglês, e por semelhança, para o erro de digitação |
| `export_my_data()` | JSON com os dados do aluno (`security invoker`: o RLS vale) |
| `delete_my_account()` | Apaga o usuário; os dados vão em cascata e as denúncias ficam anônimas |

O episódio conclui com `min_watched_pct` do vídeo e o quiz feito. Internas (schema `private`, sem execute para o aluno): `award_xp`, `touch_streak`, `complete_episode`, `unlock_next_season`, `normalize_answer`; `is_admin` e `can_study` são usadas pelo RLS.

**Erros das funções:** exceção com um código em inglês na mensagem: `not_authenticated`, `track_unavailable`, `episode_unavailable`, `quiz_unavailable`, `season_locked`, `exam_in_progress`, `exam_cooldown`, `exam_not_eligible`, `exam_unavailable`, `attempt_not_open`, `invalid_grade`, `flashcard_unavailable`. O app traduz para o contrato único `{ code, message }`, em PT-BR e sem vazar detalhe interno. Uma tentativa vencida bloqueia a próxima (`exam_in_progress`) até o app enviá-la com `submit_exam`, que corrige o rascunho salvo a tempo.

**Advisor 0029 (WARN, aceito):** o Supabase avisa que as 9 RPCs `SECURITY DEFINER` (`start_track`, `record_progress`, `submit_quiz`, `review_flashcard`, `start_exam`, `submit_exam`, `delete_my_account`, `popular_seasons` e `search_seasons`) podem ser chamadas pelo aluno logado. É o desenho: o aluno precisa chamá-las, e elas gravam colunas que ele não grava direto ou, nas duas do catálogo, leem o que ele não lê direto (o progresso dos outros, só para contar) e usam funções que ele não chama. Não revogar o `execute` para silenciar o aviso; cada função valida a sessão e a regra por dentro, e o schema `private` não é exposto pela API.

As listas têm limite fixo, sem "ver mais": 20 cards por fileira e 30 na busca. Paginar por cursor quando uma delas passar disso (marcado com `shortcut:` no código).

## Tarefas do episódio (implementado, Fase 6)

- **Abas:** abaixo do player, `components/tabs.tsx` (padrão de abas acessível, feito à mão): Tarefas (o que falta para concluir, quiz e shadowing), Vocabulário e Escrita. Os painéis ficam montados, e o que o aluno digitou numa aba fica quando ele troca. Temporada bloqueada não mostra as abas.
- **Ações:** Server Actions em `app/actions/practice.ts` (`submitQuiz`, `markShadowing`, `saveWriting` e `reviewFlashcard`). Cada uma confere o UUID, valida com zod (`lib/practice-rules.ts`) e usa `getSession` sem redirecionar: com a sessão vencida, a tela avisa, e as respostas e o texto ficam. A escrita usa o rate limit do login. Shadowing e escrita gravam direto em `episode_progress` (privilégio de coluna e RLS); o quiz e a revisão passam pelas funções.
- **Sem rede:** as ações das abas passam pelo `offlineSafe` (`lib/offline-action.ts`), que devolve o aviso. Sem ele, a chamada que falha no navegador leva o React ao `error.tsx`, que toma a página (o texto digitado some e o vídeo para).
- **Quiz:** rádios sem controle. O React 19 limpa o formulário depois da ação, e o rádio controlado voltaria ao estado da montagem; a ação devolve as respostas, e o `defaultChecked` as marca de novo.
- **Conclusão na tela:** o player relê a página (`router.refresh()`) quando o vídeo assistido ou a conclusão mudam, e a lista do que falta se atualiza sem recarregar.
- **Revisão:** `/revisao` lê o baralho pelo `due_flashcards` e mostra uma carta por vez; o foco vai para a resposta e, depois da nota, para a próxima carta.

## Player e progresso (implementado, Fase 5)

- **Página do episódio:** `/episodios/[id]` (`app/episodios/[id]/page.tsx`). Rascunho, id malformado ou temporada fora do ar dão 404; temporada bloqueada mostra o episódio sem player, com o link "Ver o que falta"; vídeo marcado como quebrado mostra só o aviso. O `loadEpisode` (`lib/catalog-data.ts`) usa o `cache` do React: o título da aba e a página fazem a mesma leitura.
- **Player:** `components/episode-player.tsx`, componente de cliente atrás de uma capa (miniatura e "Assistir" ou "Continuar de m:ss"). A IFrame API oficial só carrega no toque, e o vídeo abre em `https://www.youtube-nocookie.com` com o `start` e o `end` do trecho. Os tipos da API são declarados à mão, sem dependência nova. Ao abrir, o foco vai para o player ([ADR 0006](adr/0006-player-do-youtube.md)).
- **Progresso:** Route Handler `POST /episodios/[id]/progresso`, não Server Action, porque o `sendBeacon` só faz um POST simples. A rota confere a origem do pedido (CSRF: `Origin` igual ao host, ou `Sec-Fetch-Site: same-origin`), valida id e corpo com zod, exige sessão e chama o `record_progress`, que confere de novo se o episódio está liberado e limita o assistido pelo tempo real. Erros no formato `{ code, message }`, em PT-BR.
- **Quando salva:** `fetch` com `keepalive` a cada 10 s tocando, ao pausar, ao terminar e ao sair do episódio pelo app (a saída do componente); `sendBeacon` ao esconder ou fechar a página. Só depois que o vídeo tocou nesta visita, para abrir e sair não apagar a posição. A posição conta em segundos desde o começo do trecho.
- **Fila no aparelho:** cada envio fica antes no `localStorage` (`englishflix:progresso:{id}`), com a hora do aparelho, e sai quando o servidor confirma ou recusa de vez. Ao abrir o episódio, sobe se for mais nova que o `updated_at` do banco; o evento `online` reenvia. Sessão expirada (401), limite (429) e erro do servidor (5xx) mantêm a fila. Sem `localStorage`, o progresso segue só pela rede. Regras puras e testadas em `lib/player-rules.ts`.
- **Continuar:** o `continueEpisode` (`lib/catalog-rules.ts`) escolhe o episódio tocado por último que ainda falta ver; senão, o primeiro com o vídeo a ver; senão, o primeiro não concluído. Nunca um vídeo fora do ar. O Continuar assistindo da home leva direto ao episódio (`loadContinueWatching`, uma leitura de episódios para a fileira inteira).
- **Denúncia do aluno:** `reportVideo` (`app/actions/episode.ts`) valida com zod, usa o rate limit do login e grava em `video_reports`; o RLS barra episódio que o aluno não vê, e o índice permite uma denúncia aberta por aluno e episódio.
- **CSP:** o `frame-src` ganha o `youtube-nocookie.com`. O script da IFrame API não entra na lista: é inserido por código com nonce e passa pelo `'strict-dynamic'`.
- **Links:** os links sem prefetch levam o `LinkPending` (`useLinkStatus`), uma barra fina que só muda de opacidade enquanto a próxima página carrega.

## Catálogo do aluno (implementado, Fase 4)

- **Banco:** a view `season_cards` (`security_invoker`) dá uma linha por temporada publicada, com a capa, o nível, as categorias e o estado de quem consulta. Ela filtra a publicada e o próprio aluno por conta própria, porque o admin lê rascunhos pelo RLS e as funções `SECURITY DEFINER` leem a view sem ele. As fileiras e a busca devolvem linhas dessa view.
- **Leituras:** `lib/catalog-data.ts` valida as linhas com zod. A home faz 8 leituras: o perfil e, em paralelo, o catálogo publicado, as categorias e as cinco listas. Do catálogo saem as fileiras de destaque e de categoria, os filtros da busca e se o aluno já começou. Com centenas de temporadas, passar para uma consulta por fileira.
- **Regras:** `lib/catalog-rules.ts`, sem Supabase. Onde a regra já existe numa função SQL (elegibilidade, espera, trilha), a conta é a mesma; o banco confere de novo quando o aluno age.
- **Páginas e streaming:** a home e o progresso da temporada chegam depois do cabeçalho, com Suspense. O detalhe não tem `loading.tsx`, porque a resposta começaria com 200 e o 404 se perderia. A `/busca` não usa Suspense: é um formulário GET que funciona sem JavaScript, e o conteúdo que chega depois de um esqueleto depende dele.
- **Ações:** `startTrack` e `toggleMyList` (`app/actions/catalog.ts`) conferem a sessão e os argumentos e devolvem só uma mensagem em PT-BR. A Minha lista é otimista: muda na hora e volta, dizendo por quê, se o servidor recusar ou a rede cair.
- **Imagens:** só de `i.ytimg.com` (o painel recusa outra capa), sempre pelo `components/thumbnail.tsx`. Ele tira o estilo embutido que o `next/image` escreve e a CSP barra.
- **Links:** os que levam a uma temporada não fazem prefetch. Ele rodaria o `generateMetadata`, com 3 leituras no banco por card à vista, só para trazer o título.

## Painel admin (implementado, Fase 3)

- **Acesso:** `requireAdmin()` (`lib/auth.ts`) lê o papel do `app_metadata` do JWT e responde 404 a quem não é admin. Roda no layout de `/admin` e de novo em cada página e Server Action (o layout não roda a cada navegação, e a ação é um POST que qualquer um pode mandar). O RLS barra a escrita de novo no banco.
- **Escrita:** Server Actions em `app/admin/actions.ts`. Cada uma valida com zod (`lib/admin-rules.ts`, com os mesmos limites dos checks das tabelas), confere o UUID dos argumentos e devolve só mensagem, erros por campo e o que foi digitado. O erro do PostgREST vira PT-BR pela restrição (`adminErrorMessage`). A auditoria fica com o gatilho do banco.
- **Funções do painel** (migration `admin`, `security invoker`, conferem `is_admin` por dentro): `admin_save_quiz_question` e `admin_save_exam_question` gravam questão e gabarito na mesma transação, com a regra de gabarito válido do sorteio; `admin_exam_bank` conta total, válidas e o dobro exigido. O gatilho `release_published_season` libera a temporada publicada para quem concluiu a anterior, ao publicar e quando uma publicada muda de nível ou de ordem. Mudar a ordem dos níveis não dispara o gatilho (risco aceito, ver MEMORY).
- **Formulários:** o React limpa o `<form action>` a cada envio, com erro ou sem. Os campos voltam pelo `defaultValue` (o digitado depois de um erro, o salvo depois de um sucesso). O `<select>` só aplica o `defaultValue` ao montar, então leva uma `key` com o valor; radios ficam não controlados (`defaultChecked`), porque com `checked` a limpeza volta ao radio da montagem.
- **Publicação:** o checklist (`publishChecklist`) exige episódio publicado, quiz em todos os publicados e banco com o dobro das questões da prova; a ação de publicar confere de novo. Temporada e episódio só se apagam em rascunho, porque a cascata levaria o progresso dos alunos.
- **YouTube:** `lookupVideo` (`lib/youtube.ts`) chama o `videos.list` no servidor (1 unidade da cota), com a chave no cabeçalho `X-Goog-Api-Key` (fora da URL, que pode ir para log) e limite de 8 s. Recusa vídeo inexistente, privado, sem incorporação, ao vivo ou com duração ilegível; o episódio guarda título, canal, duração e miniatura. O link pode vir sem `https://`. A CSP libera as miniaturas de `i.ytimg.com`. No CI, `YOUTUBE_API_URL` aponta para um YouTube simulado (`e2e/youtube-fake.mjs`); fora de um host local, a variável é ignorada.
- **Leituras:** `must()` e `found()` (`lib/admin-data.ts`) lançam quando o banco falha (a página cai no `app/admin/error.tsx`, com "tentar de novo") e `found()` responde 404 sem o registro.

## Segurança e integrações

- Papel de admin em `app_metadata` (nunca em `user_metadata`); `/admin` checado no servidor **e** por RLS.
- Chave secreta do Supabase só no servidor. O `next.config.ts` chama `assertNoPublicSecrets()` (`lib/env.ts`): o build e o dev falham se alguma variável `NEXT_PUBLIC_*` guardar chave secreta, antes de o Next copiar o valor para o JavaScript do navegador (Fase 0).
- Headers: CSP com nonce no `proxy.ts` e os fixos no `next.config.ts`; toda página é dinâmica ([ADR 0005](adr/0005-csp-com-nonce.md)).
- Auth: Server Actions validam com zod e chamam o Supabase Auth; a sessão fica em cookies httpOnly (`@supabase/ssr`), o `proxy.ts` a renova a cada requisição e `getSession()` (`lib/auth.ts`) verifica o JWT uma vez por requisição. Os links do e-mail usam `token_hash` e vão para `/auth/confirm`, que leva a um destino fixo por tipo (sem parâmetro `next`, então sem redirecionamento aberto). Erros do Auth viram mensagens em português sem dizer se o e-mail existe (`lib/auth-rules.ts`).
- YouTube: só o player oficial (`youtube-nocookie.com`), com crédito ao canal; nunca baixar nem esconder controles.

## Ambientes e operação

| Ambiente | Como | Status |
| --- | --- | --- |
| Local | `npm run dev`, apontando para o projeto Supabase de dev ([ADR 0002](adr/0002-supabase-remoto-e-testes-no-ci.md)) | App na Fase 0; banco na Fase 1 |
| CI | GitHub Actions: lint, tipos, testes, audit, build, E2E, gitleaks | Fase 0 |
| CI (banco) | Job `banco`: `supabase db start`, `db reset`, `db lint` e `db advisors` no Postgres real | Implementado (Fase 1) |
| Deploy do banco | Job `deploy-banco` no merge da `main`: `db push` e advisors no projeto de dev ([ADR 0003](adr/0003-testes-e-deploy-do-banco.md)) | Implementado (Fase 1) |
| Preview | Vercel, um deploy por PR | Fase 0 |
| Produção | Vercel + projeto Supabase gratuito | Planejado |
| Backup | `pg_dump` agendado via GitHub Action para armazenamento privado | Planejado (Fase 9) |
| Keepalive | Workflow agendado `keepalive.yml`: três leituras no banco do projeto de dev, duas vezes por dia, com o mesmo segredo do `deploy-banco`, para o Supabase gratuito não pausar | Implementado em 15/12 (antecipado da Fase 9) |
