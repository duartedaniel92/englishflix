import Link from "next/link";
import { LinkPending } from "@/components/link-pending";
import { StartTrackButton } from "@/components/start-track-button";
import { Thumbnail } from "@/components/thumbnail";
import type { Season, SeasonProgress } from "@/lib/catalog-data";
import type { ExamStatus } from "@/lib/catalog-rules";
import { formatDateTime, formatDuration } from "@/lib/format";

/** Onde o aluno está na temporada e o próximo passo. Bloqueada, diz o que falta para abrir, nunca só um cadeado. */
export function SeasonStatus({ state, progress }: { state: Season["state"]; progress: SeasonProgress }) {
  const { done, next, previous } = progress;
  if (state === "completed") return <p>Temporada concluída.</p>;
  if (state === "unlocked") {
    return (
      <div className="grid gap-1">
        <p>
          Episódios concluídos: {done.completed} de {done.total}.
        </p>
        {next && (
          <Link
            href={`/episodios/${next.id}`}
            prefetch={false}
            className="relative mt-2 grid min-h-11 content-center justify-self-start rounded-md bg-primary px-4 font-medium text-primary-foreground wrap-anywhere"
          >
            {`${next.position_s > 0 ? "Continuar" : "Começar"}: ${next.title}`}
            <LinkPending />
          </Link>
        )}
      </div>
    );
  }
  // Sem anterior, é a primeira da trilha: quem a libera é o próprio aluno, ao começar.
  if (!previous) {
    return (
      <div className="grid gap-3">
        <p>A trilha começa por esta temporada.</p>
        <StartTrackButton label="Começar" />
      </div>
    );
  }
  return (
    <div className="grid gap-1">
      <p className="font-medium">Temporada bloqueada.</p>
      <p>
        Ela abre quando você passar na prova de{" "}
        {/* Sem prefetch, como no card da temporada. */}
        <Link href={`/temporadas/${previous.id}`} prefetch={false} className="relative underline">
          {previous.title}
          <LinkPending />
        </Link>
        .
      </p>
      <p>
        Episódios concluídos lá: {previous.completed} de {previous.total}.
      </p>
    </div>
  );
}

function examText(exam: Exclude<ExamStatus, { status: "passed" }>): string {
  switch (exam.status) {
    case "locked":
      return "Abre junto com a temporada.";
    case "cooldown":
      return `Nova tentativa a partir de ${formatDateTime(exam.until)}.`;
    case "not_eligible":
      return `Abre com ${exam.requiredPct}% dos episódios concluídos: ${exam.missing === 1 ? "falta 1" : `faltam ${exam.missing}`}.`;
    case "eligible":
      return "Liberada.";
  }
}

/** Card da prova, só com a situação (a prova em si é da Fase 7). Temporada concluída não a refaz: o card some. */
export function ExamCard({ exam, passScore }: { exam: ExamStatus; passScore: number }) {
  if (exam.status === "passed") return null;
  return (
    <section aria-labelledby="prova" className="grid gap-1 rounded-md border border-border p-4">
      <h2 id="prova" className="text-xl font-semibold">
        Prova
      </h2>
      <p>{examText(exam)}</p>
      <p className="text-sm opacity-70">Nota mínima: {passScore}%.</p>
    </section>
  );
}

/** Episódios da temporada, com o crédito do canal. Abrem o player quando a temporada está liberada e o vídeo no ar. */
export function EpisodeList({ episodes, playable }: { episodes: SeasonProgress["episodes"]; playable: boolean }) {
  return (
    <section aria-labelledby="episodios" className="grid min-w-0 gap-4">
      <h2 id="episodios" className="text-xl font-semibold">
        Episódios
      </h2>
      {episodes.length ? (
        <ol className="grid gap-4">
          {episodes.map((episode, index) => {
            const stopped = episode.position_s > 0 && `Parou em ${formatDuration(episode.position_s)}`;
            const marks = [episode.completed ? "Concluído" : stopped, episode.is_broken && "Vídeo indisponível"].filter(Boolean);
            return (
              <li key={episode.id} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
                <Thumbnail src={episode.thumbnail_url} />
                <div className="grid content-start gap-1">
                  {/* Pela lista, e não pelo position: rascunho escondido deixaria um buraco na conta. */}
                  {playable && !episode.is_broken ? (
                    <Link href={`/episodios/${episode.id}`} prefetch={false} className="relative flex min-h-11 items-center font-medium underline wrap-anywhere">
                      {`${index + 1}. ${episode.title}`}
                      <LinkPending />
                    </Link>
                  ) : (
                    <p className="font-medium wrap-anywhere">{`${index + 1}. ${episode.title}`}</p>
                  )}
                  <p className="text-sm opacity-70">
                    <a href={episode.channel_url} target="_blank" rel="noopener noreferrer" className="underline">
                      {episode.channel_name}
                    </a>{" "}
                    · {formatDuration(episode.clip_s)}
                  </p>
                  {marks.length > 0 && <p className="text-sm">{marks.join(" · ")}</p>}
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        // O painel deixa voltar episódio para rascunho com a temporada no ar.
        <p>Nenhum episódio no ar agora. Volte em breve.</p>
      )}
    </section>
  );
}
