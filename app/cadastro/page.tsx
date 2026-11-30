import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { SignUpForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Criar conta — EnglishFlix" };

export default async function SignUpPage() {
  const nonce = (await headers()).get("x-nonce") ?? "";
  return (
    <main className="mx-auto grid w-full max-w-sm gap-6 px-6 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Criar conta</h1>
      <SignUpForm nonce={nonce} />
      <p className="text-sm">
        Já tem conta?{" "}
        <Link href="/entrar" className="underline">
          Entrar
        </Link>
      </p>
    </main>
  );
}
