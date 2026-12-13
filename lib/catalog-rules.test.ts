import { describe, expect, it } from "vitest";
import { catalogErrorMessage, continueEpisode, examStatus, parseSearchParams, previousSeason, searchView, seasonCardSchema } from "./catalog-rules";

// Uma linha da view season_cards como o PostgREST devolve.
const ROW = {
  id: "6f1c2c1e-4a8b-4c8e-9a43-2f1f4f1b2a10",
  title: "Daily Life",
  cover: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
  level_id: "0b6c7d1e-2f3a-4b5c-8d9e-0f1a2b3c4d5e",
  level_code: "B1",
  level_position: 1,
  position: 2,
  featured: false,
  published_at: "2026-12-01T12:00:00.123456+00:00",
  category_slugs: ["daily-life"],
  state: "unlocked",
};

describe("card da temporada", () => {
  it("lê a linha da view com os tipos reais: sem estado é bloqueada, sem categoria é lista vazia", () => {
    expect(seasonCardSchema.parse(ROW)).toEqual(ROW);
    expect(seasonCardSchema.parse({ ...ROW, cover: null, category_slugs: null, state: null })).toMatchObject({
      cover: null,
      category_slugs: [],
      state: "locked",
    });
    expect(seasonCardSchema.parse({ ...ROW, state: "completed" }).state).toBe("completed");
  });

  it("recusa linha sem id ou sem título", () => {
    expect(seasonCardSchema.safeParse({ ...ROW, id: null }).success).toBe(false);
    expect(seasonCardSchema.safeParse({ ...ROW, title: null }).success).toBe(false);
    expect(seasonCardSchema.safeParse({ ...ROW, title: "" }).success).toBe(false);
  });
});

describe("temporada bloqueada", () => {
  // Fora de ordem, e sem a B2/2 (rascunho não está na view).
  const trail = [
    { id: "b2-1", level_position: 2, position: 1 },
    { id: "b1-2", level_position: 1, position: 2 },
    { id: "b2-3", level_position: 2, position: 3 },
    { id: "b1-1", level_position: 1, position: 1 },
  ];

  it("aponta a anterior da trilha, a que o unlock_next_season usa: no mesmo nível, ou a última do nível de antes", () => {
    expect(previousSeason(trail, { level_position: 2, position: 3 })?.id).toBe("b2-1");
    expect(previousSeason(trail, { level_position: 2, position: 1 })?.id).toBe("b1-2");
    expect(previousSeason(trail, { level_position: 1, position: 2 })?.id).toBe("b1-1");
  });

  it("a primeira da trilha não tem anterior: ela se libera começando a trilha", () => {
    expect(previousSeason(trail, { level_position: 1, position: 1 })).toBeNull();
  });
});

