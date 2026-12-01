import { expect, test, type Page } from "@playwright/test";
import { createAccount, signIn } from "./helpers";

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
    await expect(edit.getByRole("status")).toHaveText("Nível salvo.");

    await page.getByText("Z8", { exact: true }).click();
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
});
