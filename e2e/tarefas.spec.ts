import { expect, test, type Page } from "@playwright/test";
import { createAccount, scrollsSideways, serviceApi, signIn, type Account } from "./helpers";
import { fakePlayer, routeYouTube } from "./youtube-player-fake";

const VIDEO = "e2eTasks001";
const WRITTEN = "We caught up after class.\nIt was nice small talk.";
const OFFLINE = "Não deu para salvar. Confira sua conexão e tente de novo.";

type Seed = Awaited<ReturnType<typeof seedSeason>>;

/**
 * Temporada do teste num nível só dele, como no player: as specs rodam ao mesmo tempo no mesmo banco.
 * O episódio tem 20 s, e o limite de tempo real do record_progress deixa marcar 100% logo no começo.
 */
async function seedSeason() {
  const db = serviceApi();
  const run = Date.now().toString(36).toUpperCase().slice(-5);
  const level = { code: `Q${run}`, position: 100 + ((Date.now() + 200) % 800) };
  const { data: levelRow } = await db.from("levels").insert(level).select("id").single().throwOnError();
  const published = { status: "published" as const, published_at: new Date().toISOString() };
  const { data: season } = await db
    .from("seasons")
    .insert({ title: `Coffee Chat ${run}`, position: 1, level_id: levelRow.id, ...published })
    .select("id")
    .single()
    .throwOnError();
  const { data: episode } = await db
    .from("episodes")
    .insert({
      season_id: season.id,
      position: 1,
      title: "Small talk",
      status: "published",
      duration_s: 20,
      youtube_video_id: VIDEO,
      thumbnail_url: `https://i.ytimg.com/vi/${VIDEO}/mqdefault.jpg`,
      channel_name: "Canal das Tarefas",
      channel_url: "https://www.youtube.com/@tarefas",
    })
    .select("id")
    .single()
    .throwOnError();
  const questions = [
    { prompt: "How do you greet a friend?", options: ["Hey, how's it going?", "Goodbye forever", "No thanks"] },
    { prompt: "What does 'catch up' mean?", options: ["Talk about recent news", "Run after someone", "Grab a ball"] },
  ];
  for (const [index, question] of questions.entries()) {
    const { data } = await db
      .from("quiz_questions")
      .insert({ episode_id: episode.id, position: index + 1, ...question })
      .select("id")
      .single()
      .throwOnError();
    // O gabarito é sempre a primeira opção.
    await db.from("quiz_answer_keys").insert({ question_id: data.id, correct_option: 0 }).throwOnError();
  }
  await db
    .from("vocabulary")
    .insert([
      { episode_id: episode.id, term: "catch up", definition_pt: "pôr a conversa em dia", example: "Let's catch up soon." },
      { episode_id: episode.id, term: "small talk", definition_pt: "conversa fiada", example: "We made small talk." },
    ])
    .throwOnError();
  return { season: season.id, episode: episode.id };
}

let seed: Seed;
test.beforeAll(async () => {
  seed = await seedSeason();
});

/** Aluno com a temporada do teste liberada. */
async function student(name: string) {
  const account = await createAccount(name);
  await serviceApi()
    .from("user_season_state")
    .insert({ user_id: account.id, season_id: seed.season, state: "unlocked", source: "start" })
    .throwOnError();
  return account;
}

/** O progresso do aluno no episódio, como o banco guardou. */
async function progress(account: Account) {
  const { data } = await serviceApi()
    .from("episode_progress")
    .select("completed_at, writing_text")
    .eq("user_id", account.id)
    .eq("episode_id", seed.episode)
    .maybeSingle()
    .throwOnError();
  return data;
}

const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });

/** Mensagens de bloqueio da CSP no console: tem de ficar vazia (confere-se no build; o `next dev` injeta estilos do overlay). */
function cspErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("Content Security Policy")) errors.push(message.text());
  });
  return errors;
}

test("o episódio só conclui com o vídeo e o quiz", async ({ page }) => {
  const ana = await student("Ana");
  await routeYouTube(page);
  const blocked = cspErrors(page);
  await signIn(page, ana);
  await page.goto(`/episodios/${seed.episode}`);
  await expect(page.getByText("Assistir a 90% do vídeo: falta")).toBeVisible();

  await page.getByRole("button", { name: "Assistir" }).click();
  await expect(page.locator(`iframe[src="https://www.youtube-nocookie.com/embed/${VIDEO}"]`)).toBeVisible();
  const player = fakePlayer(page);
  await player.at(0, "playing");
  await player.at(20, "ended");
  // Vídeo visto e quiz por fazer: ainda não conclui. A lista do que falta se atualiza sem recarregar.
  await expect(page.getByText("Vídeo assistido")).toBeVisible();
  await expect(page.getByText("Assistir a 90% do vídeo: feito")).toBeVisible();
  await expect(page.getByText("Fazer o quiz: falta")).toBeVisible();
  await expect(page.getByText("Concluído", { exact: true })).toHaveCount(0);

  const quiz = page.getByRole("form", { name: "Quiz do episódio" });
  await quiz.getByRole("group", { name: "1. How do you greet a friend?" }).getByLabel("Hey, how's it going?").check();
  await quiz.getByRole("group", { name: "2. What does 'catch up' mean?" }).getByLabel("Run after someone").check();
  // Sem rede: a tela avisa, e as respostas continuam marcadas (antes, o error.tsx tomava a página).
  await page.context().setOffline(true);
  await quiz.getByRole("button", { name: "Enviar respostas" }).click();
  await expect(quiz.getByRole("alert")).toHaveText(OFFLINE);
  await expect(quiz.getByLabel("Hey, how's it going?")).toBeChecked();
  await expect(quiz.getByLabel("Run after someone")).toBeChecked();
  await page.context().setOffline(false);
  await quiz.getByRole("button", { name: "Enviar respostas" }).click();

  await expect(quiz.getByRole("status")).toHaveText("Você acertou 1 de 2 (50%).");
  await expect(quiz.getByText("Certa", { exact: true })).toBeVisible();
  await expect(quiz.getByText("Errada. A certa: Talk about recent news")).toBeVisible();
  // O React limpa o formulário depois do envio; as respostas voltam marcadas.
  await expect(quiz.getByLabel("Run after someone")).toBeChecked();
  await expect(page.getByText("Sua melhor nota: 50%")).toBeVisible();
  await expect(page.getByText("Fazer o quiz: feito")).toBeVisible();
  await expect(page.getByText("Concluído", { exact: true })).toBeVisible();
  expect((await progress(ana))?.completed_at).toBeTruthy();
  expect(blocked).toEqual([]);
});

