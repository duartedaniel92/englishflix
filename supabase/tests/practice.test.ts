import { randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { createEpisode, createSeason } from "./fixtures";
import { as, createUser, database, type User } from "./harness";

interface Card {
  vocabulary_id: string;
  term: string;
  definition_pt: string;
  example: string;
  episode_title: string;
  is_new: boolean;
}

interface Review {
  vocabulary_id: string;
  due_at: string;
  interval_days: number;
  repetitions: number;
  ease: number;
  xp: number;
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Temporada liberada para `who`, com um episódio por lista de termos (sem progresso). `card` dá o id de um termo. */
async function deck(db: PGlite, who: User, episodes: string[][]) {
  const season = await createSeason(db);
  await db.query("insert into public.user_season_state (user_id, season_id, state, source) values ($1, $2, 'unlocked', 'start')", [
    who.id,
    season,
  ]);
  const ids: string[] = [];
  const vocab = new Map<string, string>();
  for (const terms of episodes) {
    const episode = await createEpisode(db, season);
    ids.push(episode);
    for (const term of terms) {
      const { rows } = await db.query<{ id: string }>(
        "insert into public.vocabulary (episode_id, term, definition_pt) values ($1, $2, 'definição') returning id",
        [episode, term],
      );
      vocab.set(term, rows[0]?.id ?? "");
    }
  }
  const card = (term: string): string => {
    const id = vocab.get(term);
    if (!id) throw new Error(`termo fora do baralho: ${term}`);
    return id;
  };
  return { season, episodes: ids, card };
}

/** O aluno começou o episódio: a linha de progresso que o player ou uma tarefa criariam. */
const start = (db: PGlite, who: User, episode: string | undefined) =>
  db.query("insert into public.episode_progress (user_id, episode_id) values ($1, $2)", [who.id, episode]);

const due = async (db: PGlite, who: User, limit?: number): Promise<Card[]> => {
  const { rows } = await as(db, who, (tx) =>
    limit === undefined
      ? tx.query<{ cards: Card[] }>("select public.due_flashcards() as cards")
      : tx.query<{ cards: Card[] }>("select public.due_flashcards($1) as cards", [limit]),
  );
  return rows[0]?.cards ?? [];
};

const terms = (cards: Card[]) => cards.map((card) => card.term);

async function review(db: PGlite, who: User, vocabulary: string, grade: number): Promise<Review> {
  const { rows } = await as(db, who, (tx) =>
    tx.query<{ result: Review }>("select public.review_flashcard($1, $2) as result", [vocabulary, grade]),
  );
  const result = rows[0]?.result;
  if (!result) throw new Error("revisão sem resposta");
  return result;
}

/** Muda a próxima revisão da carta para daqui a `seconds` (negativo: já venceu). */
const dueIn = (db: PGlite, who: User, vocabulary: string, seconds: number) =>
  db.query("update public.flashcard_reviews set due_at = now() + make_interval(secs => $3) where user_id = $1 and vocabulary_id = $2", [
    who.id,
    vocabulary,
    seconds,
  ]);

/** Carta já revisada antes, com a próxima revisão daqui a `seconds`. */
const scheduled = (db: PGlite, who: User, vocabulary: string, seconds: number) =>
  db.query(
    "insert into public.flashcard_reviews (user_id, vocabulary_id, interval_days, repetitions, due_at) values ($1, $2, 1, 1, now() + make_interval(secs => $3))",
    [who.id, vocabulary, seconds],
  );

const profile = async (db: PGlite, who: User) =>
  (await db.query<{ xp: number; streak_current: number }>("select xp, streak_current from public.profiles where id = $1", [who.id])).rows[0];

describe("cartas para revisar", () => {
  it("traz o vocabulário dos episódios que o aluno começou, as novas na ordem da trilha", async () => {
    const db = await database();
    const ana = await createUser(db);
    const { episodes, card } = await deck(db, ana, [["boat", "apple"], ["able"]]);

    expect(await due(db, ana)).toEqual([]);
    await start(db, ana, episodes[0]);
    expect(await due(db, ana)).toEqual([
      { vocabulary_id: card("apple"), term: "apple", definition_pt: "definição", example: "", episode_title: "Episódio de teste", is_new: true },
      { vocabulary_id: card("boat"), term: "boat", definition_pt: "definição", example: "", episode_title: "Episódio de teste", is_new: true },
    ]);

    // O segundo episódio vem depois na trilha: os termos dele ficam depois, mesmo os que viriam antes no alfabeto.
    await start(db, ana, episodes[1]);
    expect(terms(await due(db, ana))).toEqual(["apple", "boat", "able"]);
  });

  it("deixa de fora episódio que voltou a rascunho e o progresso de outro aluno", async () => {
    const db = await database();
    const [ana, bia] = [await createUser(db), await createUser(db)];
    const { season, episodes } = await deck(db, ana, [["lemon"], ["melon"]]);
    await db.query("insert into public.user_season_state (user_id, season_id, state, source) values ($1, $2, 'unlocked', 'start')", [
      bia.id,
      season,
    ]);
    await start(db, ana, episodes[0]);
    await start(db, bia, episodes[1]);

    expect(terms(await due(db, ana))).toEqual(["lemon"]);
    expect(terms(await due(db, bia))).toEqual(["melon"]);

    await db.query("update public.episodes set status = 'draft' where id = $1", [episodes[0]]);
    expect(await due(db, ana)).toEqual([]);
  });

  it("vencidas primeiro, da mais atrasada para a menos, depois as novas; a que não venceu fica de fora", async () => {
    const db = await database();
    const ana = await createUser(db);
    const { episodes, card } = await deck(db, ana, [["apple", "kiwi", "mango", "zebra"]]);
    await start(db, ana, episodes[0]);
    await scheduled(db, ana, card("zebra"), -2 * 86_400);
    await scheduled(db, ana, card("apple"), -3600);
    await scheduled(db, ana, card("kiwi"), 86_400);

    const cards = await due(db, ana);
    expect(terms(cards)).toEqual(["zebra", "apple", "mango"]);
    expect(cards.map((c) => c.is_new)).toEqual([false, false, true]);
  });

  it("vem no máximo o que foi pedido, até 50", async () => {
    const db = await database();
    const ana = await createUser(db);
    const { episodes } = await deck(db, ana, [[]]);
    await db.query(
      "insert into public.vocabulary (episode_id, term, definition_pt) select $1, 'term ' || lpad(i::text, 2, '0'), 'definição' from generate_series(1, 55) i",
      [episodes[0]],
    );
    await start(db, ana, episodes[0]);

    expect(await due(db, ana, 2)).toHaveLength(2);
    expect(await due(db, ana)).toHaveLength(20);
    expect(await due(db, ana, 100)).toHaveLength(50);
  });
});

describe("revisão de uma carta", () => {
  it("a primeira revisão com Bom volta amanhã, dá 1 XP e conta o dia do streak", async () => {
    const db = await database();
    const ana = await createUser(db);
    const { episodes, card } = await deck(db, ana, [["hang out"]]);
    await start(db, ana, episodes[0]);
    const before = Date.now();

    const result = await review(db, ana, card("hang out"), 2);

    expect(result).toMatchObject({ vocabulary_id: card("hang out"), interval_days: 1, repetitions: 1, ease: 2.5, xp: 1 });
    expect(Date.parse(result.due_at) - before).toBeGreaterThan(DAY - MINUTE);
    expect(Date.parse(result.due_at) - before).toBeLessThan(DAY + MINUTE);
    expect(await profile(db, ana)).toEqual({ xp: 1, streak_current: 1 });
  });

  it("com Bom a carta vai a 1, 6 e 15 dias", async () => {
    const db = await database();
    const ana = await createUser(db);
    const { episodes, card } = await deck(db, ana, [["catch up"]]);
    await start(db, ana, episodes[0]);

    const results: Review[] = [];
    for (let i = 0; i < 3; i++) {
      if (i > 0) await dueIn(db, ana, card("catch up"), -60);
      results.push(await review(db, ana, card("catch up"), 2));
    }

    expect(results.map((r) => [r.interval_days, r.repetitions, r.ease])).toEqual([
      [1, 1, 2.5],
      [6, 2, 2.5],
      [15, 3, 2.5],
    ]);
  });

  it("Fácil sobe a facilidade, Difícil baixa, e ela nunca fica abaixo de 1,3", async () => {
    const db = await database();
    const ana = await createUser(db);
    const { episodes, card } = await deck(db, ana, [["easy", "hard", "wrong"]]);
    await start(db, ana, episodes[0]);

    expect(await review(db, ana, card("easy"), 3)).toMatchObject({ ease: 2.6, interval_days: 1 });
    expect(await review(db, ana, card("hard"), 1)).toMatchObject({ ease: 2.36, interval_days: 1 });
    const eases: number[] = [];
    for (let i = 0; i < 4; i++) {
      if (i > 0) await dueIn(db, ana, card("wrong"), -60);
      eases.push((await review(db, ana, card("wrong"), 0)).ease);
    }
    expect(eases).toEqual([1.96, 1.42, 1.3, 1.3]);
  });

  it("Errei recomeça a carta, que volta em 10 minutos", async () => {
    const db = await database();
    const ana = await createUser(db);
    const { episodes, card } = await deck(db, ana, [["give up"]]);
    await start(db, ana, episodes[0]);
    await db.query(
      "insert into public.flashcard_reviews (user_id, vocabulary_id, interval_days, repetitions, due_at) values ($1, $2, 6, 2, now() - interval '1 minute')",
      [ana.id, card("give up")],
    );
    const before = Date.now();

    const wrong = await review(db, ana, card("give up"), 0);
    expect(wrong).toMatchObject({ repetitions: 0, interval_days: 0 });
    expect(Date.parse(wrong.due_at) - before).toBeGreaterThan(9 * MINUTE);
    expect(Date.parse(wrong.due_at) - before).toBeLessThan(11 * MINUTE);

    await dueIn(db, ana, card("give up"), -60);
    expect(await review(db, ana, card("give up"), 2)).toMatchObject({ repetitions: 1, interval_days: 1 });
  });

  it("carta que ainda não venceu não muda nem rende XP", async () => {
    const db = await database();
    const ana = await createUser(db);
    const { episodes, card } = await deck(db, ana, [["look up"]]);
    await start(db, ana, episodes[0]);

    const first = await review(db, ana, card("look up"), 2);
    // Clique repetido ou aba velha: a segunda nota chega antes de a carta vencer.
    const second = await review(db, ana, card("look up"), 3);

    expect(second).toEqual({ ...first, xp: 0 });
    expect(await profile(db, ana)).toMatchObject({ xp: 1 });
  });

  it("o XP fica marcado pela carta e pelo dia de São Paulo, uma vez por dia", async () => {
    const db = await database();
    const ana = await createUser(db);
    const { episodes, card } = await deck(db, ana, [["one", "two"]]);
    await start(db, ana, episodes[0]);

    // Na mesma transação da revisão, para o "hoje" ser o mesmo nas duas contas.
    const { rows } = await as(db, ana, async (tx) => {
      await tx.query("select public.review_flashcard($1, 2)", [card("one")]);
      return tx.query<{ ref: string; expected: string }>(
        `select x.ref_id::text as ref,
                md5($1 || ':' || to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'))::uuid::text as expected
           from public.xp_events x
          where x.user_id = $2 and x.kind = 'review'`,
        [card("one"), ana.id],
      );
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.ref).toBe(rows[0]?.expected);

    await dueIn(db, ana, card("one"), -60);
    expect(await review(db, ana, card("one"), 2)).toMatchObject({ xp: 0 });
    expect(await review(db, ana, card("two"), 2)).toMatchObject({ xp: 1 });
    expect(await profile(db, ana)).toMatchObject({ xp: 2 });
  });

  it("recusa nota fora de 0 a 3", async () => {
    const db = await database();
    const ana = await createUser(db);
    const { episodes, card } = await deck(db, ana, [["break down"]]);
    await start(db, ana, episodes[0]);

    await expect(review(db, ana, card("break down"), 4)).rejects.toMatchObject({ message: "invalid_grade" });
    await expect(review(db, ana, card("break down"), -1)).rejects.toMatchObject({ message: "invalid_grade" });
  });

  it("recusa carta de episódio que o aluno não começou, de temporada bloqueada ou que não existe", async () => {
    const db = await database();
    const ana = await createUser(db);
    const { season, episodes, card } = await deck(db, ana, [["started"], ["untouched"]]);
    await start(db, ana, episodes[0]);

    await expect(review(db, ana, card("untouched"), 2)).rejects.toMatchObject({ message: "flashcard_unavailable" });
    await expect(review(db, ana, randomUUID(), 2)).rejects.toMatchObject({ message: "flashcard_unavailable" });
    await db.query("update public.user_season_state set state = 'locked' where user_id = $1 and season_id = $2", [ana.id, season]);
    await expect(review(db, ana, card("started"), 2)).rejects.toMatchObject({ message: "flashcard_unavailable" });
  });

  it("o aluno não grava a revisão direto", async () => {
    const db = await database();
    const ana = await createUser(db);
    const { episodes, card } = await deck(db, ana, [["set up"]]);
    await start(db, ana, episodes[0]);

    await expect(
      as(db, ana, (tx) => tx.query("insert into public.flashcard_reviews (user_id, vocabulary_id) values ($1, $2)", [ana.id, card("set up")])),
    ).rejects.toMatchObject({ code: "42501" });
    await review(db, ana, card("set up"), 2);
    await expect(
      as(db, ana, (tx) => tx.query("update public.flashcard_reviews set due_at = now() - interval '1 day' where vocabulary_id = $1", [card("set up")])),
    ).rejects.toMatchObject({ code: "42501" });
  });
});

describe("tarefas livres pelo app", () => {
  it("o aluno garante a linha do progresso e marca o shadowing em duas etapas", async () => {
    const db = await database();
    const ana = await createUser(db);
    const { episodes } = await deck(db, ana, [[]]);
    const episode = episodes[0];
    // O jeito do app: sem update no episode_id, o upsert com merge não serve; garante a linha e depois atualiza.
    const ensure = () =>
      as(db, ana, (tx) => tx.query("insert into public.episode_progress (episode_id) values ($1) on conflict (user_id, episode_id) do nothing", [episode]));

    await ensure();
    await ensure();
    await as(db, ana, (tx) => tx.query("update public.episode_progress set shadowing_done = true where episode_id = $1", [episode]));

    const { rows } = await db.query("select user_id, shadowing_done, watched_pct from public.episode_progress where episode_id = $1", [episode]);
    expect(rows).toEqual([{ user_id: ana.id, shadowing_done: true, watched_pct: "0.00" }]);
  });
});
