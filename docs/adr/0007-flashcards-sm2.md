# ADR 0007 — Flashcards com SM-2 simplificado

Status: aceito. Data: 15/12/2026.

## Contexto

A Fase 6 traz a revisão de flashcards com repetição espaçada. O prompt (§4) pede "SM-2 simplificado; as cartas vêm do vocabulário de cada episódio". A tabela `flashcard_reviews` existe desde a Fase 1 (facilidade, intervalo em dias, repetições e próxima revisão), e o aluno só a lê. O XP de revisão vem do `xp_config` (`review` = 1), e o `xp_events` dá XP uma vez por referência (aluno, tipo e `ref_id`).

O SM-2 original tem seis notas (0 a 5) e não mexe na facilidade quando o aluno erra. Apps de estudo costumam mostrar só quatro botões.

## Decisão

- **Notas:** quatro botões, Errei, Difícil, Bom e Fácil (`p_grade` de 0 a 3), que valem a qualidade 1, 3, 4 e 5 do SM-2.
- **Facilidade:** começa em 2,5 e muda a cada revisão pela fórmula do SM-2, `EF + 0,1 − (5 − q) × (0,08 + (5 − q) × 0,02)`: Errei −0,54, Difícil −0,14, Bom 0 e Fácil +0,1. Nunca fica abaixo de 1,3.
- **Intervalo:** errou, a carta recomeça (repetições 0) e volta em 10 minutos. Acertou: 1 dia na primeira vez, 6 na segunda e, daí em diante, o intervalo anterior × a facilidade nova, arredondado.
- **Carta que ainda não venceu:** a revisão não muda nada e não rende XP. Um clique repetido ou uma aba velha não mexe na agenda.
- **Baralho:** o vocabulário dos episódios que o aluno começou (tem linha em `episode_progress`) e ainda pode estudar. A lista traz primeiro as vencidas, da mais atrasada para a menos, e depois as novas, na ordem da trilha. Vêm 20 por vez, no máximo 50.
- **XP e streak:** 1 XP por carta por dia de São Paulo. A referência no `xp_events` é o UUID tirado do MD5 da carta com a data. Toda revisão que muda a agenda conta o dia para o streak.
- **Funções:** `due_flashcards` (`security invoker`: lê pelo RLS do aluno) e `review_flashcard` (`security definer`: grava o que o aluno não grava direto).

## Consequências

- Boa: regra curta e testada no banco, sem tabela nova; pela API, o aluno não mexe na própria agenda nem no XP.
- Ruim: Errei também baixa a facilidade (no SM-2 original, não), então uma carta difícil volta a crescer mais devagar. A carta errada não volta na mesma sessão da tela; aparece na próxima, passados 10 minutos.
- O MD5 serve de identificador do XP diário; a chance de duas cartas do mesmo aluno colidirem é desprezível.
- Reversão: mudar a fórmula na função vale para as revisões seguintes; as agendas já salvas continuam valendo.
