import Link from "next/link";
import { requireAdmin } from "@/lib/auth";

export default async function AdminHome() {
  const { supabase } = await requireAdmin();
  const [seasons, episodes, reports] = await Promise.all([
    supabase.from("seasons").select("status"),
    supabase.from("episodes").select("id", { count: "exact", head: true }),
    supabase.from("video_reports").select("id", { count: "exact", head: true }).eq("status", "open"),
  ]);
  const published = seasons.data?.filter((s) => s.status === "published").length ?? 0;
  const drafts = (seasons.data?.length ?? 0) - published;

  return (
    <main className="grid gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">Painel</h1>
      <dl className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-md border border-border p-4">
          <dt className="text-sm opacity-70">Temporadas</dt>
          <dd className="text-2xl font-semibold">
            {published} publicadas · {drafts} em rascunho
          </dd>
        </div>
        <div className="rounded-md border border-border p-4">
          <dt className="text-sm opacity-70">Episódios</dt>
          <dd className="text-2xl font-semibold">{episodes.count ?? 0}</dd>
        </div>
        <div className="rounded-md border border-border p-4">
          <dt className="text-sm opacity-70">Denúncias abertas</dt>
          <dd className="text-2xl font-semibold">
            <Link href="/admin/denuncias" className="underline-offset-4 hover:underline">
              {reports.count ?? 0}
            </Link>
          </dd>
        </div>
      </dl>
      <p>
        Para publicar uma temporada: crie o nível e as categorias, depois a temporada, os episódios (colando o link do
        YouTube), o vocabulário e o quiz de cada episódio e o banco de questões da prova.{" "}
        <Link href="/admin/temporadas" className="underline">
          Ir para as temporadas
        </Link>
      </p>
    </main>
  );
}
