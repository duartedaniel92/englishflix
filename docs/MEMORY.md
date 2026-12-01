# MEMORY — EnglishFlix

Atualização: 01/12/2026. Status: Fase 3 (painel admin) em andamento na branch `feat/fase-3-admin`, sem PR.

## Estado atual

- **Fase 0 concluída** em 27/11: [PR #1](https://github.com/duartedaniel92/englishflix/pull/1) mesclado na `main`; produção pública em <https://englishflix-pearl.vercel.app>.
- **Fase 1 concluída** em 29/11. A PR 1a (esquema, RLS, harness de testes e CI do banco; [#5](https://github.com/duartedaniel92/englishflix/pull/5), `c29acba`) e a PR 1b (funções; [#6](https://github.com/duartedaniel92/englishflix/pull/6), `5fffc44`) estão mescladas e aplicadas no projeto de dev. A F1.11 provou as regras também no banco remoto. Ver [TASKS.md](TASKS.md).
- **Fase 2 concluída** em 30/11: [PR #7](https://github.com/duartedaniel92/englishflix/pull/7) mesclada (`719835c`); CI da `main` verde e `exam_xp` aplicada no projeto de dev.
- **Fase 3 em andamento** (painel admin) na branch `feat/fase-3-admin`, com o plano aprovado em 30/11. Quebra e status em [TASKS.md](TASKS.md).
- Histórico da Fase 2: branch `feat/fase-2-auth`, [PR #7](https://github.com/duartedaniel92/englishflix/pull/7). Código completo e CI verde em 30/11 (`540cc4e`), com o E2E do ciclo da conta; configuração remota feita e cadastro real no preview (F2.8). Falta o merge. Pendente do autor: um cadastro novo para conferir que o link do e-mail começa com o domínio do app e traz `token_hash` (a troca dos modelos no painel ficou com o autor; ninguém conferiu ainda).

## Decisões

| Data | Decisão | Motivo | Impacto | Fonte |
| --- | --- | --- | --- | --- |
| 27/11/2026 | Escopo, stack e regras do prompt mestre | Decisões fechadas pelo autor | Tudo | [PROMPT_MESTRE.md](PROMPT_MESTRE.md) |
| 27/11/2026 | ~~Supabase local com Docker Desktop~~ (substituída no mesmo dia pela linha abaixo) | Migrations e testes de RLS iguais na máquina e no CI | — | [ADR 0001](adr/0001-stack-e-hospedagem.md) |
| 27/11/2026 | Supabase: projeto remoto de dev + testes de banco no CI | A máquina tem 3,7 GB de RAM, 2 núcleos e pouco disco; Docker + Supabase local não cabem | Sem Docker local; projeto de dev e job de banco no CI na Fase 1 | [ADR 0002](adr/0002-supabase-remoto-e-testes-no-ci.md) |
| 27/11/2026 | Commits livres na branch da fase; push, repositório e deploy só com ok | O prompt pede commits atômicos; a regra comum pede autorização | Exceção em [RULES.md](RULES.md) | Autor |
| 27/11/2026 | Repositório público no GitHub | Portfólio; Actions ilimitado em repositório público | gitleaks obrigatório | Autor |
| 27/11/2026 | `cacheComponents` desligado | CSP com nonce exige renderização na hora, o que anula a casca estática | Modelo clássico; cache com `revalidate` | [ADR 0001](adr/0001-stack-e-hospedagem.md) |
| 27/11/2026 | ESLint fica no 9 (o npm avisa que não tem mais suporte) | `eslint-plugin-react` 7.37.5, `eslint-plugin-jsx-a11y` 6.10.2 e `eslint-plugin-import` 2.32.0 (últimas versões, usadas pelo `eslint-config-next` 16.4.6) só aceitam até o ESLint 9 | Ferramenta só de desenvolvimento; `npm audit` limpo em 27/11. Reavaliar quando o Dependabot trouxer suporte ao 10 | npm registry, 27/11/2026 |
| 27/11/2026 | shadcn/ui com o preset padrão do CLI 4 (`base-nova`: Base UI, cor neutra) | Nada depende da escolha ainda; o visual será redesenhado na direção da Fase 2 | Componentes entram com `npx shadcn add <nome>` quando forem usados, e o CLI instala as dependências de cada um (o botão gerado no init foi removido) | `components.json` |
| 27/11/2026 | Sentry fora do MVP | Decisão fechada no prompt | Exceção à definição de pronto | [RULES.md](RULES.md) |
| 27/11/2026 | Capturas da `estrutura-sugerida/` fora do Git | Material de terceiros | Mapeamento no PRD | [PRD.md](PRD.md) |
| 29/11/2026 | Erro das funções SQL: exceção com um código em inglês na mensagem (`season_locked`, `exam_cooldown`...) | O texto da tela fica no app; o código é estável e testável | O app traduz para `{ code, message }` (Fase 2) | [ARCHITECTURE.md](ARCHITECTURE.md) |
| 29/11/2026 | Limite do assistido sobre o tempo total desde o 1º registro do episódio (2× + 30 s), não por envio, como dizia o plano | Com 30 s de folga a cada envio, um envio por segundo daria 32× a velocidade | Abrir o episódio antes e voltar depois ainda passa; sem medir atenção, nenhum limite no servidor fecha isso | Migration `progress` |
| 29/11/2026 | Episódio sem quiz cadastrado conclui só com o vídeo | Um episódio publicado sem quiz não pode travar o aluno | — | Migration `progress` |
| 29/11/2026 | A tentativa vencida é fechada pelo `submit_exam` (corrige o rascunho), e não pelo `start_exam`, como dizia o plano | Um erro levantado depois da correção, no `start_exam`, desfaria a correção | O app fecha a vencida antes de começar outra (Fase 7) | Migration `exam` |
| 29/11/2026 | `export_my_data` com `security invoker` e o e-mail tirado do JWT | O RLS vira uma segunda rede; o aluno não lê `auth.users` | — | Migration `account` |
| 29/11/2026 | A nota da prova arredonda para baixo (`floor`) | Com `round`, 2 de 3 (66,7%) virava 67 e passava com mínimo de 67; 23 de 33 (69,7%) passava com 70 | Nota e aprovação sempre coerentes; com 20 questões (padrão), nada muda | Migration `exam` |
| 29/11/2026 | O sorteio da prova só usa questão com gabarito válido para o tipo: lacuna com respostas aceitas; múltipla escolha e listening com uma opção que existe | O banco aceita gabarito na forma errada, e nenhuma resposta acertaria essa questão | Questão inválida sai do sorteio sem aviso: o painel precisa mostrar isso (Fase 3) | Migration `exam` |
| 29/11/2026 | Advisor 0029 (WARN) aceito nas 6 RPCs `SECURITY DEFINER` do aluno | O aluno precisa chamá-las, e elas gravam colunas que ele não grava direto; cada uma valida sessão e regra por dentro | Não revogar o `execute` para silenciar o aviso | [ARCHITECTURE.md](ARCHITECTURE.md) |
| 30/11/2026 | Prova reprovada não rende XP; a aprovada rende o de `exam` (20) e o de `season` (100) | Decisão do autor ("Passou: ganha XP", prompt §4) | A prova ainda conta o dia do streak | Migration `exam_xp` |
| 30/11/2026 | Fase 2 sem plano aprovado antes | O autor dispensou ("pode avançar") | A quebra fica em [TASKS.md](TASKS.md) | Autor |
| 30/11/2026 | CAPTCHA pelo próprio Supabase Auth (Turnstile), pedido em todo login, não só "após falhas" como diz o prompt | O Auth confere o token, sem código nosso; o Turnstile quase sempre é invisível | Mais forte que o pedido, sem contar falhas | `supabase/config.jsonc` |
| 30/11/2026 | Links do e-mail com `token_hash` para `/auth/confirm`, com destino fixo por tipo | Funcionam se o e-mail for aberto em outro aparelho; sem parâmetro `next`, não há redirecionamento aberto | Os templates do projeto remoto precisam ser trocados (F2.8) | `supabase/templates/` |
| 30/11/2026 | Sem Upstash, o rate limit só recusa em produção (`VERCEL_ENV=production`) | Dev, CI e preview funcionam sem a conta do Upstash | Preview sem limite até configurar | `lib/rate-limit.ts` |
| 30/11/2026 | Formulários com elementos nativos e as cores do tema, sem componentes do shadcn | São poucos campos; evita instalar o Base UI nesta máquina antes da direção visual | Rever quando a direção visual for decidida | `components/auth-forms.tsx` |
| 30/11/2026 | E2E de auth só no CI, com o Supabase local e o Mailpit | A máquina não roda Docker | O fluxo completo só é provado no push | `.github/workflows/ci.yml` |
| 30/11/2026 | O ciclo da conta (cadastro, perfil, senha nova, exportação, exclusão) é um E2E só, em passos | O Auth local envia no máximo 2 e-mails por hora; um segundo cadastro passaria do limite | Fluxo novo com e-mail pede subir `email_sent` no `config.jsonc` ou caber neste teste | `e2e/conta.spec.ts` |
| 30/11/2026 | Tipos do banco gerados em `lib/database.types.ts` e passados ao cliente do servidor | O `tsc` pega coluna e RPC com nome errado | Gerar de novo a cada migration que mude o schema `public` | `lib/supabase/server.ts` |
| 30/11/2026 | Excluir a conta pede digitar EXCLUIR; depois, sai e volta à home com aviso | Aceite da F2.6; a exclusão não tem volta | — | `app/actions/auth.ts` |
| 30/11/2026 | Papel de admin aplicado na conta do autor por SQL (`app_metadata.role = 'admin'`); 1 admin de 1 usuário | Pedido do autor; o painel exige o papel | Se a conta for excluída e recriada, o papel some e precisa ser reaplicado. O JWT só traz o papel depois de sair e entrar | Autor |
| 30/11/2026 | Funções do painel `security invoker` que conferem `is_admin` por dentro; a guarda de funções do aluno passa a listar as 3 | Questão e gabarito na mesma transação; o RLS do admin continua valendo | Escrita de questão só por elas | Migration `admin` |
| 30/11/2026 | Temporada publicada é liberada (gatilho, `source = 'exam'`) para quem concluiu a temporada anterior da trilha | Pendência da Fase 1: quem terminava o conteúdo disponível não recebia a temporada publicada depois | Uma temporada publicada no meio da trilha também é liberada para quem já está à frente | Migration `admin` |
| 01/12/2026 | O painel só apaga temporada e episódio em rascunho | Apagar leva junto, em cascata, o progresso, as tentativas de prova e os flashcards dos alunos | Para apagar um publicado, volta para rascunho antes (o aluno deixa de ver) e confirma | `app/admin/actions.ts` |
| 01/12/2026 | Publicar exige o checklist (episódio publicado, quiz em todos, banco com o dobro), conferido na Server Action, não por gatilho no banco | O admin é um só e confiável; o checklist evita engano, não é fronteira de segurança | Um SQL direto do admin ainda publica sem checklist | `lib/admin-rules.ts` |
| 01/12/2026 | Temporada publicada: o painel recusa subir as questões da prova ou apagar questão do banco quando o sorteio ficaria sem questões; o resto (despublicar episódio, apagar quiz) só gera aviso na página | Sem banco suficiente, o `start_exam` falha e o aluno trava na temporada | Pendência no checklist de uma temporada publicada aparece como aviso | `app/admin/actions.ts` |
| 01/12/2026 | Contas do E2E do admin criadas pela API de admin do Auth local, com senha aleatória por conta | O Auth local manda no máximo 2 e-mails por hora; o gitleaks barrou a senha fixa no helper | O CI passa a chave de serviço do Supabase local (demonstração, pública) só ao E2E | `e2e/helpers.ts` |
| 01/12/2026 | Miniaturas dos vídeos com `next/image` sem otimização e `i.ytimg.com` liberado no `img-src` da CSP | Sem passar pela otimização de imagem da Vercel (cota do Hobby); o endereço vem da YouTube Data API | Outros domínios de imagem (capa da temporada) precisam entrar na CSP quando forem exibidos (Fase 4) | `proxy.ts` |
| 01/12/2026 | YouTube simulado no E2E (`e2e/youtube-fake.mjs`, sobe com o Playwright) e `YOUTUBE_API_URL` só para apontar o app para ele | O CI não deve gastar cota nem depender da API real; o `lookupVideo` real foi conferido contra o simulado na máquina | O formato da resposta simulada precisa acompanhar o da API se o `lookupVideo` mudar | `lib/youtube.ts` |
| 01/12/2026 | No E2E, o aluno confere o RLS pela API (supabase-js com a chave publicável) e o token fixo do Turnstile de teste | Ainda não há catálogo do aluno (Fase 4) para conferir pela tela | Quando o catálogo existir, conferir também pela tela | `e2e/helpers.ts` |

## Preferências confirmadas

- Português, linguagem simples, explicar o porquê em 1–2 frases e nomear os padrões usados.
- Uma fase por vez, com plano curto aprovado antes de codar.

## Pendências e retomada

- 27/11: o `winget install` falhou com `0x80080008` porque o serviço AppX do Windows travou; resolveu reiniciando. Instalados: gitleaks 8.30.1 (pasta do pacote no PATH do usuário) e Docker Desktop 4.100.1 (removido depois: em 28/11 não estava mais instalado).
- Sessões do Claude Code abertas antes de uma instalação herdam o PATH antigo: nesses casos, chamar pelo caminho completo ou abrir uma sessão nova.
- 27/11: erro meu na descoberta. Dei o WSL2 como instalado porque o `wsl.exe` existia, mas ele é só um atalho presente em todo Windows 11; o WSL não estava instalado. Também recomendei Docker sem olhar RAM e disco. Lição: antes de propor uma pilha local pesada, medir RAM, núcleos e disco livre.
- 27/11: histórico varrido com gitleaks (limpo); hook ativo (`npm run prepare`) e testado nos dois sentidos.
- Ao retomar: conferir o espaço livre no C: e a RAM livre (bloqueio em [TASKS.md](TASKS.md)). Fase 3 na branch `feat/fase-3-admin` (sem push nem PR): o status de cada tarefa está em [TASKS.md](TASKS.md), um commit por tarefa. O E2E do painel (`e2e/admin.spec.ts`) só roda no CI; push e PR pedem o ok do autor.
- 01/12: com 0,4 GB de RAM livre, o teste de banco ficou 52 minutos esperando o worker do Vitest e falhou sem rodar nenhum teste, enquanto um `gh run view --log` baixava o log inteiro de uma rodada do CI. Sozinho, logo depois, passou em 17 s. Lição: nada pesado em paralelo com o PGlite; lint e tipos juntos levam uns 10 minutos nesta máquina. Da Fase 2, ficou com o autor conferir o link do e-mail num cadastro novo. Na Vercel entram só 5 variáveis (as 2 `NEXT_PUBLIC_SUPABASE_*`, a chave do site do Turnstile e as 2 do Upstash); a `SUPABASE_SECRET_KEY` ainda não é usada pelo app. O conector da Vercel recebe 403 ao listar variáveis.
- **Antes do merge da Fase 2:** sem as variáveis `NEXT_PUBLIC_SUPABASE_*` na Vercel, o `proxy.ts` falha em toda página (500), inclusive em produção. A F2.8 vem antes do merge.
- Fase 3: a liberação da temporada publicada, a questão salva com o gabarito e a contagem de válidas estão na migration `admin` (F3.1). Falta o painel usá-las. Não oferecer exclusão no `xp_config`: o `award_xp` exige a linha, e sem ela o envio do quiz e da prova falha.
- Fase 7: a revisão da prova numa visita posterior precisa de uma função que devolva o enunciado das questões da tentativa enviada (o aluno não lê `exam_questions`). O app também precisa fechar a tentativa vencida com `submit_exam` antes de começar outra.
- Dependabot aberto em 28/11: [#3](https://github.com/duartedaniel92/englishflix/pull/3) (ESLint 10) tem CI verde, mas antes do merge falta provar com violações de propósito que o piso do ESLint continua barrando; [#4](https://github.com/duartedaniel92/englishflix/pull/4) (TypeScript 7) quebra no `npm ci` porque o `typescript-eslint` ainda não aceita o 7. Esperar.
- Produção: só o domínio `englishflix-pearl.vercel.app` é público; os endereços longos de deploy pedem login da Vercel (esperado).
- Vercel: projeto `englishflix` (`prj_75oI0hLlUVYmTV8cMuEae16l9CtC`) no time `team_TJPbgfxkBJ9lqXbpyUbk8O2R`, Node 26.x, região `iad1`. O conector consegue ler projeto e deploys, mas não criar projeto.
- Supabase: organização "Portifolio Duarte" no limite do plano gratuito (2 projetos ativos). Projeto de dev: `englishflix-sp` em sa-east-1 (ref `tzjtoaeweywqbippiylv`), com as 9 migrations das PRs 1a (28/11) e 1b (29/11) (ADR 0004). O `englishflix` de Ohio (ref `kqqktrplaylqhevdldtk`, vazio) está pausado; apagá-lo é opcional.
- Máquina de desenvolvimento: Celeron N4020 (2 núcleos), 3,7 GB de RAM, disco C: de 117 GB (10,1 GB livres em 29/11; a paginação ocupa 8,8 GB porque falta RAM). Rodar um processo pesado por vez e evitar ferramentas que exigem Docker ou muita RAM.
- 27/11: o conector da Vercel (MCP) recebeu 403 ao criar projeto no time `team_TJPbgfxkBJ9lqXbpyUbk8O2R`. Ele serve para consultar, mas a criação foi feita pelo painel.
- Se o `npx ruflo` falhar com ENOENT no `package.json` de `npm-cache\_npx\<hash>`, apagar essa pasta: é um download interrompido (aconteceu quando a sessão caiu).
- Direção visual (`impeccable`): adiada; os formulários da Fase 2 usam elementos nativos com as cores do tema. O ADR da CSP saiu ([ADR 0005](adr/0005-csp-com-nonce.md)).
- 30/11: o `supabase/config.jsonc` (Supabase local e CI) já exige confirmação de e-mail, senha de 10+ com minúscula, maiúscula e número, troca de senha com login recente e Turnstile de teste. O projeto remoto ainda está no padrão fraco: ajustar no painel (F2.8).
- A CLI do Supabase 3.4.0 usa `config.jsonc` (não mais `config.toml`) e oferece uma pilha local experimental (`SUPABASE_EXPERIMENTAL_STACK=1`); ficamos na pilha estável.

## Skills: nomes do prompt → nomes reais

| No prompt mestre | Skill instalada |
| --- | --- |
| `agent-skills:spec` | `agent-skills:spec-driven-development` |
| `agent-skills:plan` | `agent-skills:planning-and-task-breakdown` |
| `agent-skills:constraints` | `agent-skills:constraint-driven-development` |
| `agent-skills:build` | `agent-skills:incremental-implementation` |
| `agent-skills:test` | `agent-skills:test-driven-development` |
| `agent-skills:review` | `agent-skills:code-review-and-quality` |
| `agent-skills:ship` | `agent-skills:shipping-and-launch` |
| `agent-skills:webperf` | `agent-skills:performance-optimization` + agente `web-performance-auditor` |
| `impeccable` | `impeccable:impeccable` |
| `vercel-react-best-practices`, `web-design-guidelines`, `webapp-testing` | prefixo `anthropic-skills:` |

## Tentativas e lições

- 27/11/2026: `npx` e `npm install` lentos nesta máquina. Dois processos npm ao mesmo tempo (download do Ruflo + `create-next-app`) travaram; a sessão caiu com o scaffold sem `node_modules`. Lição: rodar um processo npm por vez, em segundo plano.
- 27/11/2026: o primeiro `npm install` (358 pacotes) levou 31 minutos. Juntar dependências num único install.
- 27/11/2026: o `create-next-app` 16.4.6 com `--yes` liga `cacheComponents` e `partialPrefetching` por padrão e usa `@tailwindcss/turbopack` em vez de PostCSS.
- 27/11/2026: a doc instalada (`content-security-policy.md`) confirma que nonce exige renderização dinâmica e que PPR é incompatível com CSP de nonce; cita SRI (experimental) como alternativa que mantém páginas estáticas, a avaliar no ADR da Fase 2. A doc chama o modelo sem Cache Components de "Previous Model": suportado, mas não é a direção do framework. `partialPrefetching` só funciona com `cacheComponents`.
- 28/11/2026: o disco C: chegou a 4 MB livres, e a sessão anterior tinha travado nesse estado. Os caches de npm, npx, uv, pip, pnpm e bun somavam cerca de 14 GB. Lição: no início de cada sessão, conferir o espaço livre (`Get-PSDrive C`); abaixo de 2 GB, limpar caches antes de rodar npm, build ou testes. O `npm cache clean` não apaga a pasta `_npx` (3,45 GB aqui, com cópias repetidas de ferramentas), e o `uv cache clean` espera o `chroma-mcp`, aberto pelo serviço do claude-mem (`bun worker-service.cjs --daemon`), que continua rodando com o VS Code fechado. Rodar logo depois de reiniciar, antes de abrir o VS Code.
- 28/11/2026: o `deploy-banco` falhou três vezes com `28P01` (senha recusada) no session pooler de São Paulo. O workflow não mudou entre as tentativas e passou depois que o autor regravou o segredo (13:38 UTC), então o problema estava na credencial (o valor do segredo ou uma senha ainda não propagada no pooler), não no CI. Lição: `28P01` no pooler é a senha ou a URI; testar a URI na máquina (`npx supabase db push --remote=<URI> --dry-run`) antes de gravá-la, resetar a senha no projeto certo (`englishflix-sp`) e não deixar os colchetes do modelo `[YOUR-PASSWORD]`.
- 29/11/2026: o teste do `delete_my_account` achou um bug da PR 1a. O gatilho de auditoria de `video_reports` disparava na cascata da exclusão (user_id vira null) e registrava a mudança em nome do aluno que estava sendo apagado; a chave estrangeira do `audit_log` barrava, e quem já tinha denunciado um vídeo não conseguia excluir a conta. O teste da PR 1a apagava como superusuário, sem sessão, e o gatilho não disparava. Lição: testar a exclusão pelo caminho real (RPC com o JWT de um aluno que tem dados em todas as tabelas).
- 29/11/2026: todos os testes da PR 1b passaram na primeira implementação. Por isso cada um foi rodado também contra uma violação de propósito (a regra tirada da migration), e todos ficaram vermelhos.
- 29/11/2026: a revisão antes do push achou duas falhas na prova que os testes não pegavam: a nota com `round` aprovava quem ficou logo abaixo do mínimo, e questão com gabarito na forma errada entrava no sorteio. Lição: em regra com limite (≥70%), testar o caso logo abaixo dele com divisão não exata; e conferir o que o esquema aceita, não só o que o painel vai mandar.
- 30/11/2026: na F2.8, o primeiro redeploy do preview falhou no build. As variáveis foram coladas com os marcadores do bloco que eu passei (`<do passo 2>`), e o cliente do Upstash recusa URL inválida já ao carregar o módulo. O segundo redeploy foi feito no deploy de produção (o primeiro da lista), e o preview seguiu no deploy antigo, sem variáveis (500 em toda página). Lições: em bloco para colar, nenhum marcador no lugar do valor; depois de mexer em variável, conferir que o deploy da branch ficou Ready antes de testar.
- 30/11/2026: no primeiro cadastro real (F2.8), o e-mail veio com o modelo padrão do Supabase (link para `/auth/v1/verify`, que devolve a sessão no fragmento da URL). O primeiro clique confirmou a conta, mas o `/auth/confirm` não vê o fragmento e mostrou "o link expirou"; os cliques seguintes acharam o token já usado. O sinal nos logs do Auth: `GET /verify` vindo do navegador (Chrome, IP do aluno) em vez de `POST /verify` vindo do servidor (agente `node`). Lição: conferir que o link do e-mail começa com o domínio do app e traz `token_hash`.
- 30/11/2026: sonda do CAPTCHA do Auth sem deixar rastro: `POST /auth/v1/recover` com a chave publicável, um e-mail fictício e sem token. Com o CAPTCHA ligado, volta 400 `captcha_failed`; sem ele, 200 e nenhum e-mail sai (o usuário não existe).
- 29/11/2026: rodar um arquivo de teste sozinho pode estourar os 60 s do primeiro teste enquanto o PGlite sobe a frio (aconteceu uma vez; na segunda rodada, passou). Antes de investigar, rodar de novo.
- 29/11/2026: a #6 parecia mesclada, mas o GitHub ainda a mostrava aberta (provavelmente o "Confirm merge" ficou sem clique). Lição: antes do pós-merge, conferir `merged` na API e a cabeça da `main`.
- 29/11/2026: o `db advisors` da CLI 3.4.0 respondeu "No issues found", mas o `get_advisors` da plataforma mostrou o WARN 0029. A CLI e a plataforma não rodam o mesmo conjunto de lints; conferir os dois.
- 29/11/2026: prova no banco remoto sem deixar rastro: um bloco `do $$ ... $$` cria os dados como `postgres`, age como o aluno (`set_config('request.jwt.claims', ...)` e `set local role authenticated`, como o PostgREST faz) e termina com `raise exception` trazendo o resultado. O erro desfaz tudo; depois, conferir que nada ficou.
- 27/11/2026: Vitest 5.1.2 no Windows não roda nenhum teste se o terminal abrir em `c:` minúsculo (o VS Code abre assim): o caminho vira `c:` de um lado e `C:` do outro, e o Vitest se carrega duas vezes ("failed to find the current suite"). `resolve.preserveSymlinks` **não** resolveu. Solução: `npm test` chama `scripts/vitest.mjs`, que roda o Vitest a partir de `realpathSync.native` (caminho canônico). Usar `npm test`, não `npx vitest`, nesses terminais.
- 27/11/2026: revisão (ponytail-review) das mudanças da T4/T6: a trava de segredo passou do runtime para o build; regra de teste pulado ampliada (`skipIf`, `runIf`, `fail`, `fails`); scripts faltantes adicionados; linhas redundantes removidas.
- 27/11/2026: o `shadcn init` (CLI 4.23) troca `clsx` + `tailwind-merge` pelo pacote `cn` (oficial, do autor do shadcn) e espera a fonte em `--font-sans`. O layout do `create-next-app` usava `--font-geist-sans`, e a fonte caía no padrão do navegador até a variável ser renomeada. As dependências instaladas por antecipação e não usadas (`clsx`, `tailwind-merge`, `lucide-react`) foram removidas. Lição: deixar o CLI instalar o que ele usa.
- Ruflo 3.80.11 (pacote oficial `ruflo`, ruvnet), 27/11/2026, rodado de fora do repositório, sem `init` nem hooks: `analyze code` dos tipos security, quality e complexity em `app/`, `lib/`, `scripts/` e `e2e/` (7 arquivos). Resultado: 0 padrões de segurança, nenhum TODO, aninhamento máximo de 3 níveis. Limitação: varredura estática por padrões; não cobre configs, o workflow do CI nem SQL (ainda não há), e não substitui testes, lint e revisão. Relatório: [reviews/2026-11-27-ruflo-fase0.txt](reviews/2026-11-27-ruflo-fase0.txt).

## Cuidados

Nunca guardar credenciais, tokens ou dados pessoais. Marcar decisões substituídas. Não transformar resultados antigos de testes em garantias atuais.
