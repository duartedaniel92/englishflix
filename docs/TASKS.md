# TASKS — EnglishFlix

Status: Fases 0 a 4 concluídas (falta só a F3.11, do autor). Fase 5 em andamento, com o plano aprovado em 13/12. Atualização: 13/12/2026.

Esforço P/M/G não é prazo. Concluir só com evidência de aceite. Plano detalhado de cada fase é aprovado pelo autor antes de codar (prompt mestre §11.1).

## Fases

| Fase | Objetivo | Aceite | Status |
| --- | --- | --- | --- |
| 0 | Fundação: repositório, Next + TS estrito, Tailwind + shadcn, Supabase (CLI + config; [ADR 0002](adr/0002-supabase-remoto-e-testes-no-ci.md)), `CONSTRAINTS.md`, CI | CI verde no primeiro push e preview na Vercel | Concluída: merge do PR #1 em 27/11, produção em <https://englishflix-pearl.vercel.app> |
| 1 | Banco e RLS: esquema, RLS, dados de referência do B1, funções SQL, testes de banco, CI do banco e deploy das migrations (ADRs 0003 e 0004) | Testes de RLS passando no CI, advisors sem alerta crítico | Concluída em 29/11: PRs [#5](https://github.com/duartedaniel92/englishflix/pull/5) e [#6](https://github.com/duartedaniel92/englishflix/pull/6) mescladas e aplicadas em São Paulo; advisors sem ERROR; regras provadas também no banco remoto |
| 2 | Auth e conta: cadastro, login, recuperação, verificação, termos, Turnstile, rate limit | E2E do cadastro até a home | Concluída em 30/11: [PR #7](https://github.com/duartedaniel92/englishflix/pull/7) mesclada (`719835c`), CI da `main` verde e o `deploy-banco` aplicou a `exam_xp`; cadastro real no preview (F2.8) |
| 3 | Admin: níveis, categorias, temporadas, episódios (YouTube), questões, vocabulário | Publicar uma temporada completa só pelo painel | Concluída em 06/12: [PR #8](https://github.com/duartedaniel92/englishflix/pull/8) mesclada (`d844ecd`), CI da `main` verde e o `deploy-banco` aplicou a `admin`. Falta a F3.11 (autor) |
| 4 | Catálogo: home com fileiras, busca, detalhe, minha lista, populares, lançamentos | Todas as listas do material original funcionando | Concluída em 10/12: [PR #11](https://github.com/duartedaniel92/englishflix/pull/11) mesclada (`00c764c`), CI da `main` verde, com o E2E do aceite contra o Supabase real, e o `deploy-banco` aplicou a `catalog_lists` e a `catalog_search` |
| 5 | Player e progresso: facade, posição salva, continuar assistindo | Retomar no mesmo ponto em outro dispositivo | Em andamento: plano aprovado em 13/12, branch `feat/fase-5-player` |
| 6 | Tarefas: quiz, flashcards SM-2, shadowing, escrita | Episódio só conclui com as tarefas obrigatórias | A fazer |
| 7 | Provas e desbloqueio: nivelamento, prova, espera, liberação | Aluno não lê gabarito nem pula temporada (testado) | A fazer |
| 8 | Engajamento: streak, meta, XP, medalhas, certificado PDF | Certificado verificável por código | A fazer |
| 9 | Endurecimento e lançamento: segurança, a11y, Web Vitals, backups, privacidade | Go/no-go documentado | A fazer |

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

## Fase 4 — tarefas

Plano aprovado pelo autor em 06/12, com as nove recomendações (registradas no [MEMORY.md](MEMORY.md)). Branch `feat/fase-4-catalogo`, a partir da `main` com a Fase 3. A F4.1 e a F4.4 foram feitas por agentes; os da busca e das telas pararam no limite de uso em 06/12, e o resto foi feito em sequência. Os E2E na máquina rodam contra um Supabase imitado (as migrations reais sobre o PGlite); o Supabase de verdade só entra no CI.

| ID | Objetivo | Esforço | Depende de | Status | Aceite e validação |
| --- | --- | --- | --- | --- | --- |
| F4.1 | Banco das listas, teste primeiro (view `season_cards`, 5 funções, índice, guardas) | G | — | Concluída | 06/12 (`2660665`): 12 testes vermelhos antes da migration e verdes depois. Rascunho fora de toda lista; lançamento de 29 dias entra e de 31 não; populares sem contagem nem estado de outro aluno. Sem o filtro de publicada ou o do próprio aluno, de propósito, os testes ficam vermelhos. Job `banco` verde no Postgres real |
| F4.2 | Busca no banco, teste primeiro (`pg_trgm`, `search_seasons`) | M | F4.1 | Concluída | 09/12 (`4193d54`): 12 testes vermelhos antes. Acha com e sem acento, por canal, categoria e erro de digitação; rascunho fora. Seis violações de propósito derrubam só o teste de cada regra |
| F4.3 | Capa só de `i.ytimg.com` no painel | P | — | Concluída | 06/12 (`1836329`): o unitário recusa outro domínio; CSP sem mudança |
| F4.4 | Contratos do app: tipos, leituras com zod, regras puras, ações `startTrack` e `toggleMyList`, card e fileira | M | F4.1 | Concluída | 06/12 (`45f0604`): regras com teste primeiro. A elegibilidade repete a conta do `start_exam` (com 80%, 7 de 10 não libera e 8 de 10 libera) |
| F4.5 | Home com as fileiras | M | F4.4 | Concluída | 10/12, a 360 px: o E2E confere a ordem, as vazias que somem e o aluno novo. Na conferência de telas, catálogo vazio, rede lenta e banco fora do ar ("Tentar de novo" recupera). E2E da conta e do painel verdes no CI |
| F4.6 | Busca e navegação por nível e categoria | M | F4.4 | Concluída | 10/12: o E2E busca com o JavaScript desligado (vermelho antes: dentro de um Suspense, o formulário ficava escondido) e com parâmetro malformado, que responde 200 |
| F4.7 | Detalhe da temporada e Minha lista otimista | G | F4.4 | Concluída | 10/12: no E2E, rascunho e id inválido dão 404, e a Minha lista volta com aviso se o servidor recusar; na conferência de telas, também com a rede caída |
| F4.8 | E2E do aceite: as listas do material original e o Recomendado | M | F4.1 a F4.7 | Concluída | 10/12: `e2e/catalogo.spec.ts`, `admin.spec.ts` e `home.spec.ts` com 7 de 7, e a do catálogo mais 3 vezes seguidas (9 de 9). Confere também que a CSP não barra nada nas telas (vermelho antes: 43 bloqueios). No CI, 8 de 8 contra o Supabase real |
| F4.9 | Fechamento: docs, PR, merge, `deploy-banco`, tipos gerados de novo, advisors | P | F4.1 a F4.8 + autor | Concluída | 10/12: [PR #11](https://github.com/duartedaniel92/englishflix/pull/11) mesclada com o ok do autor; os cinco jobs da `main` verdes; 13 migrations no projeto de dev; advisors sem ERROR (o 0029 com 8 funções, aceito). Tipos gerados de novo: as colunas e as funções escritas à mão saíram iguais. Produção conferida como visitante, e as funções novas, no banco, como aluno |

## Fase 5 — tarefas

Plano aprovado pelo autor em 13/12, sem migration: o banco da Fase 1 já grava a posição (`record_progress`, com o limite do tempo real) e recebe a denúncia (`video_reports`). Branch `feat/fase-5-player`, a partir da `main` com a Fase 4. Da branch de nuvem ficaram só a rota `/episodios/[id]`, a lista de comportamentos do player e a denúncia; o contrato do catálogo dela não serve na `main`. As decisões estão no [MEMORY.md](MEMORY.md).

| ID | Objetivo | Esforço | Depende de | Status | Aceite e validação |
| --- | --- | --- | --- | --- | --- |
| F5.1 | Regras do player, teste primeiro: posição no trecho, retomada, quanto assistiu, fila sem rede e qual episódio continuar | M | — | A fazer | Unitários vermelhos antes e verdes depois |
| F5.2 | Rota que salva o progresso (`POST /episodios/[id]/progresso`): confere a origem, valida com zod, chama o `record_progress` e responde erro como `{ code, message }` | M | F5.1 | A fazer | Unitários da validação e dos erros; o caminho inteiro no E2E da F5.6 |
| F5.3 | Página do episódio e player: facade, API oficial do YouTube com o vídeo do `youtube-nocookie.com`, salvar a cada 10 s, ao pausar, ao terminar e ao sair (envio de saída), fila no aparelho sem rede; CSP e [ADR 0006](adr/0006-player-do-youtube.md) | G | F5.2 | A fazer | E2E da F5.6; o player real só na prévia, depois da F3.11 |
| F5.4 | Temporada e home: episódio com link, botão "Continuar", "Vídeo assistido", Continuar assistindo por episódio e sinal de que está abrindo ao tocar | M | F5.1 | A fazer | E2E da F5.6 |
| F5.5 | Denúncia de vídeo pelo aluno, com o mesmo limite do login | P | F5.3 | A fazer | E2E: o aluno avisa uma vez, e na segunda a tela diz que ele já avisou |
| F5.6 | E2E do aceite a 360 px: dois aparelhos, sem rede e de volta, denúncia e nada barrado pela CSP | M | F5.3 a F5.5 | A fazer | O aparelho A fecha o episódio em 1:35, e o B retoma em 1:35 |
| F5.7 | Fechamento: docs, Ruflo, revisão, PR e merge com o ok do autor | P | F5.1 a F5.6 | A fazer | CI verde |

## Bloqueios

| Bloqueio | Quem resolve | Próximo passo |
| --- | --- | --- |
| Disco C: com 2,1 GB livres e RAM com 0,2 a 0,5 GB livres em 10/12 (eram 4,8 GB de disco em 02/12 e 9,1 GB em 30/11) | Autor | Depois de reiniciar o PC e antes de abrir o VS Code, rodar `uv cache clean` (5,8 GB em 02/12; o `chroma-mcp` do serviço do claude-mem prende o cache enquanto roda). Revisar o pacote global `omniroute` (2,65 GB) e a pasta `C:\Drivers` (2 GB) |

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
- 06/12/2026: plano da Fase 4 aprovado. [PR #8](https://github.com/duartedaniel92/englishflix/pull/8) mesclada (`d844ecd`); o `deploy-banco` falhou na primeira tentativa, com o projeto de dev pausado por inatividade; reativado, passou na segunda, e o CI da `main` ficou verde nos cinco jobs. **Fase 3 concluída**, menos a F3.11. F4.1, F4.3 e F4.4 no mesmo dia.
- 09 e 10/12/2026: F4.2, F4.5 a F4.8 e a conferência das telas a 360 e 1280 px. Achados e corrigidos antes do commit: formulário da busca escondido sem JavaScript; 3 leituras no banco por card visível, só pelo prefetch; um erro de CSP por imagem; alvos de toque com menos de 44 px; a spec do catálogo quebrando a do painel pelo banco compartilhado.
- 10/12/2026: [PR #11](https://github.com/duartedaniel92/englishflix/pull/11) aberta e mesclada com o ok do autor. Na primeira rodada do CI, o job do E2E caiu ao subir o Supabase (porta 54322 ocupada no runner), antes de qualquer teste; repetido sem mudança, passou. Na `main`, o `deploy-banco` terminou 2 minutos e meio depois do merge. **Fase 4 concluída**.
