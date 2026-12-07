import { z } from "zod";
import { must } from "./admin-data";
import { isId } from "./admin-rules";
import {
  examStatus,
  nextEpisode,
  previousSeason,
  seasonCardSchema,
  type EpisodeCount,
  type SearchFilters,
  type SeasonStatus,
} from "./catalog-rules";
import type { createClient } from "./supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

// Leituras do catálogo do aluno. Como no painel, se o banco falhar, lança: a página cai no error.tsx.
// shortcut: limite fixo (20 por fileira, 30 na busca), sem "ver mais"; paginar quando uma lista passar disso.
const ROW_LIMIT = 20;
const SEARCH_LIMIT = 30;

const cards = (rows: unknown) => z.array(seasonCardSchema).parse(rows);

/** Temporadas publicadas (a view não tem rascunho, nem para o admin), na ordem da trilha: nível, depois temporada. */
const trail = (supabase: Client) => supabase.from("season_cards").select().order("level_position").order("position");

/** Fileiras que o banco devolve prontas e na ordem delas: o app só corta. */
export type SeasonList = "continue_watching" | "recommended_seasons" | "launch_seasons" | "popular_seasons" | "my_list_seasons";

export async function loadSeasonList(supabase: Client, list: SeasonList) {
  return cards(must(await supabase.rpc(list).limit(ROW_LIMIT)));
}

export async function loadFeaturedSeasons(supabase: Client) {
  return cards(must(await trail(supabase).eq("featured", true).limit(ROW_LIMIT)));
}

/** Fileira de uma categoria, na ordem da trilha. */
export async function loadCategorySeasons(supabase: Client, slug: string) {
  return cards(must(await trail(supabase).contains("category_slugs", [slug]).limit(ROW_LIMIT)));
}

/** Categorias com pelo menos uma temporada publicada (uma fileira para cada), as em destaque primeiro. */
export async function loadCategories(supabase: Client) {
  const [categories, seasons] = await Promise.all([
    supabase.from("categories").select("name, slug").order("featured", { ascending: false }).order("name"),
    // shortcut: lê as categorias de todas as temporadas publicadas; passar para uma função no banco quando o catálogo tiver centenas.
    supabase.from("season_cards").select("category_slugs"),
  ]);
  const used = new Set(must(seasons).flatMap((season) => season.category_slugs ?? []));
  return must(categories).filter((category) => used.has(category.slug));
}

/** Busca com texto (na ordem de relevância do search_seasons) ou navegação por nível e categoria (na ordem da trilha). */
export async function searchSeasons(supabase: Client, { q, level, category }: SearchFilters) {
  if (q) {
    let query = supabase.rpc("search_seasons", { p_query: q });
    if (level) query = query.eq("level_code", level);
    if (category) query = query.contains("category_slugs", [category]);
    return cards(must(await query.limit(SEARCH_LIMIT)));
  }
  let query = trail(supabase);
  if (level) query = query.eq("level_code", level);
  if (category) query = query.contains("category_slugs", [category]);
  return cards(must(await query.limit(SEARCH_LIMIT)));
}

/** Episódios publicados da temporada, na ordem, com o progresso de quem consulta (o RLS só devolve o dele). */
async function loadEpisodes(supabase: Client, seasonId: string) {
  const rows = must(
    await supabase
      .from("episodes")
      .select("id, title, position, duration_s, start_s, end_s, thumbnail_url, channel_name, is_broken, episode_progress(completed_at, watched_pct)")
      .eq("season_id", seasonId)
      // O admin também lê rascunhos pelo RLS: o filtro deixa a lista (e a conta da prova) igual à do aluno.
      .eq("status", "published")
      .order("position"),
  );
  return rows.map(({ duration_s, start_s, end_s, episode_progress, ...episode }) => ({
    ...episode,
    // O trecho que o aluno assiste, a mesma conta do record_progress.
    clip_s: (end_s ?? duration_s) - (start_s ?? 0),
    watched_pct: episode_progress[0]?.watched_pct ?? 0,
    completed: Boolean(episode_progress[0]?.completed_at),
  }));
}

const count = (episodes: { completed: boolean }[]): EpisodeCount => ({
  completed: episodes.filter((episode) => episode.completed).length,
  total: episodes.length,
});

/**
 * Detalhe da temporada: o card, a descrição, os episódios publicados com o progresso, o próximo a assistir,
 * se está na Minha lista, o estado (bloqueada diz qual a libera) e o card da prova. Devolve null (a página
 * responde 404) para id malformado, temporada que não existe ou rascunho.
 */
export async function loadSeasonDetail(supabase: Client, id: string) {
  if (!isId(id)) return null;
  const [seasons, settings, episodes, failed, saved] = await Promise.all([
    // shortcut: lê a trilha inteira para achar a anterior; passar para um filtro no banco quando o catálogo tiver centenas.
    trail(supabase),
    supabase.from("seasons").select("description, exam_eligibility_pct, retake_cooldown_hours").eq("id", id),
    loadEpisodes(supabase, id),
    // A última reprovação: a espera para tentar de novo conta dela.
    supabase.from("exam_attempts").select("submitted_at").eq("season_id", id).eq("passed", false).order("submitted_at", { ascending: false }).limit(1),
    supabase.from("my_list").select("id").eq("season_id", id),
  ]);
  const all = cards(must(seasons));
  const season = all.find((card) => card.id === id);
  const config = must(settings)[0];
  if (!season || !config) return null;

  const before = season.state === "locked" ? previousSeason(all, season) : null;
  const previous = before && { id: before.id, title: before.title, state: before.state, ...count(await loadEpisodes(supabase, before.id)) };
  const status: SeasonStatus = season.state === "locked" ? { state: "locked", previous } : { state: season.state };

  return {
    season: { ...season, description: config.description },
    episodes,
    nextEpisode: nextEpisode(episodes),
    saved: must(saved).length > 0,
    status,
    exam: examStatus({
      state: season.state,
      eligibilityPct: config.exam_eligibility_pct,
      cooldownHours: config.retake_cooldown_hours,
      episodes: count(episodes),
      lastFailedAt: must(failed)[0]?.submitted_at ?? null,
      now: new Date(),
    }),
  };
}

export type SeasonDetail = NonNullable<Awaited<ReturnType<typeof loadSeasonDetail>>>;
