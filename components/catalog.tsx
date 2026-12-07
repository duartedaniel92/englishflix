import Image from "next/image";
import Link from "next/link";
import { useId, type ReactNode } from "react";
import { SEASON_STATE_LABELS, type SeasonCardData } from "@/lib/catalog-rules";

/** Títulos fixos das fileiras da home, na ordem do plano; depois deles, uma fileira por categoria, com o nome dela. */
export const ROW_TITLES = {
  continueWatching: "Continuar assistindo",
  recommended: "Recomendado para o seu nível",
  featured: "Em destaque",
  launches: "Lançamentos",
  popular: "Mais populares",
  myList: "Minha lista",
} as const;

/** Card da temporada: capa, título, nível e a marca de bloqueada ou concluída; leva ao detalhe. */
export function SeasonCard({ season }: { season: SeasonCardData }) {
  return (
    // O contorno do foco fica por dentro: na fileira, o que passa da borda some na área de rolagem.
    <Link
      href={`/temporadas/${season.id}`}
      className="grid gap-1.5 rounded-md focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
    >
      {season.cover ? (
        // Decorativa: o título já está no texto do link, e o leitor de tela o leria duas vezes.
        <Image src={season.cover} alt="" width={320} height={180} unoptimized className="aspect-video w-full rounded-md object-cover" />
      ) : (
        <div className="aspect-video w-full rounded-md bg-muted" />
      )}
      <span className="line-clamp-2 text-sm font-medium">{season.title}</span>
      <span className="text-xs opacity-70">
        {season.level_code}
        {season.state !== "unlocked" && ` · ${SEASON_STATE_LABELS[season.state]}`}
      </span>
    </Link>
  );
}

/**
 * Fileira com título que rola na horizontal dentro dela, sem levar a página para o lado: o min-w-0 impede
 * que, num grid ou flex, a seção cresça até a largura de todos os cards. Vazia, some, a não ser que venha
 * `empty` para mostrar no lugar dos cards.
 */
export function SeasonRow({ title, seasons, empty }: { title: string; seasons: SeasonCardData[]; empty?: ReactNode }) {
  const id = useId();
  if (!seasons.length && !empty) return null;
  return (
    <section aria-labelledby={id} className="min-w-0 space-y-3">
      <h2 id={id} className="text-xl font-semibold">
        {title}
      </h2>
      {seasons.length ? (
        <ul className="flex gap-3 overflow-x-auto pb-2">
          {seasons.map((season) => (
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
