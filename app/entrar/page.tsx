import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { SignInForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Entrar — EnglishFlix" };

export default async function SignInPage({ searchParams }: PageProps<"/entrar">) {
  const { link } = await searchParams;
  const nonce = (await headers()).get("x-nonce") ?? "";
  return (
    <main className="mx-auto grid w-full max-w-sm gap-6 px-6 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Entrar</h1>
      {link === "invalido" && (
        <p role="alert" className="text-sm text-destructive">
          O link expirou ou já foi usado. Entre com sua senha ou peça um link novo.
        </p>
      )}
      <SignInForm nonce={nonce} />
      <div className="grid gap-2 text-sm">
        <Link href="/recuperar-senha" className="underline">
          Esqueci a senha
        </Link>
        <p>
          Ainda não tem conta?{" "}
          <Link href="/cadastro" className="underline">
            Criar conta
          </Link>
        </p>
      </div>
    </main>
  );
}
