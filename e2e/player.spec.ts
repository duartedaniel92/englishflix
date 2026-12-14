import { expect, test, type Page } from "@playwright/test";
import { createAccount, serviceApi, signIn, studentApi } from "./helpers";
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

  await page.getByRole("button", { name: "Continuar de 1:35" }).click();
  await expect(page.locator(`iframe[src="https://www.youtube-nocookie.com/embed/${VIDEO}"]`)).toBeVisible();
  // 95 s no trecho + os 20 s em que ele começa no vídeo.
  expect(await fakePlayer(page).options()).toMatchObject({
    videoId: VIDEO,
    host: "https://www.youtube-nocookie.com",
    playerVars: { start: 115, end: 320 },
  });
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
