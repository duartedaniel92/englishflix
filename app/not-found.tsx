import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Página não encontrada — EnglishFlix" };

/** 404 do site inteiro: endereço errado, temporada em rascunho e, para quem não é admin, o painel. */
export default function NotFoundPage() {
  return (
    <main className="mx-auto grid w-full max-w-2xl content-start gap-4 px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Página não encontrada</h1>
      <p>O endereço pode estar errado, ou o conteúdo saiu do ar.</p>
      <div>
        <Link href="/" className="inline-block py-3 underline">
          Voltar ao início
        </Link>
      </div>
    </main>
  );
}
