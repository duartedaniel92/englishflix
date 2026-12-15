import { expect, test, type Page } from "@playwright/test";
import { createAccount, scrollsSideways, serviceApi, signIn, studentApi, type Account } from "./helpers";
import { fakePlayer, routeYouTube } from "./youtube-player-fake";

const VIDEO = "e2ePlayer01";
const THUMBNAIL = `https://i.ytimg.com/vi/${VIDEO}/mqdefault.jpg`;

type Seed = Awaited<ReturnType<typeof seedSeason>>;

/**
 * Temporada do teste num nível só dele, como no catálogo: as specs rodam ao mesmo tempo no mesmo banco.
 * O primeiro episódio é um trecho de 300 s que começa aos 20 s do vídeo.
 */
async function seedSeason() {
  const db = serviceApi();
  const run = Date.now().toString(36).toUpperCase().slice(-5);
  const level = { code: `Y${run}`, position: 100 + ((Date.now() + 400) % 800) };
  const { data: levelRow } = await db.from("levels").insert(level).select("id").single().throwOnError();
  const season = async (title: string, position: number, fields: object = {}) => {
    const row = { title: `${title} ${run}`, position, level_id: levelRow.id, ...fields };
    return (await db.from("seasons").insert(row).select("id, title").single().throwOnError()).data;
  };
  const published = { status: "published" as const, published_at: new Date().toISOString() };
  const almoco = await season("Lunch Break", 1, published);
  const viagem = await season("Road Trip", 2, published);

  type Clip = { duration_s: number; start_s?: number; end_s?: number; status?: "published" | "draft" };
  const episode = async (season_id: string, position: number, title: string, fields: Clip) => {
    const video = { youtube_video_id: VIDEO, channel_name: "Canal do Player", channel_url: "https://www.youtube.com/@player" };
    const row = { season_id, position, title, status: "published" as const, thumbnail_url: THUMBNAIL, ...video, ...fields };
    return (await db.from("episodes").insert(row).select("id").single().throwOnError()).data.id;
  };
  const pedido = await episode(almoco.id, 1, "Ordering lunch", { duration_s: 400, start_s: 20, end_s: 320 });
  const conta = await episode(almoco.id, 2, "Paying the bill", { duration_s: 120 });
  const rascunho = await episode(almoco.id, 3, "Still a draft", { duration_s: 60, status: "draft" });
  const estrada = await episode(viagem.id, 1, "On the road", { duration_s: 120 });
  return { almoco, viagem, pedido, conta, rascunho, estrada };
}

let seed: Seed;
test.beforeAll(async () => {
  seed = await seedSeason();
});

/** Aluno com a temporada do almoço liberada. */
async function student(name: string) {
  const account = await createAccount(name);
  await serviceApi()
    .from("user_season_state")
    .insert({ user_id: account.id, season_id: seed.almoco.id, state: "unlocked", source: "start" })
    .throwOnError();
  return account;
}

/** Mensagens de bloqueio da CSP no console: tem de ficar vazia. */
function cspErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("Content Security Policy")) errors.push(message.text());
  });
  return errors;
}

/** Onde o banco guardou o aluno no episódio; null antes do primeiro progresso. */
async function savedPosition(account: Account, episodeId: string) {
  const { data } = await serviceApi()
    .from("episode_progress")
    .select("position_s")
    .eq("user_id", account.id)
    .eq("episode_id", episodeId)
    .maybeSingle()
    .throwOnError();
  return data?.position_s ?? null;
}

/** Toca pela capa e espera o player imitado: devolve o controle do tempo e do estado do vídeo. */
async function play(page: Page, button: string) {
  await page.getByRole("button", { name: button }).click();
  await expect(page.locator(`iframe[src="https://www.youtube-nocookie.com/embed/${VIDEO}"]`)).toBeVisible();
  return fakePlayer(page);
}

// O banco recebe o beacon e o fetch depois que a página segue em frente: a espera cobre a máquina lenta.
const SAVED_IN_TIME = { timeout: 15_000 };

