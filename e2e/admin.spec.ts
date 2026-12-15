import { expect, test, type Page } from "@playwright/test";
import { createAccount, signIn, studentApi } from "./helpers";

// O painel não se anuncia: quem não é admin recebe 404, como numa página que não existe.
test("visitante recebe 404 no /admin", async ({ page }) => {
  expect((await page.goto("/admin"))?.status()).toBe(404);
});

test("aluno logado recebe 404 no /admin", async ({ page }) => {
  await signIn(page, await createAccount("Aluno"));
  expect((await page.goto("/admin"))?.status()).toBe(404);
});

/** Confirma o window.confirm do próximo envio (o Playwright cancela os diálogos por padrão). */
const acceptNextDialog = (page: Page) => page.once("dialog", (dialog) => void dialog.accept());

// Aceite da Fase 3: uma temporada completa publicada só pelo painel, no celular (360 px).
test("admin publica uma temporada completa só pelo painel", async ({ page }) => {
  // O aluno confere pela API, com a sessão dele, o que o RLS mostra antes e depois de publicar.
  const asStudent = await studentApi(await createAccount("Aluna"));
  let seasonId = "";
  await signIn(page, await createAccount("Admin", "admin"));

  await test.step("o painel abre para o admin", async () => {
    expect((await page.goto("/admin"))?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: "Painel" })).toBeVisible();
  });

  await test.step("níveis: cria, recusa código repetido, edita e apaga", async () => {
    await page.getByRole("link", { name: "Níveis e categorias" }).click();
    const newLevel = page.getByRole("form", { name: "Novo nível" });
    await newLevel.getByLabel("Código").fill("B1");
    await newLevel.getByRole("button", { name: "Criar nível" }).click();
    await expect(newLevel.getByRole("alert")).toHaveText("Já existe um nível com esse código.");

    await newLevel.getByLabel("Código").fill("Z9");
    await newLevel.getByRole("button", { name: "Criar nível" }).click();
    await expect(newLevel.getByRole("status")).toHaveText("Nível criado.");

    await page.getByText("Z9", { exact: true }).click();
    const edit = page.getByRole("form", { name: "Editar o nível Z9" });
    await edit.getByLabel("Código").fill("Z8");
    await edit.getByRole("button", { name: "Salvar" }).click();
    // O nome do formulário acompanha o código salvo.
    await expect(page.getByRole("form", { name: "Editar o nível Z8" }).getByRole("status")).toHaveText("Nível salvo.");

    // O <details> continua aberto depois de salvar (o React não mexe no atributo open).
    acceptNextDialog(page);
    await page.getByRole("form", { name: "Apagar o nível Z8" }).getByRole("button", { name: "Apagar nível" }).click();
    await expect(page.getByText("Z8", { exact: true })).toHaveCount(0);
  });

  await test.step("categorias: cria com o slug gerado do nome", async () => {
    const newCategory = page.getByRole("form", { name: "Nova categoria" });
    await newCategory.getByLabel("Nome").fill("Podcasts E2E");
    await newCategory.getByLabel("Em destaque na home").check();
    await newCategory.getByRole("button", { name: "Criar categoria" }).click();
    await expect(newCategory.getByRole("status")).toHaveText("Categoria criada.");
    await page.getByText("Podcasts E2E", { exact: true }).click();
    await expect(page.getByRole("form", { name: "Editar a categoria Podcasts E2E" }).getByLabel(/^Slug/)).toHaveValue("podcasts-e2e");
  });

  await test.step("temporada: nasce em rascunho e não publica com o checklist incompleto", async () => {
    await page.getByRole("navigation", { name: "Painel admin" }).getByRole("link", { name: "Temporadas" }).click();
    const newSeason = page.getByRole("form", { name: "Nova temporada" });
    await newSeason.getByLabel("Nível").selectOption({ label: "B1" });
    await newSeason.getByLabel("Título").fill("Temporada E2E");
    await newSeason.getByRole("button", { name: "Criar temporada" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Temporada E2E" })).toBeVisible();
    await expect(page.getByText("Rascunho: os alunos ainda não a veem.")).toBeVisible();
    seasonId = new URL(page.url()).pathname.split("/").at(-1) ?? "";
    expect((await asStudent.from("seasons").select("id").eq("id", seasonId)).data).toEqual([]);

    // Uma questão na prova: o sorteio exige 2 válidas no banco.
    const data = page.getByRole("form", { name: "Dados da temporada" });
    await data.getByLabel("Questões na prova").fill("1");
    await data.getByLabel("Podcasts E2E").check();
    await data.getByRole("button", { name: "Salvar temporada" }).click();
    await expect(data.getByRole("status")).toHaveText("Temporada salva.");
    await expect(page.getByText("0 válidas de 2")).toBeVisible();

    const publish = page.getByRole("form", { name: "Publicar temporada" });
    await publish.getByRole("button", { name: "Publicar", exact: true }).click();
    await expect(publish.getByRole("alert")).toContainText("Ainda falta");
  });

  // Os vídeos e2e* existem só no YouTube simulado (e2e/youtube-fake.mjs).
  await test.step("episódio: recusa vídeo privado ou sem incorporação e cria pelo link, com prévia", async () => {
    const add = page.getByRole("form", { name: "Novo episódio" });
    const link = add.getByLabel("Link do vídeo no YouTube");
    const check = add.getByRole("button", { name: "Conferir vídeo" });

    await link.fill("https://youtu.be/e2ePrivat01");
    await check.click();
    await expect(add.getByText("O vídeo é privado.", { exact: false })).toBeVisible();
    await link.fill("https://www.youtube.com/watch?v=e2eNoEmbed1");
    await check.click();
    await expect(add.getByText("não permite que ele seja tocado", { exact: false })).toBeVisible();

    await link.fill("https://youtu.be/e2eVideo001");
    await check.click();
    await expect(add.getByText("Daily Routines in English")).toBeVisible();
    await expect(add.getByText("Duração: 5:30")).toBeVisible();
    await add.getByRole("button", { name: "Adicionar episódio" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Daily Routines in English" })).toBeVisible();
    await expect(page.getByText("Rascunho: os alunos ainda não o veem.")).toBeVisible();
  });

  await test.step("vocabulário e quiz do episódio, com o gabarito conferido, e o episódio publicado", async () => {
    const term = page.getByRole("form", { name: "Novo termo" });
    await term.getByLabel("Termo").fill("wake up");
    await term.getByLabel("Definição em português").fill("acordar");
    await term.getByRole("button", { name: "Adicionar termo" }).click();
    await expect(term.getByRole("status")).toHaveText("Termo adicionado.");

    const quiz = page.getByRole("form", { name: "Nova pergunta do quiz" });
    await quiz.getByLabel("Pergunta").fill("What time does she wake up?");
    await quiz.getByLabel("Opções").fill("At 6\nAt 7\nAt 8");
    await quiz.getByLabel("Número da opção certa").fill("4");
    await quiz.getByRole("button", { name: "Adicionar pergunta" }).click();
    await expect(quiz.getByText("Opção certa: escolha o número de uma das opções.")).toBeVisible();
    await quiz.getByLabel("Número da opção certa").fill("2");
    await quiz.getByRole("button", { name: "Adicionar pergunta" }).click();
    await expect(quiz.getByRole("status")).toHaveText("Pergunta adicionada.");
    // Só o resumo: a área de texto da edição também traz a pergunta como texto.
    await page.locator("summary").filter({ hasText: "What time does she wake up?" }).click();
    await expect(page.getByText("At 7 (certa)")).toBeVisible();

    const data = page.getByRole("form", { name: "Dados do episódio" });
    await data.getByLabel("Status").selectOption({ label: "Publicado" });
    await data.getByRole("button", { name: "Salvar episódio" }).click();
    await expect(data.getByRole("status")).toHaveText("Episódio salvo.");
    // O React limpa o formulário a cada envio: o select precisa mostrar o status salvo, senão o próximo
    // envio devolve o episódio a rascunho (a publicação da temporada, adiante, depende dele publicado).
    await expect(data.getByLabel("Status")).toHaveValue("published");
    await Promise.all([
      page.waitForResponse((response) => response.request().method() === "POST"),
      data.getByRole("button", { name: "Salvar episódio" }).click(),
    ]);
  });

  await test.step("banco da prova: duas questões válidas bastam para sortear uma", async () => {
    await page.getByRole("link", { name: "Temporada E2E" }).click();
    await page.getByRole("link", { name: "Banco de questões da prova" }).click();
    await expect(page.getByText("Faltam 2 questões válidas para o sorteio.")).toBeVisible();

    const question = page.getByRole("form", { name: "Nova questão da prova" });
    await question.getByLabel("Enunciado").fill("She wakes up ___ 7.");
    await question.getByLabel("Opções").fill("at\non\nin");
    await question.getByLabel("Número da opção certa").fill("1");
    await question.getByRole("button", { name: "Adicionar questão" }).click();
    await expect(question.getByRole("status")).toHaveText("Questão adicionada.");

    await question.getByLabel("Lacuna (resposta escrita)").check();
    await question.getByLabel("Enunciado").fill("I ___ coffee every morning.");
    await question.getByLabel("Respostas aceitas").fill("drink\nhave");
    await question.getByRole("button", { name: "Adicionar questão" }).click();
    await expect(question.getByRole("status")).toHaveText("Questão adicionada.");
    await expect(page.getByText("2 válidas de 2", { exact: false })).toBeVisible();
    await expect(page.getByText(/^Faltam/)).toHaveCount(0);

    // Listening com o trecho errado: depois do erro, o envio corrigido precisa levar o tipo escolhido
    // (a limpeza do formulário não pode voltar o radio para o da montagem). O link vai sem https://.
    await question.getByLabel("Listening (trecho do YouTube)").check();
    await question.getByLabel("Enunciado").fill("Listen: when does she wake up?");
    await question.getByLabel("Opções").fill("At 6\nAt 7");
    await question.getByLabel("Número da opção certa").fill("2");
    await question.getByLabel("Vídeo do trecho").fill("https://vimeo.com/1");
    await question.getByLabel("Início do trecho (segundos)").fill("10");
    await question.getByLabel("Fim do trecho (segundos)").fill("20");
    await question.getByRole("button", { name: "Adicionar questão" }).click();
    await expect(question.getByText("Trecho: cole o link do vídeo do YouTube.")).toBeVisible();
    await question.getByLabel("Vídeo do trecho").fill("youtu.be/e2eVideo001");
    await question.getByRole("button", { name: "Adicionar questão" }).click();
    await expect(question.getByRole("status")).toHaveText("Questão adicionada.");
    await expect(page.locator("summary").filter({ hasText: "Listening: Listen: when does she wake up?" })).toBeVisible();
    await expect(page.getByText("3 válidas de 2", { exact: false })).toBeVisible();
  });

  await test.step("a temporada publica com o checklist completo, e só então o aluno a vê", async () => {
    await page.getByRole("link", { name: "Temporada E2E" }).click();
    await expect(page.getByText("Falta", { exact: true })).toHaveCount(0);
    await page.getByRole("form", { name: "Publicar temporada" }).getByRole("button", { name: "Publicar", exact: true }).click();
    await expect(page.getByText(/^Publicada em/)).toBeVisible();

    expect((await asStudent.from("seasons").select("id").eq("id", seasonId)).data).toEqual([{ id: seasonId }]);
    const episodes = await asStudent.from("episodes").select("id").eq("season_id", seasonId);
    expect(episodes.data).toHaveLength(1);
    // O aluno denuncia o episódio (o RLS só aceita denúncia de episódio que ele vê).
    const report = await asStudent.from("video_reports").insert({ episode_id: episodes.data?.[0]?.id ?? "", reason: "broken", details: "Não carrega" });
    expect(report.error).toBeNull();
  });

  await test.step("denúncia: o admin marca o episódio como quebrado e resolve", async () => {
    await page.getByRole("navigation", { name: "Painel admin" }).getByRole("link", { name: "Denúncias" }).click();
    const report = page.getByRole("article", { name: "Denúncia sobre Daily Routines in English" });
    await expect(report).toContainText("Não toca: Não carrega");
    await report.getByRole("button", { name: "Marcar episódio como quebrado" }).click();
    await expect(report.getByRole("button", { name: "Tirar a marca de quebrado" })).toBeVisible();
    await report.getByRole("button", { name: "Resolver" }).click();
    // Só a própria denúncia: as specs rodam juntas no mesmo banco, e a do player pode estar aberta agora.
    await expect(report).toHaveCount(0);
  });
});