describe("card da prova", () => {
  const unlocked = {
    state: "unlocked",
    eligibilityPct: 80,
    cooldownHours: 24,
    lastFailedAt: null,
    now: new Date("2026-12-06T12:00:00.000Z"),
  } as const;

  it("libera pela mesma conta do start_exam: com 80%, 7 de 10 não basta e 8 de 10 sim", () => {
    expect(examStatus({ ...unlocked, episodes: { completed: 7, total: 10 } })).toEqual({
      status: "not_eligible",
      completed: 7,
      total: 10,
      requiredPct: 80,
      missing: 1,
    });
    expect(examStatus({ ...unlocked, episodes: { completed: 8, total: 10 } })).toEqual({ status: "eligible" });
  });

  it("na divisão não exata, o limite é o do banco: com 70%, 4 de 7 não basta e 5 de 7 sim", () => {
    // 4 * 100 = 400 < 70 * 7 = 490; 5 * 100 = 500.
    expect(examStatus({ ...unlocked, eligibilityPct: 70, episodes: { completed: 4, total: 7 } })).toMatchObject({
      status: "not_eligible",
      missing: 1,
    });
    expect(examStatus({ ...unlocked, eligibilityPct: 70, episodes: { completed: 5, total: 7 } })).toEqual({ status: "eligible" });
  });

  it("sem episódio publicado, libera, como o start_exam (0 * 100 < 80 * 0 é falso)", () => {
    expect(examStatus({ ...unlocked, episodes: { completed: 0, total: 0 } })).toEqual({ status: "eligible" });
  });

  it("depois de reprovar, espera até o envio mais as horas da temporada, e nem um milissegundo a mais", () => {
    const until = new Date("2026-12-06T12:00:00.000Z");
    const failed = { ...unlocked, episodes: { completed: 8, total: 10 }, lastFailedAt: "2026-12-05T12:00:00.000Z" };
    expect(examStatus({ ...failed, now: new Date(until.getTime() - 1) })).toEqual({ status: "cooldown", until });
    expect(examStatus({ ...failed, now: until })).toEqual({ status: "eligible" });
    expect(examStatus({ ...failed, cooldownHours: 0, now: new Date("2026-12-05T12:00:00.000Z") })).toEqual({ status: "eligible" });
  });

  it("a espera vem antes da conta dos episódios, na ordem do start_exam", () => {
    const now = new Date("2026-12-05T13:00:00.000Z");
    expect(examStatus({ ...unlocked, episodes: { completed: 0, total: 10 }, lastFailedAt: "2026-12-05T12:00:00.000Z", now })).toMatchObject({
      status: "cooldown",
    });
  });

  it("concluída aparece aprovada; bloqueada não tem prova", () => {
    expect(examStatus({ ...unlocked, state: "completed", episodes: { completed: 0, total: 10 } })).toEqual({ status: "passed" });
    expect(examStatus({ ...unlocked, state: "locked", episodes: { completed: 10, total: 10 } })).toEqual({ status: "locked" });
  });
});

describe("episódio para continuar", () => {
  // Intocado, sem vídeo visto e no ar; cada caso muda só o que importa.
  const ep = (id: string, position: number, extra: { completed?: boolean; is_broken?: boolean; watched?: boolean; updated_at?: string } = {}) => ({
    id,
    position,
    completed: false,
    is_broken: false,
    watched: false,
    updated_at: null as string | null,
    ...extra,
  });
  const MONDAY = "2026-12-07T12:00:00.000000+00:00";
  const FRIDAY = "2026-12-11T12:00:00.000000+00:00";

  it("é o que o aluno tocou por último, mesmo com um anterior intocado", () => {
    expect(continueEpisode([ep("a", 1), ep("b", 2, { updated_at: MONDAY }), ep("c", 3, { updated_at: FRIDAY })])?.id).toBe("c");
  });

  it("sem nada tocado, é o primeiro pela ordem, qualquer que seja a ordem da lista", () => {
    expect(continueEpisode([ep("c", 3), ep("a", 1, { completed: true }), ep("b", 2)])?.id).toBe("b");
  });

  it("o de vídeo já visto (falta o quiz) não segura o Continuar: vai para o próximo a ver", () => {
    expect(continueEpisode([ep("a", 1, { updated_at: MONDAY }), ep("b", 2, { watched: true, updated_at: FRIDAY })])?.id).toBe("a");
    expect(continueEpisode([ep("a", 1, { watched: true, updated_at: FRIDAY }), ep("b", 2)])?.id).toBe("b");
  });

  it("com todos os vídeos vistos, é o primeiro ainda não concluído", () => {
    const episodes = [ep("c", 3, { watched: true, updated_at: FRIDAY }), ep("a", 1, { completed: true, watched: true }), ep("b", 2, { watched: true })];
    expect(continueEpisode(episodes)?.id).toBe("b");
  });

  it("pula o vídeo fora do ar nas três regras: ele não daria para assistir", () => {
    expect(continueEpisode([ep("a", 1, { updated_at: MONDAY }), ep("b", 2, { is_broken: true, updated_at: FRIDAY })])?.id).toBe("a");
    expect(continueEpisode([ep("a", 1, { is_broken: true }), ep("b", 2)])?.id).toBe("b");
    expect(continueEpisode([ep("a", 1, { is_broken: true, watched: true }), ep("b", 2, { watched: true })])?.id).toBe("b");
    expect(continueEpisode([ep("a", 1, { is_broken: true })])).toBeNull();
  });

  it("nada a continuar: tudo concluído ou lista vazia", () => {
    expect(continueEpisode([ep("a", 1, { completed: true }), ep("b", 2, { completed: true, updated_at: FRIDAY })])).toBeNull();
    expect(continueEpisode([])).toBeNull();
  });
});

