import { cache } from "react";
import { z } from "zod";
import { must } from "./admin-data";
import { isId } from "./admin-rules";
import {
  continueEpisode,
  examStatus,
  previousSeason,
  ROW_LIMIT,
  seasonCardSchema,
  type EpisodeCount,
  type SeasonCardData,
} from "./catalog-rules";
import type { createClient } from "./supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

// Leituras do catálogo do aluno. Como no painel, se o banco falhar, lança: a página cai no error.tsx.

const cards = (rows: unknown) => z.array(seasonCardSchema).parse(rows);

/** Temporadas publicadas (a view não tem rascunho, nem para o admin), na ordem da trilha: nível, depois temporada. */
const trail = (supabase: Client) => supabase.from("season_cards").select().order("level_position").order("position");

/** Fileiras que o banco devolve prontas e na ordem delas: o app só corta. */
export type SeasonList = "continue_watching" | "recommended_seasons" | "launch_seasons" | "popular_seasons" | "my_list_seasons";

export async function loadSeasonList(supabase: Client, list: SeasonList) {
  return cards(must(await supabase.rpc(list).limit(ROW_LIMIT)));
}

/**
 * O catálogo publicado inteiro, na ordem da trilha, e as categorias com temporada publicada, as em destaque
 * primeiro. Desta leitura só saem as fileiras de destaque e de categoria, os filtros da busca e se o aluno já começou.
 */
export async function loadCatalog(supabase: Client) {
  const [rows, categories] = await Promise.all([
    // shortcut: lê todas as temporadas publicadas; passar para uma consulta por fileira quando o catálogo tiver centenas.
    trail(supabase),
    supabase.from("categories").select("name, slug").order("featured", { ascending: false }).order("name"),
  ]);
  const seasons = cards(must(rows));
  return { seasons, categories: must(categories).filter(({ slug }) => seasons.some((season) => season.category_slugs.includes(slug))) };
}

/** Busca por texto, na ordem de relevância do search_seasons. */
export async function searchSeasons(supabase: Client, text: string) {
  return cards(must(await supabase.rpc("search_seasons", { p_query: text })));
}

/**
 * Temporada publicada, para o cabeçalho do detalhe: o card, a descrição, as regras da prova e se está na Minha
 * lista. Null (a página responde 404) para id malformado, temporada que não existe ou rascunho. O cache vale
 * por requisição: o título da aba e a página usam a mesma leitura.
 */
export const loadSeason = cache(async (supabase: Client, id: string) => {
  if (!isId(id)) return null;
  const [rows, settings, saved] = await Promise.all([
    supabase.from("season_cards").select().eq("id", id),
    supabase.from("seasons").select("description, exam_eligibility_pct, exam_pass_score, retake_cooldown_hours").eq("id", id),
    supabase.from("my_list").select("id").eq("season_id", id),
  ]);
  const season = cards(must(rows))[0];
  const config = must(settings)[0];
  return season && config ? { ...season, ...config, saved: must(saved).length > 0 } : null;
});

export type Season = NonNullable<Awaited<ReturnType<typeof loadSeason>>>;

/**
 * Episódios publicados das temporadas, na ordem, com o progresso de quem consulta (o RLS só devolve o dele).
 * `watched`: o vídeo já passou do mínimo da temporada (min_watched_pct), a primeira metade da conclusão.
 */
async function loadEpisodes(supabase: Client, seasonIds: string[]) {
  const rows = must(
    await supabase
      .from("episodes")
      .select(
        "id, season_id, title, position, youtube_video_id, duration_s, start_s, end_s, thumbnail_url, channel_name, channel_url, is_broken, seasons(min_watched_pct), episode_progress(completed_at, position_s, watched_pct, updated_at)",
      )
      .in("season_id", seasonIds)
      // O admin também lê rascunhos pelo RLS: o filtro deixa a lista (e a conta da prova) igual à do aluno.
      .eq("status", "published")
      .order("position"),
  );
  return rows.map(({ duration_s, seasons: { min_watched_pct }, episode_progress: [progress], ...episode }) => ({
    ...episode,
    // O trecho que o aluno assiste, a mesma conta do record_progress.
    clip_s: (episode.end_s ?? duration_s) - (episode.start_s ?? 0),
    position_s: progress?.position_s ?? 0,
    min_watched_pct,
    watched_pct: progress?.watched_pct ?? 0,
    watched: (progress?.watched_pct ?? 0) >= min_watched_pct,
    completed: Boolean(progress?.completed_at),
    updated_at: progress?.updated_at ?? null,
  }));
}

