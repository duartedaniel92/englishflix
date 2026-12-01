import { z } from "zod";

/** Versão dos termos e da privacidade aceita no cadastro (vai para profiles.terms_version). */
export const TERMS_VERSION = "2026-11-30";

// Primeiro tira os espaços, depois valida: o autocompletar do celular costuma deixar um espaço no fim.
const email = z.string().trim().toLowerCase().max(254).pipe(z.email({ error: "Informe um e-mail válido." }));

// A mesma regra do Supabase Auth (supabase/config.jsonc): validar aqui dá a mensagem em português.
// 72 é o limite do bcrypt, que o Auth usa.
const password = z
  .string()
  .min(10, { error: "Use pelo menos 10 caracteres." })
  .max(72, { error: "Use no máximo 72 caracteres." })
  .regex(/[a-z]/, { error: "Inclua uma letra minúscula." })
  .regex(/[A-Z]/, { error: "Inclua uma letra maiúscula." })
  .regex(/[0-9]/, { error: "Inclua um número." });

const displayName = z.string().trim().min(1, { error: "Informe seu nome." }).max(60, { error: "Use no máximo 60 caracteres." });

export const signUpSchema = z.object({
  display_name: displayName,
  email,
  password,
  consent: z.literal("on", { error: "Para criar a conta, confirme a idade e aceite os termos." }),
});

export const signInSchema = z.object({
  email,
  password: z.string().min(1, { error: "Informe a senha." }).max(72),
});

export const emailSchema = z.object({ email });

export const newPasswordSchema = z.object({ password });

// Os limites do banco (profiles.weekly_goal_minutes entre 10 e 1200).
export const profileSchema = z.object({
  display_name: displayName,
  weekly_goal_minutes: z.coerce
    .number({ error: "Informe a meta em minutos." })
    .int({ error: "Use minutos inteiros." })
    .min(10, { error: "A meta mínima é de 10 minutos." })
    .max(1200, { error: "A meta máxima é de 1200 minutos." }),
});

export const deleteAccountSchema = z.object({
  confirm: z.literal("EXCLUIR", { error: "Digite EXCLUIR para confirmar." }),
});

// Códigos do Supabase Auth. O resto vira a mensagem genérica, sem detalhe interno.
const MESSAGES: Record<string, string> = {
  invalid_credentials: "E-mail ou senha incorretos.",
  email_not_confirmed: "Confirme seu e-mail antes de entrar: o link está na sua caixa de entrada.",
  weak_password: "Senha fraca: use pelo menos 10 caracteres, com minúscula, maiúscula e número.",
  same_password: "A senha nova precisa ser diferente da atual.",
  captcha_failed: "Não conseguimos confirmar que você não é um robô. Tente de novo.",
  over_request_rate_limit: "Muitas tentativas. Espere alguns minutos e tente de novo.",
  over_email_send_rate_limit: "Muitos e-mails enviados. Espere alguns minutos e tente de novo.",
};

export function authErrorMessage(code: string | undefined): string {
  return (code && MESSAGES[code]) || "Algo deu errado. Tente de novo em instantes.";
}
