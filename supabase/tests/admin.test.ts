import type { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { createEpisode, createLevel, createSeason } from "./fixtures";
import { as, createUser, database, type User } from "./harness";

const saveQuiz = (db: PGlite, who: User, episode: string, correct: number, id: string | null = null, options = ["a", "b", "c"]) =>
  as(db, who, (tx) =>
    tx.query<{ id: string }>(
      "select public.admin_save_quiz_question(p_episode_id => $1, p_prompt => 'Pick one', p_options => $2, p_correct_option => $3, p_id => $4) as id",
      [episode, JSON.stringify(options), correct, id],
    ),
  ).then((r) => r.rows[0]?.id ?? "");

interface ExamInput {
  id?: string;
  season?: string | null;
  placementLevel?: string | null;
  type: "mcq" | "cloze" | "listening";
  options?: string[] | null;
  correct?: number | null;
  accepted?: string[] | null;
}

const saveExam = (db: PGlite, who: User, q: ExamInput) =>
  as(db, who, (tx) =>
    tx.query<{ id: string }>(
      `select public.admin_save_exam_question(p_season_id => $1, p_placement_level_id => $2, p_type => $3, p_prompt => 'Prompt',
                                              p_options => $4, p_correct_option => $5, p_accepted_answers => $6, p_id => $7) as id`,
      [
        q.season ?? null,
        q.placementLevel ?? null,
        q.type,
        q.options === undefined ? null : JSON.stringify(q.options),
        q.correct ?? null,
        q.accepted ?? null,
        q.id ?? null,
      ],
    ),
  ).then((r) => r.rows[0]?.id ?? "");

const count = async (db: PGlite, sql: string, params: unknown[]) => Number((await db.query<{ n: number }>(sql, params)).rows[0]?.n);

describe("questões pelo painel", () => {
  it("o quiz salva a questão e o gabarito juntos, e só o admin salva", async () => {
    const db = await database();
    const [admin, ana] = [await createUser(db, { admin: true }), await createUser(db)];
    const episode = await createEpisode(db, await createSeason(db));
    const questions = () => count(db, "select count(*) as n from public.quiz_questions where episode_id = $1", [episode]);

    const id = await saveQuiz(db, admin, episode, 1);
    const key = () => db.query<{ correct_option: number }>("select correct_option from public.quiz_answer_keys where question_id = $1", [id]);
    expect((await key()).rows[0]?.correct_option).toBe(1);

    await expect(saveQuiz(db, ana, episode, 1)).rejects.toMatchObject({ message: "not_admin" });
    // Opção que não existe: nada é salvo, nem a questão sem gabarito (ela travaria o quiz).
    await expect(saveQuiz(db, admin, episode, 3)).rejects.toMatchObject({ message: "invalid_answer_key" });
    expect(await questions()).toBe(1);

    await saveQuiz(db, admin, episode, 0, id, ["x", "y"]);
    expect((await key()).rows[0]?.correct_option).toBe(0);
    expect(await questions()).toBe(1);
  });

  it("a prova recusa gabarito que não serve para o tipo da questão", async () => {
    const db = await database();
    const [admin, ana] = [await createUser(db, { admin: true }), await createUser(db)];
    const season = await createSeason(db);
    const invalid = { message: "invalid_answer_key" };

    await expect(saveExam(db, ana, { season, type: "cloze", accepted: ["drink"] })).rejects.toMatchObject({ message: "not_admin" });
    await expect(saveExam(db, admin, { season, type: "cloze", correct: 0 })).rejects.toMatchObject(invalid);
    await expect(saveExam(db, admin, { season, type: "cloze", accepted: [] })).rejects.toMatchObject(invalid);
    await expect(saveExam(db, admin, { season, type: "mcq", options: ["a", "b"], correct: 2 })).rejects.toMatchObject(invalid);
    await expect(saveExam(db, admin, { season, type: "mcq", options: ["a", "b"], accepted: ["a"] })).rejects.toMatchObject(invalid);

    expect(await saveExam(db, admin, { season, type: "cloze", accepted: ["drink"] })).not.toBe("");
    expect(await saveExam(db, admin, { season, type: "mcq", options: ["a", "b"], correct: 1 })).not.toBe("");
    expect(await saveExam(db, admin, { placementLevel: await createLevel(db), type: "mcq", options: ["a", "b"], correct: 0 })).not.toBe("");
  });

  it("a edição troca o tipo da questão e o formato do gabarito, e recusa questão que não existe", async () => {
    const db = await database();
    const admin = await createUser(db, { admin: true });
    const season = await createSeason(db);
    const id = await saveExam(db, admin, { season, type: "mcq", options: ["a", "b"], correct: 1 });

    await saveExam(db, admin, { id, season, type: "cloze", accepted: ["drink"] });
    const { rows } = await db.query<{ type: string; options: unknown; correct_option: number | null; accepted_answers: string[] | null }>(
      `select q.type, q.options, k.correct_option, k.accepted_answers
         from public.exam_questions q join public.exam_answer_keys k on k.question_id = q.id where q.id = $1`,
      [id],
    );
    expect(rows).toEqual([{ type: "cloze", options: null, correct_option: null, accepted_answers: ["drink"] }]);

    await expect(saveExam(db, admin, { id: crypto.randomUUID(), season, type: "cloze", accepted: ["x"] })).rejects.toMatchObject({
      message: "question_not_found",
    });
  });

  it("a contagem do banco da prova segue a regra do sorteio", async () => {
    const db = await database();
    const [admin, ana] = [await createUser(db, { admin: true }), await createUser(db)];
    const season = await createSeason(db);
    await db.query("update public.seasons set exam_question_count = 2 where id = $1", [season]);
    for (let i = 0; i < 3; i++) await saveExam(db, admin, { season, type: "mcq", options: ["a", "b", "c"], correct: 1 });
    // Gabarito inválido gravado fora do painel: conta no total, não no sorteio.
    const broken = (
      await db.query<{ id: string }>(`insert into public.exam_questions (season_id, type, prompt, options) values ($1, 'mcq', 'P', '["a", "b"]') returning id`, [season])
    ).rows[0]?.id;
    await db.query("insert into public.exam_answer_keys (question_id, correct_option) values ($1, 5)", [broken]);

    const bank = await as(db, admin, (tx) => tx.query<{ bank: unknown }>("select public.admin_exam_bank($1) as bank", [season]));
    expect(bank.rows[0]?.bank).toEqual({ total: 4, valid: 3, needed: 4 });
    // O aluno não vê o tamanho nem a validade do banco, nem se um dia o RLS da tabela mudar.
    await expect(as(db, ana, (tx) => tx.query("select public.admin_exam_bank($1)", [season]))).rejects.toMatchObject({ message: "not_admin" });

    await db.query("insert into public.user_season_state (user_id, season_id, state, source) values ($1, $2, 'unlocked', 'start')", [ana.id, season]);
    const start = () => as(db, ana, (tx) => tx.query("select public.start_exam($1)", [season]));
    await expect(start()).rejects.toMatchObject({ message: "exam_unavailable" });
    await saveExam(db, admin, { season, type: "cloze", accepted: ["ok"] });
    await expect(start()).resolves.toBeDefined();
  });
});

describe("publicar temporada", () => {
  const state = (db: PGlite, who: User, season: string) =>
    db.query<{ state: string; source: string }>("select state, source from public.user_season_state where user_id = $1 and season_id = $2", [who.id, season]);
  const setState = (db: PGlite, who: User, season: string, s: "unlocked" | "completed") =>
    db.query("insert into public.user_season_state (user_id, season_id, state, source, completed_at) values ($1, $2, $3, 'start', $4)", [
      who.id,
      season,
      s,
      s === "completed" ? new Date() : null,
    ]);
  const publish = (db: PGlite, admin: User, season: string, status = "published") =>
    as(db, admin, (tx) => tx.query("update public.seasons set status = $2 where id = $1", [season, status]));

  it("libera a temporada para quem concluiu a anterior da trilha, e só para essas pessoas", async () => {
    const db = await database();
    const level = await createLevel(db);
    const previous = await createSeason(db, { levelId: level });
    const next = await createSeason(db, { levelId: level, status: "draft" });
    const [admin, done, studying, outsider] = [
      await createUser(db, { admin: true }),
      await createUser(db),
      await createUser(db),
      await createUser(db),
    ];
    await setState(db, done, previous, "completed");
    await setState(db, studying, previous, "unlocked");

    await publish(db, admin, next);

    expect((await state(db, done, next)).rows).toEqual([{ state: "unlocked", source: "exam" }]);
    expect((await state(db, studying, next)).rows).toEqual([]);
    expect((await state(db, outsider, next)).rows).toEqual([]);
  });

  it("vale da última temporada de um nível para a primeira do seguinte, e publicar de novo não duplica", async () => {
    const db = await database();
    const previous = await createSeason(db, { levelId: await createLevel(db) });
    const next = await createSeason(db, { levelId: await createLevel(db), status: "draft" });
    const [admin, done] = [await createUser(db, { admin: true }), await createUser(db)];
    await setState(db, done, previous, "completed");

    await publish(db, admin, next);
    await publish(db, admin, next, "draft");
    await publish(db, admin, next);

    expect((await state(db, done, next)).rows).toEqual([{ state: "unlocked", source: "exam" }]);
  });

  it("conta como anterior a última publicada (rascunho no meio fica de fora), não uma mais antiga", async () => {
    const db = await database();
    const level = await createLevel(db);
    const first = await createSeason(db, { levelId: level });
    const previous = await createSeason(db, { levelId: level });
    await createSeason(db, { levelId: level, status: "draft" });
    const next = await createSeason(db, { levelId: level, status: "draft" });
    const [admin, done, behind] = [await createUser(db, { admin: true }), await createUser(db), await createUser(db)];
    await setState(db, done, previous, "completed");
    await setState(db, behind, first, "completed");
    await setState(db, behind, previous, "unlocked");

    await publish(db, admin, next);

    expect((await state(db, done, next)).rows).toEqual([{ state: "unlocked", source: "exam" }]);
    expect((await state(db, behind, next)).rows).toEqual([]);
  });

  it("libera quando uma temporada publicada muda de lugar na trilha", async () => {
    const db = await database();
    const level = await createLevel(db);
    const [first, second, moved] = [
      await createSeason(db, { levelId: level }),
      await createSeason(db, { levelId: level }),
      await createSeason(db, { levelId: level }),
    ];
    // Posições com folga, para a temporada caber entre as outras duas.
    for (const [season, position] of [[first, 10], [second, 30], [moved, 40]] as const) {
      await db.query("update public.seasons set position = $2 where id = $1", [season, position]);
    }
    const [admin, student] = [await createUser(db, { admin: true }), await createUser(db)];
    await setState(db, student, first, "completed");
    await setState(db, student, second, "unlocked");
    expect((await state(db, student, moved)).rows).toEqual([]);

    // Sem liberar aqui, o aluno nunca a receberia: depois da segunda, o sorteio da próxima não a acha mais.
    await as(db, admin, (tx) => tx.query("update public.seasons set position = 20 where id = $1", [moved]));

    expect((await state(db, student, moved)).rows).toEqual([{ state: "unlocked", source: "exam" }]);
  });
});
