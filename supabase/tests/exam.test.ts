import type { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { createEpisode, createLevel, createSeason } from "./fixtures";
import { as, createUser, database, type User } from "./harness";

type QuestionType = "mcq" | "listening" | "cloze";

interface Exam {
  attempt_id: string;
  expires_at: string;
  answers: Record<string, unknown>;
  questions: { id: string; type: QuestionType }[];
}

const QUESTION_SQL: Record<QuestionType, string> = {
  mcq: `insert into public.exam_questions (season_id, type, prompt, options) values ($1, 'mcq', 'Pick one', '["a", "b", "c"]') returning id`,
  listening: `insert into public.exam_questions (season_id, type, prompt, options, media_video_id, media_start_s, media_end_s)
              values ($1, 'listening', 'What did she say?', '["a", "b", "c"]', 'dQw4w9WgXcQ', 10, 20) returning id`,
  cloze: "insert into public.exam_questions (season_id, type, prompt) values ($1, 'cloze', 'I ___ coffee') returning id",
};

/** Questão da prova com gabarito: a opção certa ou, na lacuna, as respostas aceitas. */
async function question(db: PGlite, season: string, type: QuestionType, answer: number | string[]): Promise<string> {
  const id = (await db.query<{ id: string }>(QUESTION_SQL[type], [season])).rows[0]?.id ?? "";
  await db.query(
    Array.isArray(answer)
      ? "insert into public.exam_answer_keys (question_id, accepted_answers) values ($1, $2)"
      : "insert into public.exam_answer_keys (question_id, correct_option) values ($1, $2)",
    [id, answer],
  );
  return id;
}

const unlock = (db: PGlite, who: User, season: string) =>
  db.query("insert into public.user_season_state (user_id, season_id, state, source) values ($1, $2, 'unlocked', 'start')", [who.id, season]);

/** Temporada liberada para `who` e pronta para a prova: sorteia 2 de 4 questões, todas com a opção 1 certa. */
async function examSeason(db: PGlite, who: User): Promise<string> {
  const season = await createSeason(db);
  await db.query("update public.seasons set exam_question_count = 2 where id = $1", [season]);
  for (let i = 0; i < 4; i++) await question(db, season, "mcq", 1);
  await unlock(db, who, season);
  return season;
}

/** Tentativa aberta com questões conhecidas, como o start_exam criaria. `minutesLeft` negativo = vencida. */
const openAttempt = async (db: PGlite, who: User, season: string, questions: string[], minutesLeft = 30): Promise<string> =>
  (
    await db.query<{ id: string }>(
      `insert into public.exam_attempts (user_id, season_id, question_ids, started_at, expires_at)
       values ($1, $2, $3, now() - interval '1 hour', now() + make_interval(mins => $4)) returning id`,
      [who.id, season, questions, minutesLeft],
    )
  ).rows[0]?.id ?? "";

const start = async (db: PGlite, who: User, season: string): Promise<Exam | undefined> =>
  (await as(db, who, (tx) => tx.query<{ exam: Exam }>("select public.start_exam($1) as exam", [season]))).rows[0]?.exam;

const submit = async (db: PGlite, who: User, attempt: string, answers: Record<string, unknown>): Promise<unknown> =>
  (await as(db, who, (tx) => tx.query<{ result: unknown }>("select public.submit_exam($1, $2) as result", [attempt, JSON.stringify(answers)])))
    .rows[0]?.result;

const allRight = (exam: Exam | undefined) => Object.fromEntries((exam?.questions ?? []).map((q) => [q.id, 1]));

describe("início da prova", () => {
  it("só abre com a temporada liberada, 80% dos episódios concluídos e o banco com o dobro do sorteio", async () => {
    const db = await database();
    const ana = await createUser(db);
    const season = await createSeason(db);
    await db.query("update public.seasons set exam_question_count = 2 where id = $1", [season]);
    const [first = "", second = ""] = [await createEpisode(db, season), await createEpisode(db, season)];
    await createEpisode(db, season, { status: "draft" }); // rascunho não conta
    for (let i = 0; i < 3; i++) await question(db, season, "mcq", 1);
    const complete = (episode: string) =>
      db.query("insert into public.episode_progress (user_id, episode_id, watched_pct, completed_at) values ($1, $2, 100, now())", [ana.id, episode]);

    await expect(start(db, ana, season)).rejects.toMatchObject({ message: "season_locked" });
    await unlock(db, ana, season);
    await complete(first);
    await expect(start(db, ana, season)).rejects.toMatchObject({ message: "exam_not_eligible" }); // 1 de 2 episódios
    await complete(second);
    await expect(start(db, ana, season)).rejects.toMatchObject({ message: "exam_unavailable" }); // 3 questões para sortear 2
    await question(db, season, "mcq", 1);

    expect((await start(db, ana, season))?.questions).toHaveLength(2);
  });

  it("entrega as questões sem o gabarito e retoma a mesma tentativa", async () => {
    const db = await database();
    const ana = await createUser(db);
    const season = await examSeason(db, ana);
    const other = await examSeason(db, ana);

    const exam = await start(db, ana, season);

    expect(Object.keys(exam?.questions[0] ?? {}).sort()).toEqual(["id", "media_end_s", "media_start_s", "media_video_id", "options", "prompt", "type"]);
    expect(await start(db, ana, season)).toEqual(exam);
    await expect(start(db, ana, other)).rejects.toMatchObject({ message: "exam_in_progress" });
  });

  it("só sorteia questão com gabarito que serve para ela", async () => {
    const db = await database();
    const ana = await createUser(db);
    const season = await createSeason(db);
    await db.query("update public.seasons set exam_question_count = 1 where id = $1", [season]);
    await unlock(db, ana, season);
    const valid = await question(db, season, "mcq", 1);
    // Gabaritos que o banco aceita, mas que nenhuma resposta acertaria.
    await question(db, season, "cloze", 0); // lacuna com opção certa
    await question(db, season, "mcq", ["a"]); // múltipla escolha com resposta escrita
    await question(db, season, "listening", 3); // opção que não existe: são 3, de 0 a 2

    await expect(start(db, ana, season)).rejects.toMatchObject({ message: "exam_unavailable" }); // 1 válida para sortear 1
    const cloze = await question(db, season, "cloze", ["give up"]);

    expect([valid, cloze]).toContain((await start(db, ana, season))?.questions[0]?.id);
  });
});

describe("correção da prova", () => {
  it("corrige no servidor, aceita a lacuna sem caixa, espaços e acentos, e não revela a resposta certa", async () => {
    const db = await database();
    const ana = await createUser(db);
    const season = await createSeason(db);
    await unlock(db, ana, season);
    const mcq = await question(db, season, "mcq", 2);
    const listening = await question(db, season, "listening", 0);
    const accents = await question(db, season, "cloze", ["Résumé", "CV"]);
    const spaces = await question(db, season, "cloze", ["give up"]);
    const blank = await question(db, season, "cloze", ["give up"]);
    const attempt = await openAttempt(db, ana, season, [mcq, listening, accents, spaces, blank]);

    const result = await submit(db, ana, attempt, { [mcq]: 2, [listening]: 1, [accents]: "  RESUME ", [spaces]: "Give   up" });

    // 3 de 5 = 60, abaixo dos 70 da temporada. A revisão diz o que errou, não qual era a certa.
    expect(result).toEqual({
      attempt_id: attempt,
      score: 60,
      passed: false,
      results: [
        { question_id: mcq, correct: true },
        { question_id: listening, correct: false },
        { question_id: accents, correct: true },
        { question_id: spaces, correct: true },
        { question_id: blank, correct: false },
      ],
    });
  });

  it("a nota não arredonda para cima: 2 de 3 (66,7%) reprova com mínimo de 67", async () => {
    const db = await database();
    const ana = await createUser(db);
    const season = await createSeason(db);
    await db.query("update public.seasons set exam_pass_score = 67 where id = $1", [season]);
    await unlock(db, ana, season);
    const [q1, q2, q3] = [await question(db, season, "mcq", 1), await question(db, season, "mcq", 1), await question(db, season, "mcq", 1)];
    const attempt = await openAttempt(db, ana, season, [q1, q2, q3]);

    expect(await submit(db, ana, attempt, { [q1]: 1, [q2]: 1, [q3]: 0 })).toMatchObject({ score: 66, passed: false });
  });

  it("só o dono envia, e uma vez só", async () => {
    const db = await database();
    const [ana, bia] = [await createUser(db), await createUser(db)];
    const season = await createSeason(db);
    await unlock(db, ana, season);
    const q = await question(db, season, "mcq", 1);
    const attempt = await openAttempt(db, ana, season, [q]);

    await expect(submit(db, bia, attempt, { [q]: 1 })).rejects.toMatchObject({ message: "attempt_not_open" });
    await submit(db, ana, attempt, { [q]: 0 });
    await expect(submit(db, ana, attempt, { [q]: 1 })).rejects.toMatchObject({ message: "attempt_not_open" });
  });

  it("aceita o envio até 2 min depois do prazo; depois, vale o rascunho salvo a tempo", async () => {
    const db = await database();
    const [ana, bia] = [await createUser(db), await createUser(db)];
    const season = await createSeason(db);
    for (const who of [ana, bia]) await unlock(db, who, season);
    const q = await question(db, season, "mcq", 1);
    const onTime = await openAttempt(db, ana, season, [q], -1); // venceu há 1 min: dentro da tolerância
    const late = await openAttempt(db, bia, season, [q], -3);
    await db.query("update public.exam_attempts set answers = $2 where id = $1", [late, JSON.stringify({ [q]: 1 })]);

    expect(await submit(db, ana, onTime, { [q]: 1 })).toMatchObject({ score: 100 });
    expect(await submit(db, bia, late, { [q]: 0 })).toMatchObject({ score: 100 }); // vale o rascunho, não o envio atrasado
  });
});

describe("aprovação", () => {
  it("a próxima temporada é a seguinte do nível; no fim dele, a primeira publicada do nível seguinte", async () => {
    const db = await database();
    const ana = await createUser(db);
    const level = await createLevel(db);
    const first = await createSeason(db, { levelId: level });
    const second = await createSeason(db, { levelId: level });
    await createSeason(db, { levelId: level, status: "draft" }); // rascunho não entra na trilha
    const nextLevel = await createLevel(db);
    await createSeason(db, { levelId: nextLevel, status: "draft" });
    const third = await createSeason(db, { levelId: nextLevel });

    await db.query("select private.unlock_next_season($1, $2)", [ana.id, first]);
    await db.query("select private.unlock_next_season($1, $2)", [ana.id, second]);

    const { rows } = await db.query("select season_id, state, source from public.user_season_state where user_id = $1", [ana.id]);
    expect(rows).toHaveLength(2);
    expect(rows).toEqual(
      expect.arrayContaining([
        { season_id: second, state: "unlocked", source: "exam" },
        { season_id: third, state: "unlocked", source: "exam" },
      ]),
    );
  });

  it("passar conclui a temporada e rende a próxima, o XP e a medalha", async () => {
    const db = await database();
    const ana = await createUser(db);
    const level = await createLevel(db);
    const season = await createSeason(db, { levelId: level });
    const next = await createSeason(db, { levelId: level });
    await unlock(db, ana, season);
    const badge = (
      await db.query<{ id: string }>("insert into public.badges (code, name, season_id) values ($1, 'Medalha', $2) returning id", [
        `medalha-${season.slice(0, 8)}`,
        season,
      ])
    ).rows[0]?.id;
    const q = await question(db, season, "mcq", 1);
    const attempt = await openAttempt(db, ana, season, [q]);

    expect(await submit(db, ana, attempt, { [q]: 1 })).toMatchObject({ score: 100, passed: true });

    const states = await db.query("select season_id, state from public.user_season_state where user_id = $1 order by state", [ana.id]);
    const xp = await db.query("select kind, amount, ref_id from public.xp_events where user_id = $1 order by kind", [ana.id]);
    const badges = await db.query("select badge_id from public.user_badges where user_id = $1", [ana.id]);
    expect(states.rows).toEqual([
      { season_id: next, state: "unlocked" },
      { season_id: season, state: "completed" },
    ]);
    expect(xp.rows).toEqual([
      { kind: "exam", amount: 20, ref_id: attempt },
      { kind: "season", amount: 100, ref_id: season },
    ]);
    expect(badges.rows).toEqual([{ badge_id: badge }]);
  });

  it("reprovar não rende XP, mas a prova conta o dia do streak", async () => {
    const db = await database();
    const ana = await createUser(db);
    const season = await createSeason(db);
    await unlock(db, ana, season);
    const q = await question(db, season, "mcq", 1);
    const attempt = await openAttempt(db, ana, season, [q]);

    expect(await submit(db, ana, attempt, { [q]: 0 })).toMatchObject({ score: 0, passed: false });

    const xp = await db.query("select kind from public.xp_events where user_id = $1", [ana.id]);
    const profile = await db.query("select xp, streak_current from public.profiles where id = $1", [ana.id]);
    expect(xp.rows).toEqual([]);
    expect(profile.rows).toEqual([{ xp: 0, streak_current: 1 }]);
  });
});

describe("espera entre tentativas", () => {
  it("reprovar impõe a espera da temporada antes da próxima tentativa", async () => {
    const db = await database();
    const ana = await createUser(db);
    const season = await examSeason(db, ana);
    const exam = await start(db, ana, season);
    await submit(db, ana, exam?.attempt_id ?? "", {});

    await expect(start(db, ana, season)).rejects.toMatchObject({ message: "exam_cooldown" });
    await db.query("update public.exam_attempts set submitted_at = submitted_at - interval '25 hours' where user_id = $1", [ana.id]);
    expect((await start(db, ana, season))?.attempt_id).not.toBe(exam?.attempt_id);
  });

  it("deixar o tempo acabar não fura a espera", async () => {
    const db = await database();
    const ana = await createUser(db);
    const season = await examSeason(db, ana);
    const exam = await start(db, ana, season);
    const attempt = exam?.attempt_id ?? "";
    await db.query("update public.exam_attempts set started_at = now() - interval '2 hours', expires_at = now() - interval '1 hour' where id = $1", [
      attempt,
    ]);

    await expect(start(db, ana, season)).rejects.toMatchObject({ message: "exam_in_progress" }); // a vencida precisa ser fechada
    expect(await submit(db, ana, attempt, allRight(exam))).toMatchObject({ score: 0, passed: false }); // vale o rascunho, vazio
    await expect(start(db, ana, season)).rejects.toMatchObject({ message: "exam_cooldown" });
  });
});