const count = (episodes: { completed: boolean }[]): EpisodeCount => ({
  completed: episodes.filter((episode) => episode.completed).length,
  total: episodes.length,
});

/** A temporada que libera esta (a anterior da trilha; a primeira não tem) e quanto o aluno fez nela. */
async function loadPrevious(supabase: Client, season: SeasonCardData) {
  // shortcut: lê a trilha inteira para achar a anterior; passar para um filtro no banco quando o catálogo tiver centenas.
  const previous = previousSeason(cards(must(await trail(supabase))), season);
  return previous && { ...previous, ...count(await loadEpisodes(supabase, [previous.id])) };
}

/** O que o aluno fez na temporada: os episódios, o episódio para continuar, o card da prova e, se bloqueada, a que a libera. */
export async function loadSeasonProgress(supabase: Client, season: Season) {
  const [episodes, failed, previous] = await Promise.all([
    loadEpisodes(supabase, [season.id]),
    // A última reprovação: a espera para tentar de novo conta dela.
    supabase.from("exam_attempts").select("submitted_at").eq("season_id", season.id).eq("passed", false).order("submitted_at", { ascending: false }).limit(1),
    season.state === "locked" ? loadPrevious(supabase, season) : null,
  ]);
  const done = count(episodes);
  return {
    episodes,
    done,
    next: continueEpisode(episodes),
    previous,
    exam: examStatus({
      state: season.state,
      eligibilityPct: season.exam_eligibility_pct,
      cooldownHours: season.retake_cooldown_hours,
      episodes: done,
      lastFailedAt: must(failed)[0]?.submitted_at ?? null,
      now: new Date(),
    }),
  };
}

export type SeasonProgress = Awaited<ReturnType<typeof loadSeasonProgress>>;

/**
 * Episódio publicado de temporada publicada, para a página do player: a temporada (com o estado de quem
 * consulta), o episódio com o progresso, o número dele na lista, quantos são e o seguinte que dá para assistir.
 * Null (a página responde 404) para id malformado, rascunho ou episódio que não existe. O cache vale por
 * requisição: o título da aba e a página usam a mesma leitura.
 */
export const loadEpisode = cache(async (supabase: Client, id: string) => {
  if (!isId(id)) return null;
  const found = must(await supabase.from("episodes").select("season_id").eq("id", id).eq("status", "published"))[0];
  if (!found) return null;
  const [season, episodes] = await Promise.all([loadSeason(supabase, found.season_id), loadEpisodes(supabase, [found.season_id])]);
  // Pela lista, como na página da temporada: rascunho escondido não deixa buraco na conta.
  const index = episodes.findIndex((episode) => episode.id === id);
  const episode = episodes[index];
  if (!season || !episode) return null;
  return {
    season,
    episode,
    number: index + 1,
    total: episodes.length,
    next: episodes.slice(index + 1).find((other) => !other.is_broken) ?? null,
  };
});

export type EpisodeView = NonNullable<Awaited<ReturnType<typeof loadEpisode>>>;

/** Episódio do card do Continuar assistindo: o número na lista publicada da temporada e onde o aluno parou. */
export interface ContinueTarget {
  id: string;
  number: number;
  title: string;
  position_s: number;
}

/**
 * Fileira do Continuar assistindo com o episódio de cada temporada, para o card levar direto a ele. Uma leitura de
 * episódios para a fileira inteira, não uma por card.
 */
export async function loadContinueWatching(supabase: Client) {
  const seasons = await loadSeasonList(supabase, "continue_watching");
  const episodes = seasons.length ? await loadEpisodes(supabase, seasons.map(({ id }) => id)) : [];
  return seasons.map((season) => {
    const own = episodes.filter((episode) => episode.season_id === season.id);
    const target = continueEpisode(own);
    const episode: ContinueTarget | null = target && { id: target.id, number: own.indexOf(target) + 1, title: target.title, position_s: target.position_s };
    return { ...season, episode };
  });
}
