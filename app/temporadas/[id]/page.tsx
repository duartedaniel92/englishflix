import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MyListButton } from "@/components/my-list-button";
import { EpisodeList, ExamCard, SeasonStatus } from "@/components/season-progress";
import { Thumbnail } from "@/components/thumbnail";
import { requireSession } from "@/lib/auth";
import { loadSeason, loadSeasonProgress, type Season } from "@/lib/catalog-data";

type Props = PageProps<"/temporadas/[id]">;

/** A temporada do endereço. Rascunho, id errado ou apagada: 404, como página que não existe. */
async function getSeason({ params }: Props): Promise<Season> {
  const { supabase } = await requireSession();
  const { id } = await params;
  const season = await loadSeason(supabase, id);
  if (!season) notFound();
  return season;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { title } = await getSeason(props);
  return { title: `${title} — EnglishFlix` };
}

// Sem loading.tsx: ele começaria a resposta com 200 antes de saber se a temporada existe, e o 404 se perderia.
export default async function SeasonPage(props: Props) {
  const season = await getSeason(props);
  return (
    <main className="mx-auto grid w-full max-w-5xl content-start gap-8 px-4 py-6 sm:px-6">
      <div className="grid gap-2">
        <Link href="/" className="-mx-2.5 justify-self-start px-2.5 py-3 text-sm underline">
          Início
        </Link>
        <div className="grid gap-6 sm:grid-cols-[20rem_minmax(0,1fr)]">
          <Thumbnail src={season.cover} eager />
          <div className="grid content-start gap-4">
            <div>
              <p className="text-sm opacity-70">{season.level_code}</p>
              <h1 className="text-3xl font-semibold tracking-tight wrap-anywhere">{season.title}</h1>
            </div>
            {season.description && <p className="whitespace-pre-line wrap-anywhere">{season.description}</p>}
            <MyListButton seasonId={season.id} saved={season.saved} />
          </div>
        </div>
      </div>
      <Suspense fallback={<ProgressSkeleton />}>
        <Progress season={season} />
      </Suspense>
    </main>
  );
}

async function Progress({ season }: { season: Season }) {
  const { supabase } = await requireSession();
  const progress = await loadSeasonProgress(supabase, season);
  return (
    <>
      <SeasonStatus state={season.state} progress={progress} />
      <ExamCard exam={progress.exam} passScore={season.exam_pass_score} />
      <EpisodeList episodes={progress.episodes} playable={season.state !== "locked"} />
    </>
  );
}

function ProgressSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4 motion-safe:animate-pulse">
      <p className="sr-only">Carregando os episódios...</p>
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className="h-16 rounded-md bg-muted" />
      ))}
    </div>
  );
}
