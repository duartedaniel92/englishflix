import type { Metadata } from "next";

export const metadata: Metadata = { title: "Confira seu e-mail — EnglishFlix" };

export default function ConfirmEmailPage() {
  return (
    <main className="mx-auto grid w-full max-w-sm gap-4 px-6 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Confira seu e-mail</h1>
      <p>Enviamos um link de confirmação. Abra o link para ativar a conta e começar a estudar.</p>
      <p className="text-sm opacity-70">Não chegou? Confira a caixa de spam. O link vale por 1 hora.</p>
    </main>
  );
}
