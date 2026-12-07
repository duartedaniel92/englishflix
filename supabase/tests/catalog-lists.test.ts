import type { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { createEpisode, createLevel, createSeason } from "./fixtures";
import { as, createUser, database, type User } from "./harness";

// O contrato do card que o app lê: estas colunas, nesta ordem, e nada mais (nem contagem, nem quem estudou).
const CARD_COLUMNS = [
  "id",
  "title",
  "cover",
  "level_id",
  "level_code",
  "level_position",
  "position",
  "featured",
  "published_at",
  "category_slugs",
  "state",
];
const LISTS = ["season_cards", "launch_seasons()", "popular_seasons()", "continue_watching()", "recommended_seasons()", "my_list_seasons()"];

/** Ids que a lista devolve para `who`, na ordem dela, só entre as temporadas do teste (o banco é compartilhado). */
const ids = async (db: PGlite, who: User, list: string, mine: string[]): Promise<string[]> => {
  const { rows } = await as(db, who, (tx) => tx.query<{ id: string }>(`select id from public.${list}`));
  return rows.map((row) => row.id).filter((id) => mine.includes(id));
};

const setState = (db: PGlite, who: User, season: string, state: "unlocked" | "completed") =>
  db.query("insert into public.user_season_state (user_id, season_id, state, source, completed_at) values ($1, $2, $3, 'start', $4)", [
    who.id,
    season,
    state,
    state === "completed" ? new Date() : null,
  ]);

/** Atividade de `who` no episódio `days` dias atrás: o updated_at do progresso é a última atividade. */
const study = (db: PGlite, who: User, episode: string, days = 0) =>
  db.query("insert into public.episode_progress (user_id, episode_id, updated_at) values ($1, $2, now() - make_interval(days => $3))", [
    who.id,
    episode,
    days,
  ]);

/** Temporada na minha lista de `who`, adicionada `days` dias atrás. */
const save = (db: PGlite, who: User, season: string, days = 0) =>
  db.query("insert into public.my_list (user_id, season_id, created_at) values ($1, $2, now() - make_interval(days => $3))", [
    who.id,
    season,
    days,
  ]);

describe("cards das temporadas", () => {
  it("uma linha por temporada publicada, com capa, categorias e o estado de quem consulta", async () => {
    const db = await database();
    const [ana, bia] = [await createUser(db), await createUser(db)];
    const level = await createLevel(db);
    const [covered, thumbs, bare] = [
      await createSeason(db, { levelId: level }),
      await createSeason(db, { levelId: level }),
      await createSeason(db, { levelId: level }),
    ];
    await createSeason(db, { levelId: level, status: "draft" });
    await db.query("update public.seasons set cover_url = 'https://i.ytimg.com/capa.jpg', featured = true where id = $1", [covered]);
    // Sem capa, vale a miniatura do primeiro episódio publicado que tem uma: o rascunho e o sem miniatura ficam de fora.
    const episode = async (url: string | null, status: "draft" | "published" = "published") =>
      db.query("update public.episodes set thumbnail_url = $2 where id = $1", [await createEpisode(db, thumbs, { status }), url]);
    await episode("https://i.ytimg.com/vi/rascunho/hqdefault.jpg", "draft");
    await episode(null);
    await episode("https://i.ytimg.com/vi/primeiro/hqdefault.jpg");
    await episode("https://i.ytimg.com/vi/segundo/hqdefault.jpg");
    const suffix = level.slice(0, 8);
    const categories = await db.query<{ id: string }>("insert into public.categories (name, slug) values ('Zeta', $1), ('Alfa', $2) returning id", [
      `zeta-${suffix}`,
      `alfa-${suffix}`,
    ]);
    for (const { id } of categories.rows) {
      await db.query("insert into public.season_categories (season_id, category_id) values ($1, $2)", [covered, id]);
    }
    await setState(db, ana, covered, "unlocked");
    await setState(db, bia, thumbs, "completed");
    const meta = (await db.query<{ code: string; position: number }>("select code, position from public.levels where id = $1", [level])).rows[0];
    const card = {
      title: "Temporada de teste",
      level_id: level,
      level_code: meta?.code,
      level_position: meta?.position,
      position: expect.any(Number),
      published_at: expect.any(Date),
    };

    const { rows } = await as(db, ana, (tx) => tx.query("select * from public.season_cards where level_id = $1 order by position", [level]));

    // O estado é o de quem consulta: a Ana não vê a temporada concluída pela Bia.
    expect(rows).toEqual([
      { ...card, id: covered, cover: "https://i.ytimg.com/capa.jpg", featured: true, category_slugs: [`alfa-${suffix}`, `zeta-${suffix}`], state: "unlocked" },
      { ...card, id: thumbs, cover: "https://i.ytimg.com/vi/primeiro/hqdefault.jpg", featured: false, category_slugs: [], state: null },
      { ...card, id: bare, cover: null, featured: false, category_slugs: [], state: null },
    ]);
  });

  it("rascunho fica fora dos cards e de toda lista, também para o admin", async () => {
    const db = await database();
    const [admin, ana] = [await createUser(db, { admin: true }), await createUser(db)];
    const level = await createLevel(db);
    const [published, draft] = [await createSeason(db, { levelId: level }), await createSeason(db, { levelId: level, status: "draft" })];
    const episodes = [await createEpisode(db, published), await createEpisode(db, draft)];
    // Sem o filtro de status, o rascunho entraria em cada lista: tem data de publicação, atividade, está
    // liberado e na minha lista. O admin lê rascunhos pelo RLS, e o popular_seasons roda sem RLS.
    await db.query("update public.seasons set published_at = now() where id = $1", [draft]);
    for (const who of [admin, ana]) {
      for (const season of [published, draft]) {
        await setState(db, who, season, "unlocked");
        await save(db, who, season);
      }
      for (const episode of episodes) await study(db, who, episode);
    }

    for (const who of [admin, ana]) {
      for (const list of LISTS) {
        expect(await ids(db, who, list, [published, draft]), list).toEqual([published]);
      }
    }
  });
});

describe("listas da home", () => {
  it("lançamentos: publicadas nos últimos 30 dias, da mais nova para a mais antiga", async () => {
    const db = await database();
    const ana = await createUser(db);
    const level = await createLevel(db);
    const [days29, today, days31] = [
      await createSeason(db, { levelId: level }),
      await createSeason(db, { levelId: level }),
      await createSeason(db, { levelId: level }),
    ];
    const publishedAgo = (season: string, days: number) =>
      db.query("update public.seasons set published_at = now() - make_interval(days => $2) where id = $1", [season, days]);
    await publishedAgo(days29, 29);
    await publishedAgo(days31, 31);

    expect(await ids(db, ana, "launch_seasons()", [days29, today, days31])).toEqual([today, days29]);
  });

  it("mais populares: alunos distintos ativos em 30 dias, sem contagem e com o estado só de quem consulta", async () => {
    const db = await database();
    const [ana, bia, caio, antigo] = [await createUser(db), await createUser(db), await createUser(db), await createUser(db)];
    const level = await createLevel(db);
    const mine = [
      await createSeason(db, { levelId: level }),
      await createSeason(db, { levelId: level }),
      await createSeason(db, { levelId: level }),
      await createSeason(db, { levelId: level }),
    ];
    const [one = "", two = "", stale = "", tie = ""] = mine;
    const [oneA, oneB, twoA, staleA, tieA] = [
      await createEpisode(db, one),
      await createEpisode(db, one),
      await createEpisode(db, two),
      await createEpisode(db, stale),
      await createEpisode(db, tie),
    ];
    // one: a Ana em dois episódios conta uma vez; a atividade de 31 dias atrás não conta.
    await study(db, ana, oneA, 1);
    await study(db, ana, oneB, 2);
    await study(db, antigo, oneA, 31);
    // two: dois alunos, e 29 dias atrás ainda conta. Vem antes de one, que é anterior na trilha.
    await study(db, ana, twoA);
    await study(db, bia, twoA, 29);
    // stale: só atividade antiga, fica de fora. tie: um aluno, empata com one e vem depois dela na trilha.
    await study(db, antigo, staleA, 31);
    await study(db, caio, tieA, 10);
    await setState(db, bia, two, "completed");
    await setState(db, caio, tie, "unlocked");
    const popular = async (who: User) => {
      const { rows, fields } = await as(db, who, (tx) => tx.query<{ id: string; state: string | null }>("select * from public.popular_seasons()"));
      return { columns: fields.map((field) => field.name), cards: rows.filter((row) => mine.includes(row.id)).map(({ id, state }) => ({ id, state })) };
    };

    expect(await popular(caio)).toEqual({
      columns: CARD_COLUMNS,
      cards: [
        { id: two, state: null },
        { id: one, state: null },
        { id: tie, state: "unlocked" },
      ],
    });
    expect((await popular(bia)).cards).toEqual([
      { id: two, state: "completed" },
      { id: one, state: null },
      { id: tie, state: null },
    ]);
  });

  it("continuar assistindo: liberadas com progresso do próprio aluno, da atividade mais recente", async () => {
    const db = await database();
    const [ana, bia] = [await createUser(db), await createUser(db)];
    const level = await createLevel(db);
    const mine = [
      await createSeason(db, { levelId: level }),
      await createSeason(db, { levelId: level }),
      await createSeason(db, { levelId: level }),
      await createSeason(db, { levelId: level }),
      await createSeason(db, { levelId: level }),
      await createSeason(db, { levelId: level }),
    ];
    const [first = "", second = "", done = "", draftOnly = "", untouched = "", other = ""] = mine;
    const firstA = await createEpisode(db, first);
    // Conta a atividade mais recente: second (1 dia) vem antes de first (2 dias), mesmo tendo também a mais antiga (3 dias).
    await study(db, ana, firstA, 2);
    await study(db, ana, await createEpisode(db, second), 3);
    await study(db, ana, await createEpisode(db, second), 1);
    // Concluída sai; progresso só em episódio rascunho não conta; liberada sem progresso não entra.
    await study(db, ana, await createEpisode(db, done));
    await study(db, ana, await createEpisode(db, draftOnly, { status: "draft" }));
    for (const season of [first, second, draftOnly, untouched]) await setState(db, ana, season, "unlocked");
    await setState(db, ana, done, "completed");
    // A atividade recente da Bia em first não entra na lista nem na ordem da Ana.
    await study(db, bia, firstA);
    await study(db, bia, await createEpisode(db, other), 1);
    await setState(db, bia, first, "unlocked");
    await setState(db, bia, other, "unlocked");

    expect(await ids(db, ana, "continue_watching()", mine)).toEqual([second, first]);
    expect(await ids(db, bia, "continue_watching()", mine)).toEqual([first, other]);
  });

  it("minha lista: só as publicadas do próprio aluno, da adicionada por último", async () => {
    const db = await database();
    const [ana, bia] = [await createUser(db), await createUser(db)];
    const level = await createLevel(db);
    const [first, second, hers] = [
      await createSeason(db, { levelId: level }),
      await createSeason(db, { levelId: level }),
      await createSeason(db, { levelId: level }),
    ];
    await save(db, ana, first, 2);
    await save(db, ana, second, 1);
    await save(db, bia, hers);

    expect(await ids(db, ana, "my_list_seasons()", [first, second, hers])).toEqual([second, first]);
    expect(await ids(db, bia, "my_list_seasons()", [first, second, hers])).toEqual([hers]);
  });
});

describe("recomendado para o nível", () => {
  it("vem do nível da temporada liberada mais adiantada na trilha, sem as concluídas, mesmo com nível no perfil", async () => {
    const db = await database();
    const ana = await createUser(db);
    const [lower, higher] = [await createLevel(db), await createLevel(db)];
    // As do nível de cima nascem antes, com posição menor que a do nível de baixo: a ordem é por nível, depois por temporada.
    const [done, current, next] = [
      await createSeason(db, { levelId: higher }),
      await createSeason(db, { levelId: higher }),
      await createSeason(db, { levelId: higher }),
    ];
    const earlier = await createSeason(db, { levelId: lower });
    await db.query("update public.profiles set current_level_id = $1 where id = $2", [lower, ana.id]);
    await setState(db, ana, done, "completed");
    await setState(db, ana, current, "unlocked");
    await setState(db, ana, earlier, "unlocked");

    expect(await ids(db, ana, "recommended_seasons()", [done, current, next, earlier])).toEqual([current, next]);
  });

  it("sem temporada liberada, vem do nível do perfil", async () => {
    const db = await database();
    const ana = await createUser(db);
    const level = await createLevel(db);
    const [done, open] = [await createSeason(db, { levelId: level }), await createSeason(db, { levelId: level })];
    await db.query("update public.profiles set current_level_id = $1 where id = $2", [level, ana.id]);
    await setState(db, ana, done, "completed");

    expect(await ids(db, ana, "recommended_seasons()", [done, open])).toEqual([open]);
  });

  it("sem temporada liberada nem nível no perfil, vem do primeiro nível com temporada publicada", async () => {
    const db = await database();
    const ana = await createUser(db);
    const [onlyDraft, first, later] = [await createLevel(db), await createLevel(db), await createLevel(db)];
    await createSeason(db, { levelId: onlyDraft, status: "draft" });
    const [a, b] = [await createSeason(db, { levelId: first }), await createSeason(db, { levelId: first })];
    await createSeason(db, { levelId: later });

    // O banco é compartilhado e a regra olha a trilha inteira: numa transação desfeita no fim, só os
    // níveis deste teste ficam com temporada publicada.
    const recommended = await db.transaction(async (tx) => {
      await tx.query("update public.seasons set status = 'draft' where status = 'published' and level_id <> all($1)", [[onlyDraft, first, later]]);
      await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(ana.claims)]);
      await tx.exec("set local role authenticated");
      const { rows } = await tx.query<{ id: string }>("select id from public.recommended_seasons()");
      await tx.rollback();
      return rows.map((row) => row.id);
    });

    expect(recommended).toEqual([a, b]);
  });
});

describe("visitante", () => {
  it("não lê os cards nem chama as listas", async () => {
    const db = await database();

    for (const list of LISTS) {
      await expect(as(db, "anon", (tx) => tx.query(`select 1 from public.${list}`)), list).rejects.toMatchObject({ code: "42501" });
    }
  });
});
