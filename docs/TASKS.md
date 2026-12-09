# TASKS — EnglishFlix

Status: Fases 0 a 3 concluídas ([PR #8](https://github.com/duartedaniel92/englishflix/pull/8) mesclada em 06/12, CI da `main` verde). Fases 4 a 9 em andamento desde 08/12, na branch `claude/amazing-franklin-eo644q`, por agentes em paralelo sobre o contrato de [CONTRATOS.md](CONTRATOS.md). Atualização: 09/12/2026.

Esforço P/M/G não é prazo. Concluir só com evidência de aceite. Plano detalhado de cada fase é aprovado pelo autor antes de codar (prompt mestre §11.1).

## Fases

| Fase | Objetivo | Aceite | Status |
| --- | --- | --- | --- |
| 0 | Fundação: repositório, Next + TS estrito, Tailwind + shadcn, Supabase (CLI + config; [ADR 0002](adr/0002-supabase-remoto-e-testes-no-ci.md)), `CONSTRAINTS.md`, CI | CI verde no primeiro push e preview na Vercel | Concluída: merge do PR #1 em 27/11, produção em <https://englishflix-pearl.vercel.app> |
| 1 | Banco e RLS: esquema, RLS, dados de referência do B1, funções SQL, testes de banco, CI do banco e deploy das migrations (ADRs 0003 e 0004) | Testes de RLS passando no CI, advisors sem alerta crítico | Concluída em 29/11: PRs [#5](https://github.com/duartedaniel92/englishflix/pull/5) e [#6](https://github.com/duartedaniel92/englishflix/pull/6) mescladas e aplicadas em São Paulo; advisors sem ERROR; regras provadas também no banco remoto |
| 2 | Auth e conta: cadastro, login, recuperação, verificação, termos, Turnstile, rate limit | E2E do cadastro até a home | Concluída em 30/11: [PR #7](https://github.com/duartedaniel92/englishflix/pull/7) mesclada (`719835c`), CI da `main` verde e o `deploy-banco` aplicou a `exam_xp`; cadastro real no preview (F2.8) |
| 3 | Admin: níveis, categorias, temporadas, episódios (YouTube), questões, vocabulário | Publicar uma temporada completa só pelo painel | Concluída: [PR #8](https://github.com/duartedaniel92/englishflix/pull/8) mesclada em 06/12 (`d844ecd`), CI da `main` verde. Pendente do autor: F3.11 (episódio real pelo painel) |
| 4 | Catálogo: home com fileiras, busca, detalhe, minha lista, populares, lançamentos | Todas as listas do material original funcionando | Em andamento (08/12) |
| 5 | Player e progresso: facade, posição salva, continuar assistindo | Retomar no mesmo ponto em outro dispositivo | Em andamento (08/12) |
| 6 | Tarefas: quiz, flashcards SM-2, shadowing, escrita | Episódio só conclui com as tarefas obrigatórias | Em andamento (08/12) |
| 7 | Provas e desbloqueio: nivelamento, prova, espera, liberação | Aluno não lê gabarito nem pula temporada (testado) | Em andamento (08/12) |
| 8 | Engajamento: streak, meta, XP, medalhas, certificado PDF | Certificado verificável por código | Em andamento (08/12) |
| 9 | Endurecimento e lançamento: segurança, a11y, Web Vitals, backups, privacidade | Go/no-go documentado | Em andamento (08/12) |

## Fase 0 — tarefas

| ID | Objetivo | Esforço | Depende de | Status | Aceite e validação |
| --- | --- | --- | --- | --- | --- |
| T0 | Repositório, branch da fase, `docs/`, `.gitattributes` | P | — | Concluída | Commits `88f8626`, `1361b26` |
| T1 | Esqueleto Next.js (TS estrito, scripts, Node fixado, placeholder PT-BR) | M | T0 | Concluída | 27/11: `lint`, `typecheck` e `build` limpos; piso do ESLint testado com violações de propósito |
| T2 | Documentação (6 docs, `CONSTRAINTS.md`, ADR 0001, README, AGENTS/CLAUDE) | M | T0 | Concluída | Aprovada pelo autor com o merge do PR #1 |
| T3 | shadcn/ui + tema escuro | P | T1 | Concluída | 27/11: `check`, build e E2E verdes; no navegador, fundo escuro, texto claro e fonte Geist aplicada em 360 px |
| T4 | Vitest (`lib/env.ts`) + Playwright (fumaça em 360 px) | M | T1 | Concluída | 27/11: 8 testes unitários; E2E em 360 px contra o build; build falha com segredo em `NEXT_PUBLIC_*` (ambiente e `.env.local`) e passa sem ele |
| T5 | Supabase: CLI e config versionados | P | T1 | Concluída (escopo mudou) | 27/11: CLI 3.4.0 e `supabase/config.jsonc` versionados. O Docker local não cabe nesta máquina (3,7 GB de RAM); o banco de dev vira projeto remoto e os testes de banco vão para o CI ([ADR 0002](adr/0002-supabase-remoto-e-testes-no-ci.md)), ambos na Fase 1 |
| T6 | CI (quality + secrets), Dependabot, pre-commit com gitleaks | M | T4 | Concluída | 27/11: histórico limpo no gitleaks 8.30.1; o hook bloqueia token falso (`github-pat`, valor `REDACTED`) e deixa passar commit limpo; CI verde no primeiro push (quality 1m09s, secrets 6s, todos os passos executados) |
| T7 | Repositório público no GitHub, PR, preview na Vercel | P | T6 + ok do autor | Concluída | 27/11: [repositório](https://github.com/duartedaniel92/englishflix) público e [PR #1](https://github.com/duartedaniel92/englishflix/pull/1) com 4 checks verdes (qualidade, segredos, Vercel, comentários de preview). O projeto na Vercel foi importado pelo autor (o conector recebeu 403 ao criar); o preview da branch ficou pronto em 25 s e responde 200 com `lang="pt-BR"` e tema escuro |

## Fase 1 — tarefas

| ID | Objetivo | Esforço | Depende de | Status | Aceite e validação |
| --- | --- | --- | --- | --- | --- |
| F1.1 | Harness de testes de banco (Vitest + PGlite, dublê do Supabase) | M | — | Concluída | 27/11: harness testado (papel e JWT por transação); PGlite sobe em ~15 s nesta máquina |
| F1.2 | Base: schemas, privilégios padrão revogados, `is_admin`, `profiles` e gatilho do cadastro | M | F1.1 | Concluída | 27/11: guardas gerais verdes; admin só por `app_metadata` |
| F1.3 | Catálogo com RLS e `audit_log` | M | F1.2 | Concluída | 27/11: rascunho invisível ao aluno; escrita só do admin, auditada |
| F1.4 | Questões e gabaritos | M | F1.3 | Concluída | 27/11: aluno vê zero linhas de gabarito e do banco da prova |
| F1.5 | Dados do aluno com privilégio de coluna | G | F1.4 | Concluída | 27/11: A não vê B em nenhuma tabela; nota, XP e estado de temporada sem escrita direta |
| F1.6 | Dados de referência, CI do banco, deploy pelo CI, ADRs 0003 e 0004, `CONSTRAINTS.md` | M | F1.5 | Concluída | 27/11: guardas provados contra violação de propósito. 28/11: PR #5 mesclado (`c29acba`); o `deploy-banco` aplicou as 5 migrations no `englishflix-sp` (23 tabelas, todas com RLS); advisors de segurança sem alerta; de performance, só 17 INFO de índice sem uso (banco vazio) |
| F1.7 | `award_xp` e `touch_streak` | P | PR 1a | Concluída | 29/11: XP pelo `xp_config`, uma vez por ação; streak pelo dia de São Paulo (23h30 e 0h30 viram dias diferentes) |
| F1.8 | `start_track`, `record_progress`, `submit_quiz` | M | F1.7 | Concluída | 29/11: assistido limitado a 2× o tempo real + 30 s, sobre o total; conclusão exige o quiz quando o episódio tem quiz; XP e streak uma vez |
| F1.9 | `start_exam`, `submit_exam`, `unlock_next_season` | G | F1.8 | Concluída | 29/11: elegibilidade, sorteio sem gabarito, retomada, lacuna normalizada, 2 min de tolerância, espera (inclusive deixando vencer), desbloqueio entre níveis, XP e medalha. Na revisão: nota arredondada para baixo e sorteio só com gabarito válido |
| F1.10 | `export_my_data`, `delete_my_account` | P | F1.9 | Concluída | 29/11: exporta só o próprio, também para o admin; exclusão em cascata. Corrigido o gatilho de auditoria que barrava a exclusão de quem denunciou vídeo |
| F1.11 | Deploy no projeto de dev e advisors sem alerta crítico | P | PR 1b | Concluída | 29/11: `deploy-banco` verde (4 migrations em 30 s) e `db advisors --remote` sem alerta. `get_advisors`: segurança sem ERROR, com 1 WARN aceito (lint 0029 nas 6 RPCs `SECURITY DEFINER` do aluno, ver [ARCHITECTURE](ARCHITECTURE.md)); performance só com os 17 INFO de índice sem uso. No remoto, com JWT de aluno: 0 gabaritos e 0 questões do banco visíveis, `private.award_xp` negado (`42501`), prova bloqueada sem a temporada liberada e corrigida sem revelar a resposta (dados de teste desfeitos ao fim). Pela API, o schema `private` não é exposto (406) e o visitante não lê gabarito (401) |

## Fase 2 — tarefas

Plano dispensado pelo autor em 30/11 ("pode avançar"); esta quebra serve para retomar.

| ID | Objetivo | Esforço | Depende de | Status | Aceite e validação |
| --- | --- | --- | --- | --- | --- |
| F2.1 | Base: `@supabase/ssr`, cliente do servidor, `proxy.ts` que renova a sessão, CSP com nonce e headers de segurança ([ADR 0005](adr/0005-csp-com-nonce.md)), funções em `gru1` | M | — | Concluída | 30/11: CI verde na PR #7 (`ccbb300`): build, e o E2E confere a CSP com nonce na home |
| F2.2 | Cadastro (nome, aceite de termos e idade), verificação de e-mail por `token_hash`, login, sair, home logada; páginas de termos e privacidade | G | F2.1 | Concluída | 30/11: E2E do cadastro à home logada verde no CI, pelo link do e-mail. Sem parâmetro `next`: cada tipo de link tem destino fixo. E-mail já cadastrado cai na mesma tela (pelo código; o E2E não cobre) |
| F2.3 | Recuperar e redefinir senha | M | F2.2 | Concluída | 30/11: no E2E do CI (`540cc4e`), o link do e-mail de recuperação leva à senha nova e à home. Resposta igual para e-mail cadastrado ou não: pelo código (o E2E só usa e-mail cadastrado) |
| F2.4 | Turnstile pelo CAPTCHA do Supabase Auth no cadastro, login e recuperação | M | F2.2 | Concluída | 30/11: no E2E do CI, o token do Turnstile de teste chega antes do envio (sem o script, barrado por CSP errada, não haveria token) |
| F2.5 | Rate limit (Upstash) no cadastro, login e recuperação, pelo IP do aluno | M | F2.2 | Concluída no código | 30/11: testes da falha fechada verdes no CI. O limite real só existe com as chaves do Upstash (F2.8) |
| F2.6 | Perfil: nome e meta semanal; exportar e excluir conta | M | F2.2 | Concluída | 30/11: no E2E do CI (`540cc4e`), o nome salvo aparece na home; a exportação baixa o JSON com o e-mail e o nome; a exclusão recusa `excluir` e, com `EXCLUIR`, apaga a conta, que depois não entra mais |
| F2.7 | E2E no CI (Supabase local + Mailpit) | G | F2.2 | Concluída | 30/11: o job sobe o Supabase local e o cadastro passa até a home. O teste cresceu para o ciclo da conta (perfil, senha nova, exportação e exclusão) |
| F2.8 | Configuração remota: Auth do projeto de dev (confirmação, senha, URLs, templates, CAPTCHA), variáveis na Vercel, chaves do Turnstile e do Upstash | P | autor | Concluída | Cadastro real no preview. 30/11, 22:53: cadastro com o e-mail do autor, conta confirmada pelo link (`user_signedup` no log do Auth), login e perfil funcionando no banco remoto. O e-mail saiu com o modelo padrão do Supabase (a página mostrou "link expirou" depois de confirmar); a troca dos modelos no painel ficou com o autor e ainda não foi conferida num cadastro novo. Antes: variáveis na Vercel; no projeto remoto, a recuperação sem token é recusada (`captcha_failed`) e a confirmação de e-mail está ligada (`mailer_autoconfirm` falso); a produção (`main`) responde 200 com as variáveis |

## Fase 3 — tarefas

Plano aprovado pelo autor em 30/11. Sem tabela nova: o esquema da Fase 1 já tem o RLS de escrita só do admin e a auditoria.

| ID | Objetivo | Esforço | Depende de | Status | Aceite e validação |
| --- | --- | --- | --- | --- | --- |
| F3.1 | Funções do painel: questão e gabarito juntos (quiz e prova), contagem do banco da prova, temporada publicada liberada para quem concluiu a anterior | M | — | Concluída | 30/11: 5 testes de banco, vermelhos antes da migration; os de publicação também contra 2 violações de propósito |
| F3.2 | YouTube: ID a partir do link, `videos.list` no servidor, recusa de vídeo inexistente, privado ou não incorporável, duração ISO 8601 | M | — | Concluída | 30/11 (`e3e2cd4`): 6 testes unitários com respostas da API gravadas |
| F3.3 | Acesso ao `/admin` (papel no `app_metadata`, checado no servidor; o RLS já barra a escrita) e painel inicial | P | F3.1 | Concluída | 01/12: `requireAdmin` no layout e em cada página e ação do painel. No CI da PR #8 (`9a88b7a`): visitante e aluno recebem 404 no `/admin`; o admin vê o painel (contas criadas pela API de admin do Auth local) |
| F3.4 | Níveis e categorias | P | F3.3 | Concluída | 01/12: criar, editar e apagar pelo painel, com o erro do banco em PT-BR (código repetido, nível com temporadas). Unitários verdes; o passo do E2E (cria, recusa código repetido, edita e apaga) passou no CI da PR #8 |
| F3.5 | Temporadas: dados, categorias, publicar com checklist (episódios, quiz, banco da prova) | M | F3.4 | Concluída | 01/12: nasce em rascunho no fim do nível; publicar confere o checklist na Server Action; apagar só em rascunho. Unitários verdes. Rascunho invisível ao aluno: testes de banco da Fase 1 (`catalog.test.ts`) e, no CI da PR #8, o aluno conferindo pela API com a sessão dele |
| F3.6 | Episódios pelo link do YouTube, com prévia; trecho, ordem e status | G | F3.2, F3.5 | Concluída | 01/12: "Conferir" mostra a prévia; "Adicionar" consulta de novo no servidor e cria em rascunho. Miniaturas liberadas na CSP (`i.ytimg.com`). O E2E usa um YouTube simulado (`e2e/youtube-fake.mjs`), conferido na máquina contra o `lookupVideo` real (válido, privado, sem incorporação e inexistente); no CI da PR #8, o painel recusou o privado e o sem incorporação |
| F3.7 | Vocabulário e quiz do episódio | M | F3.6 | Concluída | 01/12: termos e perguntas criados, editados e apagados na página do episódio; a pergunta vai com o gabarito pela `admin_save_quiz_question`, e a edição mostra a opção certa. Unitários da ida e volta banco → formulário → banco verdes; no CI da PR #8, o passo do E2E (opção certa inexistente recusada, quiz salvo com gabarito, episódio publicado) passou |
| F3.8 | Banco de questões da prova e do nivelamento, com a contagem de válidas | M | F3.5 | Concluída | 01/12: banco da temporada com "válidas de exigidas" e quantas faltam; nivelamento por nível; questão e gabarito pela `admin_save_exam_question`. Publicada, não apaga questão se o sorteio ficaria sem válidas. Unitários (ida e volta por tipo e texto do gabarito) verdes; o passo do E2E passou no CI da PR #8 |
| F3.9 | Denúncias: listar, resolver, marcar o episódio como quebrado | P | F3.6 | Concluída | 01/12: abertas com motivo, detalhe e data; resolver, descartar e marcar ou desmarcar o episódio como quebrado; as últimas 20 fechadas. O passo do E2E (denúncia feita por um aluno pela API) passou no CI da PR #8 |
| F3.10 | E2E: o admin publica uma temporada completa só pelo painel (YouTube simulado no CI) | G | F3.4 a F3.8 | Concluída | 01/12: `e2e/admin.spec.ts`, a 360 px, verde no CI da PR #8 (`9a88b7a`, 5,1 s; o job inteiro com 5 de 5): do nível à temporada publicada, com um aluno conferindo pela API que o rascunho não aparece e o publicado sim. As rodadas anteriores falharam no `npm audit` (cross-spawn 7.0.x com alerta crítico, corrigido no lock para 7.1.2) e num seletor do E2E (a pergunta do quiz aparecia também na área de texto da edição) |
| F3.11 | `YOUTUBE_API_KEY` na Vercel | P | autor | Em andamento | Episódio real cadastrado pelo painel. 01/12: chave cadastrada na Vercel pelo autor. O episódio real fica para depois do merge: o banco de dev só recebe a migration `admin` pelo `deploy-banco`, e sem ela a página da temporada não abre no painel. Esse cadastro também é a primeira prova real da chave no cabeçalho `X-Goog-Api-Key` (F3.12) |
| F3.12 | Revisão antes do merge (correção e segurança) e correções | M | F3.10 | Concluída | CI da PR #8 verde em `b5359c8`: 124 testes do Vitest (59 unitários e 65 de banco) e E2E com 5 de 5, incluindo o painel com os passos novos (salvar o episódio duas vezes e corrigir uma listening depois do erro). 03 e 04/12: duas revisões só de leitura, em agentes separados. Corrigido: o `<select>` e o tipo da questão voltavam ao valor da montagem depois de salvar (um segundo salvamento devolvia o episódio a rascunho), com passos novos no E2E; o gatilho passa a liberar a temporada publicada que muda de lugar; `admin_exam_bank` confere o admin; denúncias abertas antigas sumiam atrás das fechadas; a guarda de apagar questão descontava questão inválida; checklist só conta pergunta com gabarito; limites de tamanho; mensagem do trecho do listening (o Zod ignorava a chave `error` no `addIssue`); YouTube com timeout, chave no cabeçalho, link sem `https://` e URL simulada só local. Testes de banco vermelhos antes da migration (2 de 8 no `admin.test.ts`) e verdes depois (65 de 65); unitários com os casos novos. Os passos novos do E2E só rodam no CI |

## Fase 4 — plano aprovado

Rascunhado em 02/12 por um agente só de leitura. Aprovado em 08/12 com as recomendações das 9 perguntas abaixo: o autor pediu para continuar e finalizar a aplicação com agentes. Os nomes e formatos combinados entre banco e telas estão em [CONTRATOS.md](CONTRATOS.md); onde ele diverge deste rascunho (por exemplo, listas pela view `season_cards` em vez de uma função por lista), vale o contrato.

- **Escopo:**
  - Home logada com fileiras (Continuar assistindo, Recomendado para o seu nível, Em destaque, Lançamentos, Mais populares, Minha lista e uma por categoria).
  - Busca (`/busca`) com filtros de nível e categoria.
  - Detalhe da temporada (`/temporadas/[id]`), com o estado, o que falta e a Minha lista otimista.
  - Continuar assistindo já sai do `episode_progress`. Recomendado, sem nivelamento (Fase 7), usa o nível da temporada liberada mais adiantada.
- **Banco:**
  - View `season_cards` (`security_invoker`).
  - Funções `launch_seasons`, `continue_watching`, `recommended_seasons` e `my_list_seasons`, todas `security invoker`.
  - `popular_seasons` é `security definer` e só devolve o catálogo, sem contagem.
  - Busca com `pg_trgm` e full-text em português e inglês.
  - Índice em `episode_progress (updated_at)`. A `my_list` já existe, com RLS.
- **Perguntas ao autor (com a recomendação):**
  1. Botão "Começar pelo B1" já na Fase 4 (sim).
  2. Continuar assistindo por temporada (sim; por episódio na Fase 5).
  3. Populares sem número e sem mínimo de alunos (sim; rever na LGPD da Fase 9).
  4. Fileira para toda categoria com temporada publicada (sim).
  5. Busca sem índice e listas com limite fixo, com `shortcut:` no código (sim).
  6. Capa só de `i.ytimg.com`, sem mexer na CSP (sim).
  7. Card da prova só com status até a Fase 7 (sim).
  8. Direção visual depois do catálogo (sim).
  9. Começar da `main` depois do merge (sim).

| ID | Objetivo | Esforço | Depende de | Status | Aceite e validação |
| --- | --- | --- | --- | --- | --- |
| F4.1 | Banco das listas, teste primeiro (view, 5 funções, índice, guardas) | G | — | Em andamento | Rascunho fora de toda lista; lançamento de 29 dias entra e de 31 não; populares por aluno distinto em 30 dias, sem expor contagem nem estado de outro aluno; continuar e minha lista só do dono; 3 casos do recomendado. Job `banco` sem ERROR |
| F4.2 | Busca no banco, teste primeiro (`pg_trgm`, `search_seasons`) | M | F4.1 | Em andamento | Acha com e sem acento, por canal, categoria e erro de digitação; rascunho fora |
| F4.3 | Capa só de `i.ytimg.com` no painel | P | — | Em andamento (commit na branch do agente do catálogo) | Unitário recusa outro domínio; CSP sem mudança |
| F4.4 | Contratos do app: tipos, leituras com zod, regras puras, ações `startTrack` e `toggleMyList`, card e fileira | M | F4.1 (contrato) | Em andamento | Unitários vermelhos antes (elegibilidade igual à do `start_exam`, espera, temporada bloqueada aponta a anterior) |
| F4.5 | Home com as fileiras | M | F4.4 | Em andamento | Em 360 px: ordem, vazias somem, estados vazio e de erro; E2E da conta e do admin verdes |
| F4.6 | Busca e navegação por nível e categoria | M | F4.4 | Em andamento | Formulário GET sem JavaScript; parâmetro inválido nunca vira erro |
| F4.7 | Detalhe da temporada e Minha lista otimista | G | F4.4 | Em andamento | Rascunho e id inválido dão 404; o botão volta com aviso se o servidor recusar |
| F4.8 | E2E do aceite: as listas do material original e o Recomendado | M | F4.1 a F4.7 | Em andamento | Verde no CI a 360 px |
| F4.9 | Fechamento: docs, PR, merge, `deploy-banco`, tipos gerados de novo, advisors | P | F4.1 a F4.8 + autor | A fazer | CI verde na PR e na `main`; advisors sem ERROR |

Em paralelo, por agentes com arquivos próprios, cada um no seu worktree: o do banco (F4.1, F4.2 e o banco das Fases 6 a 8) e o do catálogo (F4.3 a F4.8). A F4.9 fica com o líder.

## Fases 5 a 9 — plano (08/12)

Mesmo modelo: contrato em [CONTRATOS.md](CONTRATOS.md), um agente por área com arquivos próprios, o líder integra, revisa e roda as verificações. O E2E com login não roda na máquina de nuvem (o Auth local não consegue validar o Turnstile) e fica para o CI da PR.

| ID | Objetivo | Esforço | Depende de | Status | Aceite e validação |
| --- | --- | --- | --- | --- | --- |
| F5.1 | Player facade (`youtube-nocookie.com`), posição salva a cada ~10 s e ao pausar, fila no `localStorage` contra falha de rede, retomada; CSP do iframe | G | F4.1 | Em andamento | E2E: posição salva no "aparelho A" aparece como "Continuar de m:ss" no "aparelho B" |
| F5.2 | Denúncia de vídeo pelo aluno, com rate limit | P | F5.1 | Em andamento | Uma aberta por aluno e episódio (índice do banco) |
| F6.1 | Banco: `due_flashcards` e `review_flashcard` (SM-2), teste primeiro | M | — | Em andamento | Intervalos 1, 6 e × facilidade; facilidade ≥ 1,3; XP uma vez por carta por dia |
| F6.2 | Abas do episódio: quiz, shadowing guiado, vocabulário, escrita com checklist (rate limit) | G | F5.1 | Em andamento | E2E: episódio só conclui depois do quiz |
| F6.3 | Revisão de flashcards | M | F6.1 | Em andamento | E2E: uma carta revisada |
| F7.1 | Banco: `exam_status`, `start_placement`, `submit_placement`, guarda das funções do aluno por lista explícita, teste primeiro | G | — | Em andamento | Aluno não lê gabarito nem pula temporada por nenhuma rota (testes de banco) |
| F7.2 | Prova: timer, rascunho, confirmação, resultado com revisão dos erros, espera (rate limit) | G | F7.1 | Em andamento | E2E: reprova, espera, passa e libera a próxima |
| F7.3 | Nivelamento e "Começar pelo B1" | M | F7.1 | Em andamento | E2E no CI |
| F8.1 | Banco: `study_days`, `my_week`, medalha ao publicar, `issue_certificate`, `verify_certificate` (só `service_role`) | M | — | Em andamento | Testes de banco; visitante segue sem acesso a nenhuma função |
| F8.2 | Perfil com streak, meta da semana, XP, medalhas e certificados; PDF (`pdf-lib`); verificação pública por código | G | F8.1 | Em andamento | E2E: certificado emitido, PDF baixado, código válido para visitante |
| F9.1 | PWA (manifest, service worker sem cache de página logada, página offline) | M | — | Em andamento | Manifest servido; SW só em produção |
| F9.2 | Cron diário: revalida os vídeos (lotes de 50) e mantém o Supabase acordado | M | — | Em andamento | Unitários da classificação; 401 sem o segredo |
| F9.3 | Backup semanal criptografado (`pg_dump` + `gpg`) no GitHub Actions | P | — | Em andamento | Segredo `BACKUP_PASSPHRASE` cadastrado pelo autor; restauração documentada |
| F9.4 | Revisão de segurança, a11y (axe), go/no-go documentado | M | tudo | A fazer | Go/no-go em `docs/GO_NO_GO.md` |
| F9.5 | Lighthouse no preview, SMTP próprio, segredos de produção, banco de questões real | P | autor | A fazer | Depende do autor |

## Bloqueios

| Bloqueio | Quem resolve | Próximo passo |
| --- | --- | --- |
| Disco C: com 4,8 GB livres em 02/12 (eram 9,1 GB em 30/11, depois da limpeza de caches de 28/11; tinha chegado a 4 MB na sessão que travou). RAM: 0,5 GB livres em 02/12 (0,32 GB em 30/11 com VS Code, Chrome e WhatsApp abertos, quando o `tsc` e o PGlite ficaram de 3 a 5 vezes mais lentos) | Autor | Depois de reiniciar o PC e antes de abrir o VS Code, rodar `uv cache clean` (5,8 GB; o `chroma-mcp` do serviço do claude-mem prende o cache enquanto roda). Revisar o pacote global `omniroute` (2,65 GB) e a pasta `C:\Drivers` (2 GB). O Docker Desktop já não está instalado |

## Evidências e histórico

- 27/11/2026: plano da Fase 0 aprovado.
- 27/11/2026: aceite da Fase 0 cumprido. CI verde no primeiro push do [PR #1](https://github.com/duartedaniel92/englishflix/pull/1) e preview da Vercel respondendo 200. Falta a revisão do autor e o merge (com merge commit, para preservar o histórico).
- 27/11/2026: Fase 0 concluída. [PR #1](https://github.com/duartedaniel92/englishflix/pull/1) mesclado (`8a1bb06`); produção pública em <https://englishflix-pearl.vercel.app> (200 sem login). Primeiro PR do Dependabot ([#2](https://github.com/duartedaniel92/englishflix/pull/2), correções de react e tailwind) mesclado com CI verde.
- 27/11/2026: plano da Fase 1 aprovado (região São Paulo, só a estrutura do B1, revisão da prova sem a resposta certa, deploy das migrations pelo CI).
- 28/11/2026: PR 1a ([#5](https://github.com/duartedaniel92/englishflix/pull/5)) mesclada (`c29acba`). O `deploy-banco` falhou três vezes com `28P01` (senha recusada pelo session pooler) até o autor regravar o segredo `SUPABASE_DB_URL`; na quarta tentativa aplicou as 5 migrations no `englishflix-sp` (sa-east-1).
- 29/11/2026: PR 1b implementada na branch `feat/fase-1b-funcoes`: 4 migrations, um commit por tarefa, `npm run check` verde (62 testes). Cada teste novo também foi rodado contra uma violação de propósito (a regra removida da migration) e ficou vermelho.
- 29/11/2026: revisão antes do push, com o ok do autor para push e PR. Duas correções na prova, cada uma com o teste vermelho antes (nota arredondada para baixo; sorteio só com gabarito válido para o tipo); `npm run check` verde com 64 testes. No projeto de dev, confirmado que os privilégios padrão do Supabase não dão execute ao visitante nas funções que as migrations criam: só `postgres` e `service_role`, e o `authenticated` recebe só o que a migration concede.
- 29/11/2026: PR 1b ([#6](https://github.com/duartedaniel92/englishflix/pull/6)) mesclada (`5fffc44`), com CI verde na PR e na `main`; o `deploy-banco` aplicou as 4 migrations no `englishflix-sp`. F1.11 cumprida (evidências na tabela acima). **Fase 1 concluída.**
- 30/11/2026: plano da Fase 3 aprovado.
- 01/12/2026: push da `feat/fase-3-admin` e [PR #8](https://github.com/duartedaniel92/englishflix/pull/8) aberta em rascunho. Duas rodadas vermelhas (o `npm audit` barrou o cross-spawn 7.0.x; um seletor do E2E achava dois elementos) e a terceira verde em todos os jobs, com o E2E do painel passando (aceite da Fase 3).
- 02/12/2026: revisão da Fase 3 antes do merge (correção e segurança), em agentes separados e só de leitura. Segurança: nenhum achado crítico, alto ou médio, 7 baixos. Correção: 2 altos (formulário), 4 médios e lacunas de teste. Plano da Fase 4 rascunhado por um terceiro agente.
- 03 e 04/12/2026: correções da revisão (F3.12); os agentes de correção pararam no limite de uso e foram retomados. Push com o ok do autor e CI verde em todos os jobs.
