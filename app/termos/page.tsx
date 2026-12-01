import type { Metadata } from "next";
import Link from "next/link";
import { TERMS_VERSION } from "@/lib/auth-rules";

export const metadata: Metadata = { title: "Termos de uso — EnglishFlix" };

export default function TermsPage() {
  return (
    <main className="mx-auto w-full max-w-2xl space-y-4 px-6 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Termos de uso</h1>
      <p className="text-sm opacity-70">Versão {TERMS_VERSION}</p>
      <p>O EnglishFlix ajuda você a estudar inglês do B1 ao C2 com vídeos públicos do YouTube, tarefas e provas.</p>
      <h2 className="pt-2 text-xl font-semibold">Sua conta</h2>
      <p>Para criar a conta, você precisa ter 13 anos ou mais e confirmar o e-mail. A senha é pessoal: não a compartilhe.</p>
      <h2 className="pt-2 text-xl font-semibold">Vídeos de terceiros</h2>
      <p>
        Os vídeos pertencem aos canais do YouTube e aparecem pelo player oficial, com crédito ao canal. Um vídeo pode sair do
        ar a qualquer momento.
      </p>
      <h2 className="pt-2 text-xl font-semibold">Uso permitido</h2>
      <p>Use o EnglishFlix para estudar. Não tente burlar provas, automatizar o acesso nem atacar o serviço.</p>
      <h2 className="pt-2 text-xl font-semibold">Disponibilidade</h2>
      <p>É um projeto de portfólio, oferecido sem garantia de funcionamento contínuo. Ele pode mudar ou ser encerrado.</p>
      <h2 className="pt-2 text-xl font-semibold">Encerrar a conta</h2>
      <p>Você pode excluir a conta quando quiser, pelo perfil. Uma versão nova destes termos pede um novo aceite.</p>
      <p>
        Veja também a <Link href="/privacidade" className="underline">política de privacidade</Link>.
      </p>
    </main>
  );
}
