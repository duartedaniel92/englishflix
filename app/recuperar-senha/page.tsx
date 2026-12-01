import type { Metadata } from "next";
import { headers } from "next/headers";
import { PasswordResetForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Recuperar senha — EnglishFlix" };

export default async function PasswordResetPage() {
  const nonce = (await headers()).get("x-nonce") ?? "";
  return (
    <main className="mx-auto grid w-full max-w-sm gap-6 px-6 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Recuperar senha</h1>
      <p>Informe o e-mail da conta. Vamos mandar um link para você criar uma senha nova.</p>
      <PasswordResetForm nonce={nonce} />
    </main>
  );
}
