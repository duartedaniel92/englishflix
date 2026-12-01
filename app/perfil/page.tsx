import type { Metadata } from "next";
import Link from "next/link";
import { DeleteAccountForm, ProfileForm } from "@/components/auth-forms";
import { requireSession } from "@/lib/auth";

export const metadata: Metadata = { title: "Perfil — EnglishFlix" };

export default async function ProfilePage() {
  const { supabase, userId } = await requireSession();
  const { data: profile } = await supabase.from("profiles").select("display_name, weekly_goal_minutes").eq("id", userId).single();
  return (
    <main className="mx-auto grid w-full max-w-sm gap-8 px-6 py-12">
      <div className="grid gap-2">
        <Link href="/" className="text-sm underline">
          Voltar
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">Perfil</h1>
      </div>
      <ProfileForm displayName={profile?.display_name ?? ""} weeklyGoal={profile?.weekly_goal_minutes ?? 60} />
      <section className="grid gap-2">
        <h2 className="text-xl font-semibold">Seus dados</h2>
        <p>Baixe em JSON tudo o que o EnglishFlix guarda sobre você.</p>
        <a href="/perfil/exportar" download className="underline">
          Exportar meus dados
        </a>
      </section>
      <section className="grid gap-2">
        <h2 className="text-xl font-semibold">Excluir conta</h2>
        <p>Apaga a conta e todo o seu progresso. Não dá para desfazer.</p>
        <DeleteAccountForm />
      </section>
    </main>
  );
}
