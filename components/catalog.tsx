import Link from "next/link";
import { useId, type ReactNode } from "react";
import { LinkPending } from "@/components/link-pending";
import { Thumbnail } from "@/components/thumbnail";
import type { ContinueTarget } from "@/lib/catalog-data";
import { ROW_LIMIT, SEASON_STATE_LABELS, type SeasonCardData } from "@/lib/catalog-rules";
import { formatDuration } from "@/lib/format";

/** Títulos fixos das fileiras da home, na ordem do plano; depois deles, uma fileira por categoria, com o nome dela. */
export const ROW_TITLES = {
  continueWatching: "Continuar assistindo",
  recommended: "Recomendado para o seu nível",
  featured: "Em destaque",
  launches: "Lançamentos",
  popular: "Mais populares",
  myList: "Minha lista",
} as const;

/** No Continuar assistindo, o card traz o episódio onde o aluno está e leva direto a ele. */
type CardSeason = SeasonCardData & { episode?: ContinueTarget | null };

function cardDetail({ episode, level_code, state }: CardSeason): string {
  if (episode) return `Ep. ${episode.number} · ${episode.position_s > 0 ? `Parou em ${formatDuration(episode.position_s)}` : "Começar"}`;
  return state === "unlocked" ? level_code : `${level_code} · ${SEASON_STATE_LABELS[state]}`;
}

/** Card da temporada: capa, título, nível e a marca de bloqueada ou concluída; leva ao detalhe (ou ao episódio). */
export function SeasonCard({ season }: { season: CardSeason }) {
  return (
    // Sem prefetch: cada card à vista custaria 3 leituras no banco só para trazer o título da página, que o clique busca de novo.
    // O contorno do foco fica por dentro: na fileira, o que passa da borda some na área de rolagem.
    <Link
      href={season.episode ? `/episodios/${season.episode.id}` : `/temporadas/${season.id}`}
      prefetch={false}
      className="relative grid gap-1.5 rounded-md focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
    >
      <Thumbnail src={season.cover} />
      <span className="line-clamp-2 text-sm font-medium">{season.title}</span>
      <span className="text-xs opacity-70">{cardDetail(season)}</span>
      <LinkPending />
    </Link>
  );
}

/**
 * Fileira com título que rola na horizontal dentro dela, sem levar a página para o lado: o min-w-0 impede
 * que, num grid ou flex, a seção cresça até a largura de todos os cards. Vazia, some, a não ser que venha
 * `empty` para mostrar no lugar dos cards.
 */
export function SeasonRow({ title, seasons, empty }: { title: string; seasons: CardSeason[]; empty?: ReactNode }) {
  const id = useId();
  if (!seasons.length && !empty) return null;
  return (
    <section aria-labelledby={id} className="min-w-0 space-y-3">
      <h2 id={id} className="text-xl font-semibold">
        {title}
      </h2>
      {seasons.length ? (
        <ul className="flex gap-3 overflow-x-auto pb-2">
          {seasons.slice(0, ROW_LIMIT).map((season) => (
            <li key={season.id} className="w-40 shrink-0">
              <SeasonCard season={season} />
            </li>
          ))}
        </ul>
      ) : (
        empty
      )}
    </section>
  );
}

/** Resultados da busca em grade: duas colunas no celular, mais nas telas largas. Vazia, mostra `empty`. */
export function SeasonGrid({ seasons, empty }: { seasons: SeasonCardData[]; empty?: ReactNode }) {
  if (!seasons.length) return empty ?? null;
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
      {seasons.map((season) => (
        <li key={season.id} className="min-w-0">
          <SeasonCard season={season} />
        </li>
      ))}
    </ul>
  );
}

/** Fileiras carregando: blocos cinza nas medidas dos cards, para a página não pular quando eles chegam. */
export function SeasonRowsSkeleton() {
  return (
    <div aria-busy="true" className="min-w-0 space-y-8 motion-safe:animate-pulse">
      <p className="sr-only">Carregando as temporadas...</p>
      {[0, 1, 2].map((row) => (
        <div key={row} className="space-y-3">
          <div className="h-7 w-48 rounded bg-muted" />
          <div className="flex gap-3 overflow-hidden">
            {[0, 1, 2, 3, 4, 5].map((card) => (
              <div key={card} className="w-40 shrink-0 space-y-1.5">
                <div className="aspect-video rounded-md bg-muted" />
                <div className="h-4 w-3/4 rounded bg-muted" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
