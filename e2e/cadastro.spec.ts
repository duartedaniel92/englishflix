import { expect, test, type APIRequestContext } from "@playwright/test";

// Mailpit do Supabase local (supabase start no CI): recebe os e-mails do Auth.
const MAILPIT = "http://127.0.0.1:54324";

/** Link do último e-mail enviado para `to`. */
async function emailLink(request: APIRequestContext, to: string): Promise<string> {
  let id = "";
  await expect
    .poll(
      async () => {
        const search = await request.get(`${MAILPIT}/api/v1/search`, { params: { query: `to:${to}` } });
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

test("cadastro, confirmação pelo link do e-mail e home logada", async ({ page, request }) => {
  const email = `aluno-${Date.now()}@example.com`;

  await page.goto("/cadastro");
  await page.getByLabel("Nome").fill("Ana");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill("SenhaForte123");
  await page.getByLabel(/13 anos ou mais/).check();
  // O Turnstile de teste da Cloudflare entrega o token sozinho; sem JavaScript (CSP errada), ele não aparece.
  await expect(page.locator('input[name="cf-turnstile-response"]')).not.toHaveValue("", { timeout: 30_000 });
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByRole("heading", { name: "Confira seu e-mail" })).toBeVisible();

  await page.goto(await emailLink(request, email));

  await expect(page.getByRole("heading", { name: "Olá, Ana" })).toBeVisible();
});
