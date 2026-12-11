import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, type Page } from "@playwright/test";
import type { Database } from "../lib/database.types";

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta ${name}: no CI, o job de E2E tira do supabase status.`);
  return value;
}

/** O Turnstile de teste da Cloudflare entrega o token sozinho; sem JavaScript (CSP errada), ele não aparece. */
export async function captchaReady(page: Page) {
  await expect(page.locator('input[name="cf-turnstile-response"]')).not.toHaveValue("", { timeout: 30_000 });
}

/** A página rola para o lado? No celular, só as fileiras podem rolar, e por dentro delas. */
export async function scrollsSideways(page: Page) {
  // Logo depois de enviar um formulário, o HTML já chegou e o CSS ainda não: a medida seria da página sem estilo.
  await page.waitForLoadState();
  return page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
}

/** Supabase com a chave de serviço, que não passa pelo RLS: só para montar o cenário do teste. */
export const serviceApi = () =>
  createClient<Database>(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

export interface Account {
  id: string;
  name: string;
  email: string;
  password: string;
}

/**
 * Conta já confirmada, criada pela API de admin do Auth local, sem passar pelo e-mail (o Auth local manda
 * no máximo 2 por hora, e o teste da conta usa os dois). O papel de admin vai no app_metadata, como no remoto.
 * A senha é nova a cada conta e cumpre a regra do Auth (maiúscula, minúscula e número).
 */
export async function createAccount(name: string, role?: "admin"): Promise<Account> {
  const account = { name, email: `${name.toLowerCase()}-${Date.now()}@example.com`, password: `Aa1-${randomUUID()}` };
  const { data, error } = await serviceApi().auth.admin.createUser({
    email: account.email,
    password: account.password,
    email_confirm: true,
    user_metadata: { display_name: name },
    app_metadata: role ? { role } : {},
  });
  if (error) throw error;
  return { ...account, id: data.user.id };
}

export async function signIn(page: Page, account: Account) {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(account.email);
  await page.getByLabel("Senha").fill(account.password);
  await captchaReady(page);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: `Olá, ${account.name}` })).toBeVisible();
}

/**
 * Sessão de aluno direto na API (supabase-js com a chave publicável), para conferir o que o RLS deixa ele
 * ver e fazer. O widget de teste do Turnstile entrega sempre este token, e a chave secreta de teste do Auth
 * local (supabase/config.jsonc) sempre o aceita.
 */
export async function studentApi(account: Account) {
  const supabase = createClient<Database>(env("NEXT_PUBLIC_SUPABASE_URL"), env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await supabase.auth.signInWithPassword({
    email: account.email,
    password: account.password,
    options: { captchaToken: "XXXX.DUMMY.TOKEN.XXXX" },
  });
  if (error) throw error;
  return supabase;
}