describe("parâmetros da busca", () => {
  it("tira os espaços e corta o texto em 100 caracteres, sem partir um emoji ao meio", () => {
    expect(parseSearchParams({ q: "  coffee shop  " })).toEqual({ q: "coffee shop" });
    expect(parseSearchParams({ q: "a".repeat(150) }).q).toBe("a".repeat(100));
    expect(parseSearchParams({ q: `a${"😀".repeat(100)}` }).q).toBe(`a${"😀".repeat(99)}`);
    expect(parseSearchParams({ q: "   " }).q).toBeUndefined();
  });

  it("aceita só código de nível e slug de categoria no formato das tabelas", () => {
    expect(parseSearchParams({ nivel: " b1 ", categoria: "Daily-Life" })).toEqual({ level: "B1", category: "daily-life" });
    expect(parseSearchParams({ nivel: "C2+" }).level).toBe("C2+");
    expect(parseSearchParams({ nivel: "B1' or 1=1", categoria: "../admin" })).toEqual({});
    expect(parseSearchParams({ categoria: "a".repeat(61) }).category).toBeUndefined();
  });

  it("nunca lança: parâmetro repetido vale o primeiro; ausente ou vazio fica de fora", () => {
    expect(parseSearchParams({ q: ["first", "second"], nivel: [], categoria: "" })).toEqual({ q: "first" });
    expect(parseSearchParams({})).toEqual({});
  });
});

describe("filtros da busca", () => {
  const season = (id: string, level_code: string, ...category_slugs: string[]) => ({ id, level_code, category_slugs });
  const viagem = season("b1-viagem", "B1", "travel");
  const negocios = season("b1-negocios", "B1", "business", "travel");
  const avancado = season("b2-negocios", "B2", "business");
  const catalog = {
    seasons: [viagem, negocios, avancado],
    categories: [
      { name: "Business", slug: "business" },
      { name: "Travel", slug: "travel" },
    ],
  };
  const view = (filters: Parameters<typeof searchView>[1], found = catalog.seasons) => searchView(catalog, filters, found);

  it("oferece cada nível com temporada uma vez só, na ordem da trilha", () => {
    expect(view({}).levels).toEqual(["B1", "B2"]);
  });

  it("nível e categoria valem juntos, sem mudar a ordem em que as temporadas vieram", () => {
    expect(view({}).results).toEqual([viagem, negocios, avancado]);
    expect(view({ level: "B1" }).results).toEqual([viagem, negocios]);
    expect(view({ category: "business" }).results).toEqual([negocios, avancado]);
    expect(view({ level: "B1", category: "business" }).results).toEqual([negocios]);
    // Resultado do texto, na ordem de relevância.
    expect(view({ category: "business" }, [avancado, viagem, negocios]).results).toEqual([avancado, negocios]);
  });

  it("ignora filtro que o catálogo não tem: o resultado bate com o que os campos mostram", () => {
    expect(view({ level: "C2", category: "music" })).toMatchObject({ level: undefined, category: undefined, results: catalog.seasons });
    expect(view({ level: "B2", category: "travel" })).toMatchObject({ level: "B2", category: "travel", results: [] });
  });

  it("para nas 30 primeiras", () => {
    const many = Array.from({ length: 31 }, (_, index) => season(`b1-${index}`, "B1"));
    expect(view({}, many).results).toEqual(many.slice(0, 30));
  });
});

describe("erros das ações do catálogo", () => {
  it("traduz os códigos do start_track e o RLS da minha lista, e cai numa mensagem genérica no resto", () => {
    expect(catalogErrorMessage({ code: "P0001", message: "track_unavailable" })).toBe(
      "Ainda não há temporada publicada para começar. Volte em breve.",
    );
    expect(catalogErrorMessage({ code: "P0001", message: "not_authenticated" })).toBe("Sua sessão expirou. Entre de novo.");
    expect(catalogErrorMessage({ code: "42501", message: 'new row violates row-level security policy for table "my_list"' })).toBe(
      "Essa temporada não está disponível.",
    );
    expect(catalogErrorMessage({ code: "08006", message: "connection failure" })).toBe("Algo deu errado. Tente de novo em instantes.");
  });
});
