import { expect, test } from "@playwright/test";
import { createAccount, signIn } from "./helpers";

// O painel não se anuncia: quem não é admin recebe 404, como numa página que não existe.
test("visitante recebe 404 no /admin", async ({ page }) => {
  expect((await page.goto("/admin"))?.status()).toBe(404);
});

test("aluno logado recebe 404 no /admin", async ({ page }) => {
  await signIn(page, await createAccount("Aluno"));
  expect((await page.goto("/admin"))?.status()).toBe(404);
});

test("admin entra no painel", async ({ page }) => {
  await signIn(page, await createAccount("Admin", "admin"));
  expect((await page.goto("/admin"))?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Painel" })).toBeVisible();
});
