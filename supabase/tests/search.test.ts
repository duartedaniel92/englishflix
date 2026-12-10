import type { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { createEpisode, createLevel, createSeason } from "./fixtures";
import { as, createUser, database, type User } from "./harness";

type Status = "draft" | "published";

const season = async (db: PGlite, title: string, options: { description?: string; levelId?: string; status?: Status } = {}) => {
  const id = await createSeason(db, options);
  await db.query("update public.seasons set title = $2, description = $3 where id = $1", [id, title, options.description ?? ""]);
  return id;
};

const episode = async (db: PGlite, seasonId: string, title: string, channel: string, status: Status = "published") => {
  const id = await createEpisode(db, seasonId, { status });
  await db.query("update public.episodes set title = $2, channel_name = $3 where id = $1", [id, title, channel]);
};

const categorize = async (db: PGlite, seasonId: string, name: string) => {
  const { rows } = await db.query<{ id: string }>("insert into public.categories (name, slug) values ($1, $2) returning id", [
    name,
    `busca-${seasonId.slice(0, 8)}`,
  ]);
  await db.query("insert into public.season_categories (season_id, category_id) values ($1, $2)", [seasonId, rows[0]?.id]);
};

/** Ids que a busca devolve para `who`, na ordem dela, só entre as temporadas do teste (o banco é compartilhado). */
const search = async (db: PGlite, who: User, term: string, mine: string[]): Promise<string[]> => {
  const { rows } = await as(db, who, (tx) => tx.query<{ id: string }>("select id from public.search_seasons($1)", [term]));
  return rows.map((row) => row.id).filter((id) => mine.includes(id));
};

describe("busca no catálogo", () => {
  it("acha pelo título com ou sem acento, em maiúsculas ou minúsculas", async () => {
    const db = await database();
    const ana = await createUser(db);
    const mine = [await season(db, "Negócios na prática")];

    for (const term of ["negocios", "negócios", "NEGÓCIOS", "  Negocios  "]) {
      expect(await search(db, ana, term, mine), term).toEqual(mine);
    }
  });

  it("acha pelo radical da palavra, em inglês e em português", async () => {
    const db = await database();
    const ana = await createUser(db);
    const [routine, run, food] = [await season(db, "Daily Routine"), await season(db, "Run Club"), await season(db, "Comida de rua")];
    const mine = [routine, run, food];

    expect(await search(db, ana, "routines", mine)).toEqual([routine]);
    // Letras em comum de menos para o trigram: aqui só o radical de cada idioma acha.
    expect(await search(db, ana, "running", mine)).toEqual([run]);
    expect(await search(db, ana, "comendo", mine)).toEqual([food]);
  });

  it("acha pela descrição, pelo título e pelo canal de um episódio publicado e pela categoria", async () => {
    const db = await database();
    const ana = await createUser(db);
    const [described, taught, sorted] = [
      await season(db, "Primeira", { description: "Conversas no aeroporto." }),
      await season(db, "Segunda"),
      await season(db, "Terceira"),
    ];
    const mine = [described, taught, sorted];
    await episode(db, taught, "Ordering breakfast", "Backpack Stories");
    await categorize(db, sorted, "Tecnologia");

    expect(await search(db, ana, "aeroporto", mine)).toEqual([described]);
    expect(await search(db, ana, "breakfast", mine)).toEqual([taught]);
    expect(await search(db, ana, "backpack stories", mine)).toEqual([taught]);
    expect(await search(db, ana, "tecnologia", mine)).toEqual([sorted]);
  });

  it("acha com um erro de digitação, mas não uma palavra que só começa igual", async () => {
    const db = await database();
    const ana = await createUser(db);
    const [routine, business, work] = [await season(db, "Daily Routine"), await season(db, "Negócios"), await season(db, "Trabalho")];
    const mine = [routine, business, work];

    // Uma letra a menos ou trocada numa palavra de 7 ou 8 letras dá 0,5 de semelhança: é o limite da busca.
    expect(await search(db, ana, "rotine", mine)).toEqual([routine]);
    expect(await search(db, ana, "negosios", mine)).toEqual([business]);
    expect(await search(db, ana, "travel", mine)).toEqual([]);
  });

  it("quem tem o termo no título vem antes de quem só o cita; no empate, a ordem da trilha", async () => {
    const db = await database();
    const ana = await createUser(db);
    const [first, second] = [await createLevel(db), await createLevel(db)];
    const cites = await season(db, "Conversas da manhã", { levelId: first, description: "Coffee, coffee and more coffee." });
    // A do segundo nível nasce antes, com a posição menor: o empate sai pelo nível, depois pela temporada.
    const [later, sooner] = [await season(db, "Coffee Shop", { levelId: second }), await season(db, "Coffee Shop", { levelId: first })];

    expect(await search(db, ana, "coffee", [cites, later, sooner])).toEqual([sooner, later, cites]);
  });

  it("não mostra temporada em rascunho nem acha por episódio em rascunho, também para o admin", async () => {
    const db = await database();
    // A função roda sem RLS, e o admin lê rascunhos até com ele: só os filtros dela protegem.
    const [admin, ana] = [await createUser(db, { admin: true }), await createUser(db)];
    const [draft, published] = [await season(db, "Girafa secreta", { status: "draft" }), await season(db, "Savana")];
    const mine = [draft, published];
    await episode(db, draft, "Elefante", "Canal Elefante");
    await episode(db, published, "Leopardo", "Canal Leopardo");
    await episode(db, published, "Hipopótamo", "Canal Rinoceronte", "draft");

    for (const who of [admin, ana]) {
      expect(await search(db, who, "leopardo", mine)).toEqual([published]);
      for (const term of ["girafa secreta", "elefante", "hipopotamo", "rinoceronte"]) {
        expect(await search(db, who, term, mine), term).toEqual([]);
      }
    }
  });

  it("devolve o card com o estado de quem busca", async () => {
    const db = await database();
    const [ana, bia] = [await createUser(db), await createUser(db)];
    const id = await season(db, "Entrevista de emprego");
    await db.query("insert into public.user_season_state (user_id, season_id, state, source) values ($1, $2, 'unlocked', 'start')", [bia.id, id]);
    const card = async (who: User) => {
      const { rows } = await as(db, who, (tx) => tx.query<{ id: string }>("select * from public.search_seasons('entrevista')"));
      return rows.find((row) => row.id === id);
    };

    expect(await card(ana)).toMatchObject({ title: "Entrevista de emprego", state: null });
    expect(await card(bia)).toMatchObject({ title: "Entrevista de emprego", state: "unlocked" });
  });

  it("termo em branco, ou sem letra nem número, não devolve nada", async () => {
    const db = await database();
    const ana = await createUser(db);
    await season(db, "Qualquer uma");

    for (const term of ["", "   ", "\n\t", "!!!", "%", null]) {
      const { rows } = await as(db, ana, (tx) => tx.query("select id from public.search_seasons($1)", [term]));
      expect(rows, JSON.stringify(term)).toEqual([]);
    }
  });

  it("aspas, sinais e parênteses soltos no termo não dão erro", async () => {
    const db = await database();
    const ana = await createUser(db);
    const mine = [await season(db, "Coffee Shop")];

    for (const term of ['"coffee shop', "coffee & (shop", "coffee:* shop'", "coffee or"]) {
      expect(await search(db, ana, term, mine), term).toEqual(mine);
    }
  });

  it("só os 100 primeiros caracteres do termo contam", async () => {
    const db = await database();
    const ana = await createUser(db);
    const mine = [await season(db, "Daily Routine")];

    expect(await search(db, ana, `${"routine".padEnd(100)} kkkkk wwwww yyyyy zzzzz`, mine)).toEqual(mine);
  });

  it("o visitante não busca", async () => {
    const db = await database();

    await expect(as(db, "anon", (tx) => tx.query("select 1 from public.search_seasons('coffee')"))).rejects.toMatchObject({ code: "42501" });
  });
});
