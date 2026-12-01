import type { Metadata } from "next";
import { NewPasswordForm } from "@/components/auth-forms";
import { requireSession } from "@/lib/auth";

export const metadata: Metadata = { title: "Senha nova — EnglishFlix" };

export default async function NewPasswordPage() {
  // A sessão vem do link de recuperação (rota /auth/confirm).
  await requireSession();
  return (
    <main className="mx-auto grid w-full max-w-sm gap-6 px-6 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Criar senha nova</h1>
      <NewPasswordForm />
    </main>
  );
}
