import type { Metadata } from "next";
import { TERMS_VERSION } from "@/lib/auth-rules";

export const metadata: Metadata = { title: "Política de privacidade — EnglishFlix" };

export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-2xl space-y-4 px-6 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Política de privacidade</h1>
      <p className="text-sm opacity-70">Versão {TERMS_VERSION}</p>
      <h2 className="pt-2 text-xl font-semibold">O que guardamos</h2>
      <p>
        Nome, e-mail, a senha (cifrada pelo provedor de autenticação, nunca em texto), seu progresso de estudo (episódios,
        quizzes, provas, XP e sequência de dias), as denúncias de vídeo que você fizer, e a data e a versão do aceite destes
        termos.
      </p>
      <h2 className="pt-2 text-xl font-semibold">Para quê</h2>
      <p>
        Criar e proteger a sua conta, registrar o progresso, liberar as temporadas e emitir certificados. A base legal é a
        execução do serviço que você pediu (LGPD, art. 7º, V).
      </p>
      <h2 className="pt-2 text-xl font-semibold">Quem processa os dados</h2>
      <p>
        Supabase (banco e autenticação, em São Paulo), Vercel (hospedagem), Cloudflare Turnstile (verificação contra robôs) e
        Upstash (limite de tentativas, que guarda o IP por pouco tempo). Ao assistir a um vídeo, o player do YouTube segue a
        política de privacidade do Google.
      </p>
      <h2 className="pt-2 text-xl font-semibold">Seus direitos</h2>
      <p>
        No perfil, você exporta todos os seus dados, corrige o nome e exclui a conta. Excluir apaga os seus dados; uma
        denúncia de vídeo fica, mas sem ligação com você.
      </p>
      <h2 className="pt-2 text-xl font-semibold">Contato</h2>
      <p>
        Pelas{" "}
        <a href="https://github.com/duartedaniel92/englishflix/issues" className="underline">
          issues do repositório público
        </a>
        .
      </p>
    </main>
  );
}
