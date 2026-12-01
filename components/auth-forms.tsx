"use client";

import Link from "next/link";
import Script from "next/script";
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import {
  deleteAccount,
  type FormState,
  requestPasswordReset,
  signIn,
  signUp,
  updatePassword,
  updateProfile,
} from "@/app/actions/auth";

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

declare global {
  interface Window {
    turnstile?: {
      render(element: HTMLElement, options: { sitekey: string }): string;
      reset(widgetId: string): void;
      remove(widgetId: string): void;
    };
  }
}

/** CAPTCHA da Cloudflare: o widget põe o token no campo cf-turnstile-response, e o Supabase Auth confere. */
function Turnstile({ nonce, state }: { nonce: string; state: FormState }) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | undefined>(undefined);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!ready || !TURNSTILE_SITE_KEY || !box.current || !window.turnstile) return;
    const id = window.turnstile.render(box.current, { sitekey: TURNSTILE_SITE_KEY });
    widget.current = id;
    return () => {
      window.turnstile?.remove(id);
      widget.current = undefined;
    };
  }, [ready]);

  // O token vale um envio só: depois de cada resposta do servidor, pede outro.
  useEffect(() => {
    if (widget.current) window.turnstile?.reset(widget.current);
  }, [state]);

  if (!TURNSTILE_SITE_KEY) return null;
  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        nonce={nonce}
        onReady={() => setReady(true)}
      />
      <div ref={box} />
    </>
  );
}

function Field(props: {
  label: string;
  name: string;
  type?: string;
  autoComplete: string;
  state: FormState;
  hint?: string;
}) {
  const { label, name, type = "text", autoComplete, state, hint } = props;
  const error = state?.fieldErrors?.[name]?.[0];
  const describedBy = [hint && `${name}-dica`, error && `${name}-erro`].filter(Boolean).join(" ") || undefined;
  return (
    <div className="grid gap-1.5">
      <label htmlFor={name} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        autoComplete={autoComplete}
        defaultValue={state?.values?.[name]}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className="h-11 rounded-md border border-input bg-background px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive"
      />
      {hint && (
        <p id={`${name}-dica`} className="text-sm opacity-70">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${name}-erro`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function Submit({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="h-11 rounded-md bg-primary px-4 font-medium text-primary-foreground disabled:opacity-60"
    >
      {pending ? "Enviando..." : children}
    </button>
  );
}

function Message({ state }: { state: FormState }) {
  return state?.message ? (
    <p role="alert" className="text-sm text-destructive">
      {state.message}
    </p>
  ) : null;
}

const PASSWORD_HINT = "Pelo menos 10 caracteres, com minúscula, maiúscula e número.";

export function SignUpForm({ nonce }: { nonce: string }) {
  const [state, action, pending] = useActionState(signUp, undefined);
  const consentError = state?.fieldErrors?.consent?.[0];
  return (
    <form action={action} className="grid gap-4">
      <Field label="Nome" name="display_name" autoComplete="name" state={state} />
      <Field label="E-mail" name="email" type="email" autoComplete="email" state={state} />
      <Field label="Senha" name="password" type="password" autoComplete="new-password" state={state} hint={PASSWORD_HINT} />
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="consent" required className="mt-1 size-4" aria-describedby={consentError ? "consent-erro" : undefined} />
        <span>
          Tenho 13 anos ou mais e aceito os{" "}
          <Link href="/termos" className="underline">
            termos de uso
          </Link>{" "}
          e a{" "}
          <Link href="/privacidade" className="underline">
            política de privacidade
          </Link>
          .
        </span>
      </label>
      {consentError && (
        <p id="consent-erro" className="text-sm text-destructive">
          {consentError}
        </p>
      )}
      <Turnstile nonce={nonce} state={state} />
      <Message state={state} />
      <Submit pending={pending}>Criar conta</Submit>
    </form>
  );
}

export function SignInForm({ nonce }: { nonce: string }) {
  const [state, action, pending] = useActionState(signIn, undefined);
  return (
    <form action={action} className="grid gap-4">
      <Field label="E-mail" name="email" type="email" autoComplete="email" state={state} />
      <Field label="Senha" name="password" type="password" autoComplete="current-password" state={state} />
      <Turnstile nonce={nonce} state={state} />
      <Message state={state} />
      <Submit pending={pending}>Entrar</Submit>
    </form>
  );
}

export function PasswordResetForm({ nonce }: { nonce: string }) {
  const [state, action, pending] = useActionState(requestPasswordReset, undefined);
  if (state?.done) {
    return (
      <p role="status">
        Se houver uma conta com esse e-mail, enviamos um link para criar uma senha nova. Confira também a caixa de spam.
      </p>
    );
  }
  return (
    <form action={action} className="grid gap-4">
      <Field label="E-mail" name="email" type="email" autoComplete="email" state={state} />
      <Turnstile nonce={nonce} state={state} />
      <Message state={state} />
      <Submit pending={pending}>Enviar link</Submit>
    </form>
  );
}

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, undefined);
  return (
    <form action={action} className="grid gap-4">
      <Field label="Senha nova" name="password" type="password" autoComplete="new-password" state={state} hint={PASSWORD_HINT} />
      <Message state={state} />
      <Submit pending={pending}>Salvar senha</Submit>
    </form>
  );
}

export function ProfileForm({ displayName, weeklyGoal }: { displayName: string; weeklyGoal: number }) {
  // O estado inicial traz os valores salvos, que o Field mostra como defaultValue.
  const [state, action, pending] = useActionState(updateProfile, {
    values: { display_name: displayName, weekly_goal_minutes: String(weeklyGoal) },
  });
  return (
    <form action={action} className="grid gap-4">
      <Field label="Nome" name="display_name" autoComplete="name" state={state} />
      <Field
        label="Meta semanal (minutos)"
        name="weekly_goal_minutes"
        type="number"
        autoComplete="off"
        state={state}
        hint="Entre 10 e 1200 minutos."
      />
      {state?.done && <p role="status">Perfil salvo.</p>}
      <Message state={state} />
      <Submit pending={pending}>Salvar</Submit>
    </form>
  );
}

export function DeleteAccountForm() {
  const [state, action, pending] = useActionState(deleteAccount, undefined);
  return (
    <form action={action} className="grid gap-4">
      <Field label="Para confirmar, digite EXCLUIR" name="confirm" autoComplete="off" state={state} />
      <Message state={state} />
      <Submit pending={pending}>Excluir minha conta</Submit>
    </form>
  );
}
