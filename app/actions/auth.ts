"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import {
  authErrorMessage,
  deleteAccountSchema,
  emailSchema,
  newPasswordSchema,
  profileSchema,
  signInSchema,
  signUpSchema,
  TERMS_VERSION,
} from "@/lib/auth-rules";
import { rateLimited } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

export type FormState =
  | { message?: string; fieldErrors?: Partial<Record<string, string[]>>; values?: Record<string, string>; done?: boolean }
  | undefined;

/** Campos que voltam preenchidos depois de um erro (o React limpa o formulário a cada envio). Nunca a senha. */
const keep = (formData: FormData, ...names: string[]) =>
  Object.fromEntries(names.map((name) => [name, String(formData.get(name) ?? "")]));

const captcha = (formData: FormData) => String(formData.get("cf-turnstile-response") ?? "") || undefined;

// O link do e-mail volta para quem pediu (localhost, preview ou produção); o Auth só aceita as URLs da lista dele.
const confirmUrl = async () => `${(await headers()).get("origin") ?? ""}/auth/confirm`;

export async function signUp(_: FormState, formData: FormData): Promise<FormState> {
  const values = keep(formData, "display_name", "email");
  const parsed = signUpSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  const limited = await rateLimited("cadastro");
  if (limited) return { message: limited, values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: await confirmUrl(),
      captchaToken: captcha(formData),
      data: { display_name: parsed.data.display_name, terms_version: TERMS_VERSION },
    },
  });
  if (error) return { message: authErrorMessage(error.code), values };
  // E-mail já cadastrado também chega aqui: o Auth não conta, e a tela é a mesma.
  redirect("/cadastro/confirme");
}

export async function signIn(_: FormState, formData: FormData): Promise<FormState> {
  const values = keep(formData, "email");
  const parsed = signInSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  const limited = await rateLimited("login");
  if (limited) return { message: limited, values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ ...parsed.data, options: { captchaToken: captcha(formData) } });
  if (error) return { message: authErrorMessage(error.code), values };
  redirect("/");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function requestPasswordReset(_: FormState, formData: FormData): Promise<FormState> {
  const values = keep(formData, "email");
  const parsed = emailSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  const limited = await rateLimited("recuperar-senha");
  if (limited) return { message: limited, values };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: await confirmUrl(),
    captchaToken: captcha(formData),
  });
  // Cadastrado ou não, a resposta é a mesma; só CAPTCHA e limite voltam como erro.
  if (error && error.code !== "user_not_found") return { message: authErrorMessage(error.code), values };
  return { done: true };
}

export async function updatePassword(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireSession();
  const parsed = newPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { message: authErrorMessage(error.code) };
  redirect("/");
}

export async function updateProfile(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, userId } = await requireSession();
  const values = keep(formData, "display_name", "weekly_goal_minutes");
  const parsed = profileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };

  // O privilégio de coluna só deixa o aluno mudar o nome e a meta, e o RLS, só o próprio perfil.
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", userId);
  if (error) return { message: "Não deu para salvar agora. Tente de novo.", values };
  return { done: true, values };
}

export async function deleteAccount(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireSession();
  const parsed = deleteAccountSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const { error } = await supabase.rpc("delete_my_account");
  if (error) return { message: "Não deu para excluir a conta agora. Tente de novo." };
  // A conta já não existe: sair só apaga os cookies da sessão.
  await supabase.auth.signOut();
  redirect("/?conta=excluida");
}
