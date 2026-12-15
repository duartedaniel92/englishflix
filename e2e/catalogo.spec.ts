import { expect, test, type Locator, type Page } from "@playwright/test";
import { createAccount, scrollsSideways, serviceApi, signIn, studentApi } from "./helpers";

const DAY_MS = 86_400_000;
const THUMBNAIL = "https://i.ytimg.com/vi/e2eCatalogo/mqdefault.jpg";
const published = (daysAgo = 0) => ({ status: "published" as const, published_at: new Date(Date.now() - daysAgo * DAY_MS).toISOString() });

type Catalog = Awaited<ReturnType<typeof seedCatalog>>;

/**
 * Catálogo do teste, num nível só dele: o teste do painel publica temporada no mesmo banco, ao mesmo tempo.
 * O sufixo nos nomes deixa repetir o teste sem limpar o banco.
 */
async function seedCatalog() {
  const db = serviceApi();
  const run = Date.now().toString(36).toUpperCase().slice(-5);
  // O painel sugere a última ordem + 1 e aceita até 1000: aqui ela fica longe das primeiras e abaixo do limite.
  const level = { code: `Z${run}`, position: 100 + (Date.now() % 800) };
  const category = { name: `Cotidiano ${run}`, slug: `cotidiano-${run.toLowerCase()}` };

  const { data: levelRow } = await db.from("levels").insert(level).select("id").single().throwOnError();
  const { data: categoryRow } = await db.from("categories").insert(category).select("id").single().throwOnError();

  const season = async (title: string, position: number, fields: object) => {
    const row = { title: `${title} ${run}`, position, level_id: levelRow.id, ...fields };
    const { data } = await db.from("seasons").insert(row).select("id, title").single().throwOnError();
    return data;
  };
  const cafe = await season("Coffee Shop Talk", 1, { ...published(), featured: true, cover_url: THUMBNAIL });
  const entrevista = await season("Job Interview", 2, published());
  const aeroporto = await season("Airport Check-in", 3, published(40));
  const rascunho = await season("Secret Draft", 4, { featured: true });
  await db
    .from("season_categories")
    .insert([cafe, rascunho].map(({ id }) => ({ season_id: id, category_id: categoryRow.id })))
    .throwOnError();

  const episode = async (season_id: string, position: number, title: string, duration_s: number, status: "published" | "draft" = "published") => {
    const video = { youtube_video_id: "e2eCatalogo", channel_name: "Canal de Teste", channel_url: "https://www.youtube.com/@teste" };
    const row = { season_id, position, title, duration_s, status, thumbnail_url: THUMBNAIL, ...video };
    return (await db.from("episodes").insert(row).select("id").single().throwOnError()).data.id;
  };
  // 30 s é o que o record_progress aceita como assistido logo no primeiro registro: este episódio conclui na hora.
  const pedido = await episode(cafe.id, 1, "Ordering coffee", 30);
  const conversa = await episode(cafe.id, 2, "Small talk", 300);
  await episode(cafe.id, 3, "Still a draft", 60, "draft");
  await episode(entrevista.id, 1, "Tell me about yourself", 120);
  await episode(aeroporto.id, 1, "At the counter", 120);

  return { level, category, cafe, entrevista, aeroporto, rascunho, pedido, conversa };
}

let catalog: Catalog;
test.beforeAll(async () => {
  catalog = await seedCatalog();
});

/** Fileira da home (ou seção da página) pelo título. */
const row = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const card = (within: Page | Locator, season: { title: string }) => within.getByRole("link", { name: season.title });

test("visitante não vê o catálogo: vai para o login", async ({ page }) => {
  for (const path of ["/busca", `/temporadas/${catalog.cafe.id}`]) {
    await page.goto(path);
    await expect(page).toHaveURL("/entrar");
  }
});

