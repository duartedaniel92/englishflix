import type { Metadata } from "next";
import Link from "next/link";
import { createSeason } from "@/app/admin/actions";
import { AdminForm, Field, Select } from "@/components/admin-forms";
import { must } from "@/lib/admin-data";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Temporadas — Admin" };

export default async function SeasonsPage() {
  const { supabase } = await requireAdmin();
  const [levels, seasons] = await Promise.all([
    supabase.from("levels").select("id, code").order("position").then(must),
    supabase.from("seasons").select("id, level_id, position, title, status, featured, episodes(count)").order("position").then(must),
  ]);

  return (
    <main className="grid gap-8">
      <h1 className="text-3xl font-semibold tracking-tight">Temporadas</h1>
      {levels.map((level) => {
        const list = seasons.filter((season) => season.level_id === level.id);
        return (
          <section key={level.id} className="grid gap-3" aria-labelledby={`nivel-${level.id}`}>
            <h2 id={`nivel-${level.id}`} className="text-xl font-semibold">
              {level.code}
            </h2>
            {list.length ? (
              <ol className="grid gap-2">
                {list.map((season) => (
                  <li key={season.id}>
                    <Link href={`/admin/temporadas/${season.id}`} className="grid gap-1 rounded-md border border-border p-3 hover:bg-muted">
                      <span className="font-medium">
                        {season.position}. {season.title}
                      </span>
                      <span className="text-sm opacity-70">
                        {season.status === "published" ? "Publicada" : "Rascunho"} · {season.episodes[0]?.count ?? 0} episódios
                        {season.featured && " · em destaque"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm opacity-70">Nenhuma temporada neste nível ainda.</p>
            )}
          </section>
        );
      })}
      <section className="grid gap-3" aria-labelledby="nova-temporada">
        <h2 id="nova-temporada" className="text-xl font-semibold">
          Nova temporada
        </h2>
        <p className="text-sm opacity-70">Ela nasce em rascunho, no fim da trilha do nível. Os alunos só a veem depois de publicada.</p>
        <AdminForm action={createSeason} label="Nova temporada" submit="Criar temporada">
          <Select label="Nível" name="level_id" options={levels.map((level) => [level.id, level.code])} />
          <Field label="Título" name="title" />
        </AdminForm>
      </section>
    </main>
  );
}
