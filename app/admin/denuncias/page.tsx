import type { Metadata } from "next";
import Link from "next/link";
import { closeReport, setEpisodeBroken } from "@/app/admin/actions";
import { AdminForm } from "@/components/admin-forms";
import { must } from "@/lib/admin-data";
import { requireAdmin } from "@/lib/auth";
import { REPORT_REASONS } from "@/lib/player-rules";

export const metadata: Metadata = { title: "Denúncias — Admin" };

const date = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(iso));

const COLUMNS = "id, reason, details, status, created_at, resolved_at, episode_id, episodes(title, is_broken, seasons(title))";

export default async function ReportsPage() {
  const { supabase } = await requireAdmin();
  // Abertas sem corte (um corte comum às duas listas escondia as abertas antigas atrás das fechadas).
  const [open, closed] = await Promise.all([
    supabase.from("video_reports").select(COLUMNS).eq("status", "open").order("created_at", { ascending: false }).then(must),
    supabase
      .from("video_reports")
      .select(COLUMNS)
      .neq("status", "open")
      .order("resolved_at", { ascending: false, nullsFirst: false })
      .limit(20)
      .then(must),
  ]);

  return (
    <main className="grid gap-10">
      <h1 className="text-3xl font-semibold tracking-tight">Denúncias</h1>

      <section className="grid gap-3" aria-labelledby="abertas">
        <h2 id="abertas" className="text-xl font-semibold">
          Abertas ({open.length})
        </h2>
        {open.length ? (
          <ul className="grid gap-3">
            {open.map((report) => {
              const episode = report.episodes;
              const title = episode?.title ?? "Episódio";
              return (
                <li key={report.id}>
                  <article aria-label={`Denúncia sobre ${title}`} className="grid gap-3 rounded-md border border-border p-3">
                    <div className="grid gap-1">
                      <Link href={`/admin/episodios/${report.episode_id}`} className="font-medium underline">
                        {title}
                      </Link>
                      <span className="text-sm opacity-70">
                        {episode?.seasons?.title} · {date(report.created_at)}
                      </span>
                      <span>
                        {REPORT_REASONS[report.reason] ?? report.reason}
                        {report.details && `: ${report.details}`}
                      </span>
                      {episode?.is_broken && <span className="text-sm">O episódio está marcado como quebrado.</span>}
                    </div>
                    <div className="flex flex-wrap gap-3">
                      <AdminForm
                        action={setEpisodeBroken.bind(null, report.episode_id, !episode?.is_broken)}
                        label={`Marca de quebrado em ${title}`}
                        submit={episode?.is_broken ? "Tirar a marca de quebrado" : "Marcar episódio como quebrado"}
                      />
                      <AdminForm action={closeReport.bind(null, report.id, "resolved")} label={`Resolver a denúncia sobre ${title}`} submit="Resolver" />
                      <AdminForm action={closeReport.bind(null, report.id, "dismissed")} label={`Descartar a denúncia sobre ${title}`} submit="Descartar" />
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm opacity-70">Nenhuma denúncia aberta.</p>
        )}
      </section>

      {closed.length > 0 && (
        <section className="grid gap-3" aria-labelledby="fechadas">
          <h2 id="fechadas" className="text-xl font-semibold">
            Fechadas recentemente
          </h2>
          <ul className="grid gap-2 text-sm">
            {closed.map((report) => (
              <li key={report.id}>
                <Link href={`/admin/episodios/${report.episode_id}`} className="underline">
                  {report.episodes?.title ?? "Episódio"}
                </Link>{" "}
                · {REPORT_REASONS[report.reason] ?? report.reason} · {report.status === "resolved" ? "resolvida" : "descartada"}
                {report.resolved_at && ` em ${date(report.resolved_at)}`}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