test("aluno novo começa a trilha pela home", async ({ page }) => {
  await signIn(page, await createAccount("Caio"));
  await expect(page.getByRole("heading", { name: "Comece sua trilha" })).toBeVisible();
  await expect(row(page, "Minha lista")).toContainText("Toque em Minha lista na página de uma temporada");
  await expect(row(page, "Continuar assistindo")).toHaveCount(0);

  // A primeira da trilha pode ser a do teste do painel, se ele já a publicou: vale qualquer uma.
  await page.getByRole("button", { name: /^Começar pelo / }).click();
  await expect(page).toHaveURL(/\/temporadas\/[0-9a-f-]{36}$/);
  await expect(page.getByText(/^Episódios concluídos: 0 de \d+\.$/)).toBeVisible();

  await page.getByRole("link", { name: "Início" }).click();
  await expect(row(page, "Recomendado para o seu nível")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Comece sua trilha" })).toHaveCount(0);
});

// Aceite da Fase 4: todas as listas do material original funcionando, no celular (360 px).
test("aluno acha, guarda e acompanha as temporadas", async ({ page, browser }) => {
  const { level, category, cafe, entrevista, aeroporto, rascunho, pedido, conversa } = catalog;
  const dora = await createAccount("Dora");
  await serviceApi().from("user_season_state").insert({ user_id: dora.id, season_id: cafe.id, state: "unlocked", source: "start" }).throwOnError();
  const asDora = await studentApi(dora);
  await asDora.rpc("record_progress", { p_episode_id: pedido, p_position_s: 30, p_watched_pct: 100 }).throwOnError();
  await asDora.rpc("record_progress", { p_episode_id: conversa, p_position_s: 75, p_watched_pct: 10 }).throwOnError();
  await signIn(page, dora);
  // A CSP é conferida antes do pedido da imagem: a resposta simulada não esconde um bloqueio, e o teste não sai para a internet.
  await page.route("https://i.ytimg.com/**", (route) => route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg"/>' }));
  const blockedByCsp: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("Content Security Policy")) blockedByCsp.push(message.text());
  });
  await page.reload();

  await test.step("a home traz as fileiras na ordem, sem rascunho", async () => {
    await expect(card(row(page, "Continuar assistindo"), cafe)).toBeVisible();
    await expect(row(page, "Recomendado para o seu nível").getByRole("link")).toHaveText([
      new RegExp(cafe.title),
      new RegExp(`${entrevista.title}.*Bloqueada`),
      new RegExp(`${aeroporto.title}.*Bloqueada`),
    ]);
    await expect(card(row(page, "Em destaque"), cafe)).toBeVisible();
    await expect(card(row(page, "Lançamentos"), entrevista)).toBeVisible();
    // Publicada há 40 dias: já não é lançamento.
    await expect(card(row(page, "Lançamentos"), aeroporto)).toHaveCount(0);
    await expect(card(row(page, "Mais populares"), cafe)).toBeVisible();
    await expect(row(page, category.name).getByRole("link")).toHaveText([new RegExp(cafe.title)]);

    const titles = await page.getByRole("heading", { level: 2 }).allTextContents();
    expect(titles.slice(0, 6)).toEqual([
      "Continuar assistindo",
      "Recomendado para o seu nível",
      "Em destaque",
      "Lançamentos",
      "Mais populares",
      "Minha lista",
    ]);
    await expect(card(page, rascunho)).toHaveCount(0);
    expect(await scrollsSideways(page)).toBe(false);
  });

  await test.step("o Continuar assistindo leva direto ao episódio onde a aluna parou", async () => {
    const continuar = card(row(page, "Continuar assistindo"), cafe);
    await expect(continuar).toContainText("Ep. 2 · Parou em 1:15");
    await continuar.click();
    await expect(page).toHaveURL(`/episodios/${conversa}`);
    await expect(page.getByRole("heading", { level: 1, name: "Small talk" })).toBeVisible();
    await page.goBack();
  });

  await test.step("a temporada mostra o progresso, o episódio para continuar e o que falta para a prova", async () => {
    await card(row(page, "Em destaque"), cafe).click();
    await expect(page.getByRole("heading", { level: 1, name: cafe.title })).toBeVisible();
    await expect(page).toHaveTitle(`${cafe.title} — EnglishFlix`);
    await expect(page.getByText("Episódios concluídos: 1 de 2.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Continuar: Small talk" })).toHaveAttribute("href", `/episodios/${conversa}`);
    await expect(row(page, "Prova")).toContainText("Abre com 80% dos episódios concluídos: falta 1.");
    const episodes = row(page, "Episódios").getByRole("listitem");
    await expect(episodes).toHaveCount(2);
    await expect(episodes.nth(0)).toContainText("Concluído");
    await expect(episodes.nth(1)).toContainText("Parou em 1:15");
    await expect(episodes.nth(0).getByRole("link", { name: "1. Ordering coffee" })).toHaveAttribute("href", `/episodios/${pedido}`);
    expect(await scrollsSideways(page)).toBe(false);
  });

  const myList = page.getByRole("button", { name: "Minha lista" });
  await test.step("a Minha lista muda na hora e continua depois de recarregar", async () => {
    await expect(myList).toHaveAttribute("aria-pressed", "false");
    // O botão muda antes da resposta: recarregar sem esperar por ela cortaria o envio.
    await Promise.all([page.waitForResponse((response) => response.request().method() === "POST"), myList.click()]);
    await expect(myList).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(myList).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("link", { name: "Início" }).click();
    await expect(card(row(page, "Minha lista"), cafe)).toBeVisible();
  });

  await test.step("a busca acha com erro de digitação e filtra por nível e categoria", async () => {
    await page.getByRole("link", { name: "Buscar" }).click();
    await page.getByLabel("Título, canal ou tema").fill("intervew");
    await page.getByRole("button", { name: "Buscar" }).click();
    await expect(page.getByRole("heading", { name: "Resultados para “intervew”" })).toBeVisible();
    await expect(card(page, entrevista)).toBeVisible();
    await expect(card(page, cafe)).toHaveCount(0);

    await page.getByLabel("Título, canal ou tema").fill("");
    await page.getByLabel("Nível").selectOption(level.code);
    await page.getByRole("button", { name: "Buscar" }).click();
    await expect(row(page, "Temporadas").getByRole("link")).toHaveText([cafe, entrevista, aeroporto].map(({ title }) => new RegExp(title)));
    await page.getByLabel("Categoria").selectOption(category.name);
    await page.getByRole("button", { name: "Buscar" }).click();
    await expect(row(page, "Temporadas").getByRole("link")).toHaveText([new RegExp(cafe.title)]);
    await expect(page.getByLabel("Nível")).toHaveValue(level.code);
    expect(await scrollsSideways(page)).toBe(false);
  });

  await test.step("a busca funciona com o JavaScript desligado", async () => {
    // O contexto novo herda o endereço e os 360 px do projeto; da aluna, só a sessão.
    const context = await browser.newContext({ javaScriptEnabled: false, storageState: await page.context().storageState() });
    const plain = await context.newPage();
    await plain.goto("/busca");
    await plain.getByLabel("Título, canal ou tema").fill("intervew");
    await plain.getByRole("button", { name: "Buscar" }).click();
    await expect(card(plain, entrevista)).toBeVisible();
    await expect(card(plain, cafe)).toHaveCount(0);
    await context.close();
  });

  await test.step("sem resultado, a busca oferece recomeçar; endereço malformado não dá erro", async () => {
    await page.getByLabel("Título, canal ou tema").fill("zzqqxxjj");
    await page.getByRole("button", { name: "Buscar" }).click();
    await page.getByRole("link", { name: "Limpar a busca" }).click();
    await expect(page.getByRole("heading", { name: "Temporadas" })).toBeVisible();
    await expect(page.getByLabel("Título, canal ou tema")).toHaveValue("");
    expect((await page.goto("/busca?nivel=%27;--&categoria=../admin&q=a&q=b"))?.status()).toBe(200);
  });

  await test.step("temporada bloqueada diz o que falta; rascunho e endereço errado dão 404", async () => {
    await page.goto(`/temporadas/${entrevista.id}`);
    await expect(page.getByText("Temporada bloqueada.")).toBeVisible();
    await expect(page.getByText("Episódios concluídos lá: 1 de 2.")).toBeVisible();
    // Bloqueada: os episódios aparecem, mas ainda não abrem.
    await expect(row(page, "Episódios").getByText("1. Tell me about yourself")).toBeVisible();
    await expect(row(page, "Episódios").getByRole("link", { name: /Tell me about yourself/ })).toHaveCount(0);
    await card(page, cafe).click();
    await expect(page.getByRole("heading", { level: 1, name: cafe.title })).toBeVisible();

    for (const id of [rascunho.id, "nao-e-um-id"]) {
      expect((await page.goto(`/temporadas/${id}`))?.status()).toBe(404);
      await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
    }
  });

  await test.step("se o servidor recusar, a Minha lista volta e diz por quê", async () => {
    await page.goto(`/temporadas/${aeroporto.id}`);
    await expect(myList).toHaveAttribute("aria-pressed", "false");
    // O painel tira a temporada do ar com a página aberta: o RLS passa a recusar.
    await serviceApi().from("seasons").update({ status: "draft" }).eq("id", aeroporto.id).throwOnError();
    await myList.click();
    await expect(page.getByText("Essa temporada não está disponível.")).toBeVisible();
    await expect(myList).toHaveAttribute("aria-pressed", "false");
  });

  expect(blockedByCsp, "a CSP não barra nada nas telas do catálogo").toEqual([]);
});