test("o player abre no ponto salvo, sem nada barrado pela CSP", async ({ page }) => {
  const ana = await student("Ana");
  await (await studentApi(ana)).rpc("record_progress", { p_episode_id: seed.pedido, p_position_s: 95, p_watched_pct: 31.67 }).throwOnError();
  await routeYouTube(page);
  const blocked = cspErrors(page);
  await signIn(page, ana);

  await page.goto(`/episodios/${seed.pedido}`);
  await expect(page.getByRole("heading", { level: 1, name: "Ordering lunch" })).toBeVisible();
  await expect(page.getByText("Episódio 1 de 2")).toBeVisible();
  await expect(page.getByRole("link", { name: "Canal do Player" })).toHaveAttribute("href", "https://www.youtube.com/@player");
  await expect(page.getByText("Parou em 1:35")).toBeVisible();

  // Pelo teclado, a capa mostra o foco: o quadro do vídeo corta o que passar da borda dela.
  const cover = page.getByRole("button", { name: "Continuar de 1:35" });
  await expect(cover.locator("img")).toHaveJSProperty("complete", true);
  const unfocused = await cover.screenshot();
  await page.getByRole("link", { name: "Canal do Player" }).focus();
  await page.keyboard.press("Tab");
  await expect(cover).toBeFocused();
  expect((await cover.screenshot()).equals(unfocused)).toBe(false);

  await cover.click();
  await expect(page.locator(`iframe[src="https://www.youtube-nocookie.com/embed/${VIDEO}"]`)).toBeVisible();
  // 95 s no trecho + os 20 s em que ele começa no vídeo.
  expect(await fakePlayer(page).options()).toMatchObject({
    videoId: VIDEO,
    host: "https://www.youtube-nocookie.com",
    playerVars: { start: 115, end: 320 },
  });
  expect(await scrollsSideways(page)).toBe(false);
  expect(blocked).toEqual([]);
});

test("o aluno avisa que o vídeo não abre, uma vez só", async ({ page }) => {
  const bia = await student("Bia");
  await signIn(page, bia);
  await page.goto(`/episodios/${seed.conta}`);

  const form = page.getByRole("form", { name: "Avisar que o vídeo não abre" });
  const report = async () => {
    await page.getByText("O vídeo não abre? Avise a gente").click();
    await form.getByRole("group", { name: "O que aconteceu?" }).getByLabel("Ficou privado").check();
    await form.getByLabel("Detalhes (opcional)").fill("Aparece como vídeo privado.");
    await form.getByRole("button", { name: "Enviar aviso" }).click();
  };
  await report();
  await expect(form.getByRole("status")).toHaveText("Obrigado! Vamos conferir o vídeo.");

  // De novo depois de recarregar: o banco guarda um aviso aberto por aluno e episódio, e o formulário não perde o que ela escreveu.
  await page.reload();
  await report();
  await expect(form.getByRole("alert")).toHaveText("Você já avisou sobre este vídeo. Estamos conferindo.");
  await expect(form.getByLabel("Ficou privado")).toBeChecked();
  await expect(form.getByLabel("Detalhes (opcional)")).toHaveValue("Aparece como vídeo privado.");

  // Resolvido, o aviso sai da fila do painel, que o teste do admin também lê.
  await serviceApi()
    .from("video_reports")
    .update({ status: "resolved", resolved_at: new Date().toISOString() })
    .eq("user_id", bia.id)
    .throwOnError();
});

test("retoma no mesmo ponto em outro aparelho", async ({ page, browser }) => {
  const caio = await student("Caio");
  await routeYouTube(page);
  await signIn(page, caio);
  await page.goto(`/episodios/${seed.pedido}`);
  const player = await play(page, "Assistir");
  // O trecho começa aos 20 s do vídeo; aos 1:55 do vídeo, ele está em 1:35 do episódio.
  await player.at(20, "playing");
  await player.at(115, "playing");

  // Fecha a aba no meio do vídeo, sem pausar: quem leva a posição é o beacon da saída.
  await page.close({ runBeforeUnload: true });
  await expect.poll(() => savedPosition(caio, seed.pedido), SAVED_IN_TIME).toBe(95);

  // No celular, que não tem nada guardado do outro aparelho, a home já sabe onde ele parou.
  const phone = await browser.newContext();
  await routeYouTube(phone);
  const other = await phone.newPage();
  await signIn(other, caio);
  const continuar = other.getByRole("region", { name: "Continuar assistindo", exact: true }).getByRole("link", { name: seed.almoco.title });
  await expect(continuar).toContainText("Ep. 1 · Parou em 1:35");
  await continuar.click();
  await expect(other.getByRole("heading", { level: 1, name: "Ordering lunch" })).toBeVisible();
  const again = await play(other, "Continuar de 1:35");
  expect(await again.options()).toMatchObject({ playerVars: { start: 115, end: 320 } });
  await phone.close();
});

