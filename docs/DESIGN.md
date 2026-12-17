# DESIGN — EnglishFlix

Status: regras de UX aprovadas; identidade visual **a definir com o autor depois do catálogo** (decisão de 06/12). As telas de hoje usam só as cores e a fonte do tema. Atualização: 16/12/2026.

## Experiência desejada

- Aluno no celular, em sessões curtas (um episódio por vez). Mobile-first a partir de **360 px**.
- Navegação de catálogo (fileiras horizontais de temporadas), mas com **identidade própria**: nada de copiar a marca, as cores ou o logotipo da Netflix.
- Interface em PT-BR, textos curtos e claros. Conteúdo educativo em inglês.
- O aluno sempre vê o próximo passo. Temporada bloqueada mostra **o que falta** (X/Y episódios, prova), nunca só um cadeado.

## Direção visual

A definir com o autor (skill `impeccable` / `frontend-design`), agora que o catálogo existe para receber a direção. Evitar: gradiente roxo/azul, card com sombra genérica, emoji como ícone, hero genérico, tudo centralizado.

## Fundamentos

- **Tema escuro por padrão** (`class="dark"` no `<html>`), contraste WCAG 2.2 AA.
- Tokens centralizados em CSS variables no `app/globals.css` (padrão shadcn/ui + Tailwind). Nenhuma cor solta em componente.
- No máximo 2 famílias tipográficas, via `next/font`.
- Movimento respeita `prefers-reduced-motion`.

## Componentes e fluxos

- shadcn/ui (preset `base-nova`, sobre Base UI) como base; componente entra no projeto só quando for usado, com `npx shadcn add <nome>`.
- Fonte provisória: Geist (veio do `create-next-app`). A tipografia definitiva sai da direção visual.
- Todo estado desenhado: carregando (skeleton), vazio (com a próxima ação), erro (com como tentar de novo), sucesso.
- Feedback imediato: UI otimista em "Minha lista" e no progresso; o progresso nunca se perde por falha de rede.
- **Player:** facade (miniatura + botão); o iframe do YouTube só carrega quando o aluno interage. Nunca mascarar nem sobrepor os controles do YouTube.
- **Prova:** timer visível, rascunho salvo, confirmação antes de enviar, resultado com revisão dos erros.

## Acessibilidade e responsividade

- Alvos de toque ≥ 44 px. Navegação completa por teclado, foco visível, `aria` correto, HTML semântico.
- PWA instalável (manifest + service worker do shell).
- Testar em 360 px e em desktop.

## Metas de performance (mobile, 4G)

LCP < 2,5 s · INP < 200 ms · CLS < 0,1. Server Components por padrão, `next/image`, fontes otimizadas, pouco JS no cliente.

## Validação

| Data | O quê | Ambiente | Resultado |
| --- | --- | --- | --- |
| 10/12/2026 | Catálogo: home, busca, detalhe da temporada, 404 e erro | Chromium a 360 e 1280 px, com o build de produção e um Supabase imitado | Sem rolagem lateral. Alvos de toque de 44 px ou mais (Perfil, Sair e Início tinham menos; corrigidos). Foco visível pelo teclado. Conferidos: carregando, vazio, erro com "Tentar de novo", sem rede e bloqueada dizendo o que falta. Nada barrado pela CSP. Não conferido: aparelho real, leitor de tela e axe (Fase 9) |
| 14/12/2026 | Player e progresso: home com o Continuar assistindo, episódio (capa, tocando, sem rede e de volta, aviso aberto, enviado e repetido, temporada bloqueada, vídeo fora do ar) e temporada com os episódios em link | Chromium a 360 e 1280 px, com o build de produção, um Supabase imitado e o player do YouTube imitado | Sem rolagem lateral. Alvos de toque de 44 px ou mais (os radios do aviso têm 20 px, mas o rótulo inteiro, com 44 px de altura, é o alvo). Foco: na capa do player, o contorno não aparecia (o quadro do vídeo cortava o que passava da borda); corrigido, com teste que compara a capa com e sem foco. Ao abrir o vídeo, o foco vai para o player. A CSP barrou só o teste de `eval` do zod 4, sem efeito para o aluno (achado menor, com o autor). Não conferido: o player real do YouTube (prévia, depois da F3.11), aparelho real, leitor de tela e axe (Fase 9) |
| 16/12/2026 | Tarefas: episódio com as três abas (Tarefas com o que falta, quiz e shadowing; Vocabulário com palavras e vazio; Escrita salva), quiz enviado, episódio sem quiz e revisão de flashcards (carta, resposta, fim e sem cartas) | Chromium a 360 e 1280 px, com o build de produção e um Supabase imitado | Sem rolagem lateral. Alvos de toque de 44 px ou mais (rádios e caixas de 20 px, dentro de rótulos de 44 px de altura). Foco visível nas abas, que trocam pelas setas; ao ver a resposta, o foco vai para ela e, depois da nota, para a próxima carta. A CSP barrou só o teste de `eval` do zod 4 (achado menor da Fase 5, com o autor). Não conferido: aparelho real, leitor de tela e axe (Fase 9) |
