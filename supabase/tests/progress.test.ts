import type { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { createEpisode, createSeason } from "./fixtures";
import { as, createUser, database, type User } from "./harness";

interface Progress {
  position_s: number;
  watched_pct: string;
  completed_at: Date | null;
}

/** Episódio de 600 s numa temporada liberada para `who`, com uma questão de quiz por gabarito em `quiz`. */
async function studyEpisode(db: PGlite, who: User, quiz: number[] = []): Promise<{ episode: string; questions: string[] }> {
  const season = await createSeason(db);
  const episode = await createEpisode(db, season, { durationS: 600 });
  await db.query("insert into public.user_season_state (user_id, season_id, state, source) values ($1, $2, 'unlocked', 'start')", [
    who.id,
    season,
  ]);
  const questions: string[] = [];
  for (const [index, correct] of quiz.entries()) {
    const { rows } = await db.query<{ id: string }>(
      `insert into public.quiz_questions (episode_id, position, prompt, options) values ($1, $2, 'Pick one', '["a", "b", "c"]') returning id`,
      [episode, index + 1],
    );
    const id = rows[0]?.id ?? "";
    await db.query("insert into public.quiz_answer_keys (question_id, correct_option) values ($1, $2)", [id, correct]);
    questions.push(id);
  }
  return { episode, questions };
}

const record = async (db: PGlite, who: User, episode: string, positionS: number, watchedPct: number): Promise<Progress | undefined> =>
  (
    await as(db, who, (tx) =>
      tx.query<Progress>("select position_s, watched_pct, completed_at from public.record_progress($1, $2, $3)", [episode, positionS, watchedPct]),
    )
  ).rows[0];

const submitQuiz = async (db: PGlite, who: User, episode: string, answers: Record<string, number>): Promise<unknown> =>
  (await as(db, who, (tx) => tx.query<{ result: unknown }>("select public.submit_quiz($1, $2) as result", [episode, JSON.stringify(answers)])))
    .rows[0]?.result;

/** Simula o tempo passando: o primeiro registro do episódio fica `seconds` mais antigo. */
const elapse = (db: PGlite, who: User, episode: string, seconds: number) =>
  db.query("update public.episode_progress set created_at = created_at - make_interval(secs => $3) where user_id = $1 and episode_id = $2", [
    who.id,
    episode,
    seconds,
  ]);

describe("começar do zero", () => {
  it("libera a primeira temporada publicada do primeiro nível, uma vez só", async () => {
    const db = await database();
    const ana = await createUser(db);
    // Só este teste cria temporadas no B1, o primeiro nível; os outros usam níveis próprios.
    const b1 = (await db.query<{ id: string }>("select id from public.levels where code = 'B1'")).rows[0]?.id;
    await createSeason(db, { levelId: b1, status: "draft" });
    const first = await createSeason(db, { levelId: b1 });
    await createSeason(db, { levelId: b1 });
    const start = () => as(db, ana, (tx) => tx.query<{ season: string }>("select public.start_track() as season"));

    expect((await start()).rows).toEqual([{ season: first }]);
    await start();

    const { rows } = await db.query("select season_id, state, source from public.user_season_state where user_id = $1", [ana.id]);
    expect(rows).toEqual([{ season_id: first, state: "unlocked", source: "start" }]);
  });
});

describe("progresso do vídeo", () => {
  it("só conta em temporada liberada para o aluno", async () => {
    const db = await database();
    const ana = await createUser(db);
    const episode = await createEpisode(db, await createSeason(db));

    await expect(record(db, ana, episode, 10, 1)).rejects.toMatchObject({ message: "episode_unavailable" });
    await expect(submitQuiz(db, ana, episode, {})).rejects.toMatchObject({ message: "episode_unavailable" });
  });

  it("nunca diminui nem passa do tempo real: 2x a velocidade, mais 30 s de folga", async () => {
    const db = await database();
    const ana = await createUser(db);
    const { episode } = await studyEpisode(db, ana);

    expect(await record(db, ana, episode, 30, 100)).toMatchObject({ watched_pct: "5.00" }); // só a folga: 30 s de 600
    await elapse(db, ana, episode, 150); // até 2 × 150 + 30 = 330 s, ou 55%
    const capped = Number((await record(db, ana, episode, 330, 100))?.watched_pct);
    const back = await record(db, ana, episode, 12, 10);

    expect(capped).toBeGreaterThanOrEqual(55);
    expect(capped).toBeLessThan(60); // margem para a lentidão do teste
    expect(back).toMatchObject({ position_s: 12, watched_pct: capped.toFixed(2) });
  });
});

describe("conclusão do episódio", () => {
  it("exige o quiz feito, guarda a melhor nota e rende XP e streak uma vez só", async () => {
    const db = await database();
    const ana = await createUser(db);
    const {
      episode,
      questions: [q1 = "", q2 = ""],
    } = await studyEpisode(db, ana, [1, 2]);
    await record(db, ana, episode, 0, 0);
    await elapse(db, ana, episode, 3600);

    expect(await record(db, ana, episode, 570, 95)).toMatchObject({ watched_pct: "95.00", completed_at: null });
    // É prática: a correção mostra a opção certa de cada questão.
    expect(await submitQuiz(db, ana, episode, { [q1]: 1, [q2]: 0 })).toEqual({
      score: 50,
      results: [
        { question_id: q1, correct: true, correct_option: 1 },
        { question_id: q2, correct: false, correct_option: 2 },
      ],
    });
    await submitQuiz(db, ana, episode, { [q1]: 1, [q2]: 2 });
    await submitQuiz(db, ana, episode, {});
    await record(db, ana, episode, 600, 100);

    const progress = await db.query("select quiz_score, completed_at is not null as done from public.episode_progress where user_id = $1", [ana.id]);
    const xp = await db.query("select kind, amount from public.xp_events where user_id = $1 order by kind", [ana.id]);
    const profile = await db.query("select xp, streak_current from public.profiles where id = $1", [ana.id]);
    expect(progress.rows).toEqual([{ quiz_score: 100, done: true }]);
    expect(xp.rows).toEqual([
      { kind: "episode", amount: 10 },
      { kind: "quiz", amount: 5 },
    ]);
    expect(profile.rows).toEqual([{ xp: 15, streak_current: 1 }]);
  });

  it("episódio sem quiz conclui só com o vídeo, a partir do mínimo da temporada", async () => {
    const db = await database();
    const ana = await createUser(db);
    const { episode } = await studyEpisode(db, ana);
    await record(db, ana, episode, 0, 0);
    await elapse(db, ana, episode, 3600);

    expect((await record(db, ana, episode, 534, 89))?.completed_at).toBeNull(); // o mínimo padrão é 90%
    expect((await record(db, ana, episode, 552, 92))?.completed_at).toBeInstanceOf(Date);
  });
});
