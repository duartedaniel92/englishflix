import Link from "next/link";
import { signOut } from "@/app/actions/auth";
import { getSession } from "@/lib/auth";

export default async function Home({ searchParams }: PageProps<"/">) {
  const session = await getSession();

  if (!session) {
    const { conta } = await searchParams;
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-4 px-6 py-16">
        {conta === "excluida" && <p role="status">Sua conta foi excluída.</p>}
        <h1 className="text-4xl font-semibold tracking-tight">EnglishFlix</h1>
        <p className="text-lg">Inglês do B1 ao C2 com vídeos reais, tarefas e provas.</p>
        <div className="flex gap-4">
          <Link href="/cadastro" className="rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground">
            Criar conta
          </Link>
          <Link href="/entrar" className="px-4 py-2 underline">
            Entrar
          </Link>
        </div>
      </main>
    );
  }

  // O RLS só devolve o perfil do próprio aluno.
  const { data: profile } = await session.supabase.from("profiles").select("display_name").eq("id", session.userId).single();
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-4 px-6 py-16">
      <h1 className="text-4xl font-semibold tracking-tight">Olá, {profile?.display_name || "aluno"}</h1>
      <p className="text-lg">Sua trilha de estudo vai aparecer aqui.</p>
      <div className="flex gap-4">
        <Link href="/perfil" className="underline">
          Perfil
        </Link>
        <form action={signOut}>
          <button type="submit" className="underline">
            Sair
          </button>
        </form>
      </div>
    </main>
  );
}
