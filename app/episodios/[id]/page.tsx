import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EpisodePlayer } from "@/components/episode-player";
import { QuizForm, ShadowingTask } from "@/components/episode-tasks";
import { WritingForm } from "@/components/episode-writing";
import { LinkPending } from "@/components/link-pending";
import { ReportVideo } from "@/components/report-video";
import { Tabs } from "@/components/tabs";
import { requireSession } from "@/lib/auth";
import { loadEpisode, type EpisodeView } from "@/lib/catalog-data";
import { formatDuration } from "@/lib/format";
import { loadEpisodeTasks, type EpisodeTasks } from "@/lib/practice-data";
import { completionSteps } from "@/lib/practice-rules";

type Props = PageProps<"/episodios/[id]">;

/** O episódio do endereço. Rascunho, id errado ou temporada fora do ar: 404, como página que não existe. */
async function getEpisode({ params }: Props): Promise<EpisodeView> {
  const { supabase } = await requireSession();
  const { id } = await params;
  const found = await loadEpisode(supabase, id);
  if (!found) notFound();
  return found;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { episode } = await getEpisode(props);
  return { title: `${episode.title} — EnglishFlix` };
}

// Sem loading.tsx, como na temporada: ele começaria a resposta com 200 antes de saber se o episódio existe.
export default async function EpisodePage(props: Props) {
  const { season, episode, number, total, next } = await getEpisode(props);
  const locked = season.state === "locked";
  // Temporada bloqueada não mostra tarefas; o RLS também recusaria gravar nelas.
  const tasks = locked ? null : await loadEpisodeTasks((await requireSession()).supabase, episode.id);
  return (
    <main className="mx-auto grid w-full max-w-3xl content-start gap-6 px-4 py-6 sm:px-6">
      <div className="grid gap-1">
        <Link href={`/temporadas/${season.id}`} prefetch={false} className="relative -mx-2.5 justify-self-start px-2.5 py-3 text-sm underline wrap-anywhere">
          {season.title}
          <LinkPending />
        </Link>
        <p className="text-sm opacity-70">{`Episódio ${number} de ${total}`}</p>
        <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">{episode.title}</h1>
        {/* Crédito do canal, com link: o vídeo é dele (termos do YouTube). */}
        <p className="text-sm opacity-70">
          <a href={episode.channel_url} target="_blank" rel="noopener noreferrer" className="underline wrap-anywhere">
            {episode.channel_name}
          </a>{" "}
          · {formatDuration(episode.clip_s)}
        </p>
      </div>
      {locked ? (
        <div className="grid gap-1">
          <p>Este episódio é de uma temporada bloqueada.</p>
          <Link href={`/temporadas/${season.id}`} prefetch={false} className="relative -mx-2.5 justify-self-start px-2.5 py-3 underline">
            Ver o que falta
            <LinkPending />
          </Link>
        </div>
      ) : episode.is_broken ? (
        <p>Vídeo indisponível no YouTube. Já sabemos e estamos vendo.</p>
      ) : (
        // A key monta um player novo a cada episódio: a saída do anterior salva onde ele parou.
        <EpisodePlayer
          key={episode.id}
          episodeId={episode.id}
          videoId={episode.youtube_video_id}
          thumbnail={episode.thumbnail_url}
          startS={episode.start_s ?? 0}
          endS={episode.end_s}
          clipS={episode.clip_s}
          positionS={episode.position_s}
          serverUpdatedAt={episode.updated_at}
          minWatchedPct={episode.min_watched_pct}
          watched={episode.watched}
          completed={episode.completed}
        />
      )}
      {tasks && <EpisodeTabs episode={episode} tasks={tasks} />}
      {!locked && next && (
        <Link href={`/episodios/${next.id}`} prefetch={false} className="relative -mx-2.5 justify-self-start px-2.5 py-3 font-medium underline wrap-anywhere">
          {`Próximo: ${next.title}`}
          <LinkPending />
        </Link>
      )}
      {/* Vídeo já marcado como quebrado não precisa de aviso; temporada bloqueada nem mostra o vídeo. */}
      {!locked && !episode.is_broken && <ReportVideo key={episode.id} episodeId={episode.id} />}
    </main>
  );
}

const H2 = "text-lg font-semibold tracking-tight";

/** Abas abaixo do vídeo: o que conclui o episódio (vídeo e quiz), o shadowing, o vocabulário e a escrita. */
function EpisodeTabs({ episode, tasks }: { episode: EpisodeView["episode"]; tasks: EpisodeTasks }) {
  const steps = completionSteps({
    minWatchedPct: episode.min_watched_pct,
    watched: episode.watched,
    hasQuiz: tasks.questions.length > 0,
    quizDone: tasks.quizScore !== null,
  });
  return (
    <Tabs
      label="Tarefas do episódio"
      tabs={[
        {
          id: "tarefas",
          title: "Tarefas",
          content: (
            <>
              <section className="grid gap-2">
                <h2 className={H2}>Para concluir o episódio</h2>
                <ul className="grid list-disc gap-1 pl-5">
                  {steps.map((step) => (
                    <li key={step.label}>{`${step.label}: ${step.done ? "feito" : "falta"}`}</li>
                  ))}
                </ul>
              </section>
              <section className="grid gap-3">
                <h2 className={H2}>Quiz</h2>
                <QuizForm episodeId={episode.id} questions={tasks.questions} bestScore={tasks.quizScore} />
              </section>
              <section className="grid gap-3">
                <h2 className={H2}>Shadowing</h2>
                <ShadowingTask episodeId={episode.id} done={tasks.shadowingDone} />
              </section>
            </>
          ),
        },
        {
          id: "vocabulario",
          title: "Vocabulário",
          content: (
            <>
              {tasks.vocabulary.length === 0 ? (
                <p>Este episódio ainda não tem vocabulário.</p>
              ) : (
                <dl className="grid gap-4">
                  {tasks.vocabulary.map((word) => (
                    <div key={word.id} className="grid gap-0.5">
                      <dt lang="en" className="font-medium wrap-anywhere">
                        {word.term}
                      </dt>
                      <dd className="wrap-anywhere">{word.definition_pt}</dd>
                      {word.example && (
                        <dd lang="en" className="text-sm opacity-70 wrap-anywhere">
                          {word.example}
                        </dd>
                      )}
                    </div>
                  ))}
                </dl>
              )}
              {/* As palavras dos episódios começados viram cartas da revisão. */}
              <Link href="/revisao" prefetch={false} className="relative -mx-2.5 justify-self-start px-2.5 py-3 font-medium underline">
                Revisar flashcards
                <LinkPending />
              </Link>
            </>
          ),
        },
        { id: "escrita", title: "Escrita", content: <WritingForm episodeId={episode.id} text={tasks.writingText} /> },
      ]}
    />
  );
}