test("shadowing e escrita ficam salvos", async ({ page, context }) => {
  const bia = await student("Bia");
  await signIn(page, bia);
  await page.goto(`/episodios/${seed.episode}`);

  await page.getByRole("button", { name: "Fiz o shadowing" }).click();
  await expect(page.getByRole("form", { name: "Marcar o shadowing" }).getByRole("status")).toHaveText("Shadowing marcado como feito.");
  await page.reload();
  await expect(page.getByText("Shadowing feito.")).toBeVisible();

  // Pelo teclado, a seta troca de aba e mostra o painel dela.
  await tab(page, "Tarefas").focus();
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, "Vocabulário")).toBeFocused();
  await expect(tab(page, "Vocabulário")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel", { name: "Vocabulário" })).toContainText("pôr a conversa em dia");
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, "Escrita")).toBeFocused();

  const writing = page.getByRole("tabpanel", { name: "Escrita" });
  const checked = writing.getByLabel("Usei palavras do vocabulário do episódio.");
  await checked.check();
  const text = writing.getByLabel("Seu texto em inglês");
  await text.fill(WRITTEN);
  await writing.getByRole("button", { name: "Salvar texto" }).click();
  await expect(writing.getByRole("status")).toHaveText("Texto salvo.");
  // A lista não é gravada, mas o envio não a desmarca.
  await expect(checked).toBeChecked();
  // O navegador envia \r\n; o banco guarda \n.
  expect((await progress(bia))?.writing_text).toBe(WRITTEN);

  await page.reload();
  await tab(page, "Escrita").click();
  await expect(text).toHaveValue(WRITTEN);

  // Sem rede: a tela avisa, e o texto continua na caixa.
  await context.setOffline(true);
  await text.fill("Written while the signal was gone.");
  await writing.getByRole("button", { name: "Salvar texto" }).click();
  await expect(writing.getByRole("alert")).toHaveText(OFFLINE);
  await expect(text).toHaveValue("Written while the signal was gone.");
  await context.setOffline(false);

  // Sem a sessão: a tela avisa, e o texto novo continua na caixa.
  await context.clearCookies();
  await text.fill("A paragraph I do not want to lose.");
  await writing.getByRole("button", { name: "Salvar texto" }).click();
  await expect(writing.getByRole("alert")).toHaveText("Sua sessão expirou. Entre de novo.");
  await expect(text).toHaveValue("A paragraph I do not want to lose.");
  expect((await progress(bia))?.writing_text).toBe(WRITTEN);
});

test("o aluno revisa as cartas do episódio que começou", async ({ page }) => {
  await page.goto("/revisao");
  await expect(page).toHaveURL("/entrar");

  const caio = await student("Caio");
  const blocked = cspErrors(page);
  // Começou o episódio: as palavras dele entram no baralho.
  await serviceApi().from("episode_progress").insert({ user_id: caio.id, episode_id: seed.episode }).throwOnError();
  await signIn(page, caio);
  await page.getByRole("navigation", { name: "Menu" }).getByRole("link", { name: "Revisão" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Revisão de flashcards" })).toBeVisible();

  const main = page.getByRole("main");
  const grade = (name: string) => main.getByRole("group", { name: "Como foi?" }).getByRole("button", { name }).click();
  await expect(page.getByText("Carta 1 de 2")).toBeVisible();
  await expect(page.getByText("catch up", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Ver resposta" }).click();
  await expect(page.getByText("pôr a conversa em dia")).toBeVisible();
  await grade("Bom");
  await expect(main.getByRole("status")).toHaveText("Volta amanhã");

  await expect(page.getByText("Carta 2 de 2")).toBeVisible();
  await expect(page.getByText("small talk", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ver resposta" })).toBeFocused();
  await page.getByRole("button", { name: "Ver resposta" }).click();
  await grade("Errei");
  await expect(main.getByRole("status")).toHaveText("Volta em 10 minutos");
  await expect(page.getByText("Revisão feita por agora.")).toBeVisible();
  expect(await scrollsSideways(page)).toBe(false);

  // Uma volta amanhã e a outra em 10 minutos: nada vence agora.
  await page.reload();
  await expect(page.getByText("Nada para revisar agora. As cartas aparecem quando você começa um episódio e voltam no dia marcado.")).toBeVisible();
  const db = serviceApi();
  const { data: reviews } = await db.from("flashcard_reviews").select("id").eq("user_id", caio.id).throwOnError();
  expect(reviews).toHaveLength(2);
  const { data: xp } = await db.from("xp_events").select("amount").eq("user_id", caio.id).eq("kind", "review").throwOnError();
  expect(xp.map((event) => event.amount)).toEqual([1, 1]);
  expect(blocked).toEqual([]);
});
