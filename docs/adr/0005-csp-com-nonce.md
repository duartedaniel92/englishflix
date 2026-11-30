# ADR 0005 — CSP com nonce e todas as páginas dinâmicas

Status: aceito. Data: 30/11/2026.

## Contexto

O prompt (§8) pede CSP com nonce. No Next 16, o `proxy.ts` gera o nonce a cada requisição, e o Next o aplica nos scripts ao renderizar. Uma página estática, gerada no build, não recebe o nonce; com `'strict-dynamic'`, ela perde todo o JavaScript sem dar erro. A doc instalada (`content-security-policy.md`) confirma: com nonce, toda página precisa ser dinâmica, e o PPR fica incompatível. A alternativa sem nonce (hashes com SRI) ainda é experimental.

## Decisão

- CSP no `proxy.ts`, com nonce e `'strict-dynamic'`. A única origem externa é o Turnstile (script e frame); o YouTube entra na Fase 5.
- O layout raiz chama `connection()`: toda página renderiza na hora, inclusive as de conteúdo fixo (termos, privacidade).
- Os headers que não mudam (HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy`) ficam no `next.config.ts`, que também cobre os arquivos estáticos.

## Consequências

- Boa: nenhum script injetado roda sem o nonce, e não há página estática que perde o JavaScript em silêncio.
- Ruim: sem cache estático; cada página custa uma execução de função, o que a região `gru1` ameniza ([ADR 0004](0004-regiao-sao-paulo.md)). As listas públicas da Fase 4 também serão dinâmicas.
- Reversão: trocar o nonce por hashes e tirar o `connection()` devolve as páginas estáticas.
