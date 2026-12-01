import { readFile } from "node:fs/promises";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

// Mailpit do Supabase local (supabase start no CI): recebe os e-mails do Auth.
const MAILPIT = "http://127.0.0.1:54324";

/** Link do e-mail mais recente para `to` com essa palavra no assunto. */
async function emailLink(request: APIRequestContext, to: string, subject: string): Promise<string> {
  let id = "";
  await expect
    .poll(
      async () => {
        const search = await request.get(`${MAILPIT}/api/v1/search`, { params: { query: `to:${to} subject:${subject}` } });
        const body = (await search.json()) as { messages?: { ID: string }[] };
        id = body.messages?.[0]?.ID ?? "";
        return id;
      },
      { timeout: 30_000 },
    )
    .not.toBe("");
  const message = (await (await request.get(`${MAILPIT}/api/v1/message/${id}`)).json()) as { HTML: string };
  return (/href="([^"]+)"/.exec(message.HTML)?.[1] ?? "").replaceAll("&amp;", "&");
}

/** O Turnstile de teste da Cloudflare entrega o token sozinho; sem JavaScript (CSP errada), ele não aparece. */
async function captchaReady(page: Page) {
  await expect(page.locator('input[name="cf-turnstile-response"]')).not.toHaveValue("", { timeout: 30_000 });
}

// Um teste só: o Auth local envia no máximo 2 e-mails por hora (supabase/config.jsonc), o da confirmação e o da senha.
test("conta: cadastro, confirmação, perfil, senha nova, exportação e exclusão", async ({ page, request }) => {
  const email = `aluno-${Date.now()}@example.com`;

  await test.step("cadastro e link do e-mail levam à home logada", async () => {
    await page.goto("/cadastro");
    await page.getByLabel("Nome").fill("Ana");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha").fill("SenhaForte123");
    await page.getByLabel(/13 anos ou mais/).check();
    await captchaReady(page);
    await page.getByRole("button", { name: "Criar conta" }).click();
    await expect(page.getByRole("heading", { name: "Confira seu e-mail" })).toBeVisible();

    await page.goto(await emailLink(request, email, "Confirme"));
    await expect(page.getByRole("heading", { name: "Olá, Ana" })).toBeVisible();
  });

  await test.step("perfil troca o nome", async () => {
    await page.getByRole("link", { name: "Perfil" }).click();
    await page.getByLabel("Nome").fill("Bia");
    await page.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByText("Perfil salvo.")).toBeVisible();
    await page.getByRole("link", { name: "Voltar" }).click();
    await expect(page.getByRole("heading", { name: "Olá, Bia" })).toBeVisible();
  });

  await test.step("senha nova pelo link de recuperação", async () => {
    await page.getByRole("button", { name: "Sair" }).click();
    await expect(page.getByRole("link", { name: "Entrar" })).toBeVisible();
    await page.goto("/recuperar-senha");
    await page.getByLabel("E-mail").fill(email);
    await captchaReady(page);
    await page.getByRole("button", { name: "Enviar link" }).click();
    await expect(page.getByText(/enviamos um link/)).toBeVisible();

    await page.goto(await emailLink(request, email, "Redefina"));
    await page.getByLabel("Senha nova").fill("OutraSenha456");
    await page.getByRole("button", { name: "Salvar senha" }).click();
    await expect(page.getByRole("heading", { name: "Olá, Bia" })).toBeVisible();
  });

  await test.step("exportação traz os dados do aluno", async () => {
    await page.getByRole("link", { name: "Perfil" }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Exportar meus dados" }).click();
    const data: unknown = JSON.parse(await readFile(await (await download).path(), "utf8"));
    expect(data).toMatchObject({ email, profile: { display_name: "Bia" } });
  });

  await test.step("exclusão pede confirmação e a conta não entra mais", async () => {
    await page.getByLabel(/digite EXCLUIR/).fill("excluir");
    await page.getByRole("button", { name: "Excluir minha conta" }).click();
    await expect(page.getByText("Digite EXCLUIR para confirmar.")).toBeVisible();

    await page.getByLabel(/digite EXCLUIR/).fill("EXCLUIR");
    await page.getByRole("button", { name: "Excluir minha conta" }).click();
    await expect(page.getByText("Sua conta foi excluída.")).toBeVisible();

    await page.goto("/entrar");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha").fill("OutraSenha456");
    await captchaReady(page);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByText("E-mail ou senha incorretos.")).toBeVisible();
  });
});