test("sem rede, o progresso espera no aparelho e sobe quando a rede volta", async ({ page, context }) => {
  const dani = await student("Dani");
  await routeYouTube(page);
  await signIn(page, dani);
  await page.goto(`/episodios/${seed.conta}`);
  const player = await play(page, "Assistir");
  await player.at(0, "playing");

  await context.setOffline(true);
  await player.at(42, "paused");
  await expect(page.getByText("Sem conexão. O progresso fica guardado neste aparelho e sobe quando a rede voltar.")).toBeVisible();
  expect(await savedPosition(dani, seed.conta)).not.toBe(42);

  await context.setOffline(false);
  await expect(page.getByText("Progresso salvo.")).toBeVisible();
  await expect.poll(() => savedPosition(dani, seed.conta), SAVED_IN_TIME).toBe(42);
});

test("trocar de episódio pelo Próximo salva onde parou", async ({ page }) => {
  const eva = await student("Eva");
  await routeYouTube(page);
  await signIn(page, eva);
  await page.goto(`/episodios/${seed.pedido}`);
  const player = await play(page, "Assistir");
  await player.at(20, "playing");
  await player.at(80, "playing");

  // Navegação dentro do app: a aba não esconde nem fecha; quem salva é a saída do player.
  await page.getByRole("link", { name: "Próximo: Paying the bill" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Paying the bill" })).toBeVisible();
  await expect(page.getByText("Episódio 2 de 2")).toBeVisible();
  await expect.poll(() => savedPosition(eva, seed.pedido), SAVED_IN_TIME).toBe(60);
});

test("temporada bloqueada não tem player; rascunho e endereço errado dão 404; visitante vai para o login", async ({ page }) => {
  await page.goto(`/episodios/${seed.pedido}`);
  await expect(page).toHaveURL("/entrar");

  // A temporada da viagem continua bloqueada para ela: o título aparece, o vídeo não.
  await signIn(page, await student("Fabi"));
  await page.goto(`/episodios/${seed.estrada}`);
  await expect(page.getByRole("heading", { level: 1, name: "On the road" })).toBeVisible();
  await expect(page.getByText("Este episódio é de uma temporada bloqueada.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver o que falta" })).toHaveAttribute("href", `/temporadas/${seed.viagem.id}`);
  await expect(page.getByRole("button", { name: /Assistir|Continuar de/ })).toHaveCount(0);
  await expect(page.getByText("O vídeo não abre? Avise a gente")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Próximo:/ })).toHaveCount(0);

  for (const id of [seed.rascunho, "nao-e-um-id"]) {
    expect((await page.goto(`/episodios/${id}`))?.status()).toBe(404);
  }
});

test("a rota do progresso recusa pedido de outro site e pedido sem sessão", async ({ page, request }) => {
  const body = { position_s: 30, watched_pct: 10 };
  const url = `/episodios/${seed.pedido}/progresso`;
  const anonymous = await request.post(url, { data: body, headers: { Origin: "http://localhost:3000" } });
  expect(anonymous.status()).toBe(401);
  expect(await anonymous.json()).toEqual({ code: "not_authenticated", message: "Sua sessão expirou. Entre de novo." });

  // Com a sessão da aluna nos cookies, um pedido montado por outro site não grava nada no nome dela.
  const gabi = await student("Gabi");
  await signIn(page, gabi);
  const foreign = await page.request.post(url, { data: body, headers: { Origin: "https://outro-site.example" } });
  expect(foreign.status()).toBe(403);
  expect(await foreign.json()).toEqual({ code: "forbidden", message: "Pedido recusado." });
  expect(await savedPosition(gabi, seed.pedido)).toBeNull();
});
