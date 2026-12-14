# ADR 0006 — Player do YouTube pela IFrame API e progresso por rota

Status: aceito. Data: 13/12/2026.

## Contexto

A Fase 5 põe o vídeo na página do episódio e guarda onde o aluno parou: a cada 10 s tocando, ao pausar, ao terminar e ao sair, para retomar no mesmo ponto em outro aparelho. O prompt (§8) exige o player oficial, sem esconder nem cobrir os controles, e o crédito ao canal. A CSP tem nonce e `'strict-dynamic'` ([ADR 0005](0005-csp-com-nonce.md)).

Para conversar com o player havia três caminhos: o iframe puro com `postMessage` (protocolo não documentado), a IFrame API oficial ou uma biblioteca (dependência nova). Para salvar, uma Server Action ou uma rota: ao fechar a página, só o `navigator.sendBeacon` sai com certeza, e ele faz um POST simples, que uma Server Action não aceita.

## Decisão

- **Player:** IFrame API oficial, carregada só no toque (antes, uma capa com a miniatura e o botão "Assistir" ou "Continuar de m:ss"). O vídeo abre em `https://www.youtube-nocookie.com`, com `start` e `end` do trecho do episódio. O script `https://www.youtube.com/iframe_api` não entra na CSP: é inserido por código com nonce e passa pelo `'strict-dynamic'`. O `frame-src` ganha o `youtube-nocookie.com`.
- **Progresso:** rota `POST /episodios/[id]/progresso`, que confere a origem do pedido (CSRF), valida id e corpo com zod, exige sessão e chama o `record_progress`. Erros no formato `{ code, message }`, em PT-BR.
- **Envio:** `fetch` com `keepalive` (a cada 10 s tocando, ao pausar, ao terminar e ao sair do episódio pelo app) e `sendBeacon` ao esconder ou fechar a página. Só salva depois que o vídeo tocou: abrir e sair sem assistir não apaga a posição guardada.
- **Fila no aparelho:** cada envio fica antes no `localStorage`, com a hora do aparelho. Ao abrir o episódio, ela sobe se for mais nova que o `updated_at` do banco; senão, sai. O evento `online` reenvia.
- **Posição:** segundos desde o começo do trecho (`start_s`), a mesma conta do `record_progress`. Faltando 10 s ou menos, a retomada recomeça do início.

## Consequências

- Boa: o progresso sobrevive a fechar a aba e à falta de rede; nenhuma dependência nova; a capa evita carregar o YouTube em quem só olha a página.
- Ruim: o script do YouTube roda sem SRI, confiado pelo `'strict-dynamic'` (o player oficial exige o script deles). Relógio do aparelho diferente do servidor pode reenviar uma posição antiga. A resposta do beacon não volta: a fila confere na próxima visita.
- O E2E usa uma IFrame API imitada (`e2e/youtube-player-fake.ts`); o player real é conferido no preview, com um episódio de verdade (F3.11).
- Reversão: trocar a rota por Server Action se o beacon deixar de ser preciso; tirar a capa carrega o iframe direto; o `frame-src` volta a ter só o Turnstile.
