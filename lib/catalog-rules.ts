import { z } from "zod";

// Regras do catálogo do aluno, sem Supabase: o que a tela mostra a partir do que o banco devolve. Onde a
// regra já existe numa função SQL (start_exam, unlock_next_season, record_progress), a conta é a mesma.

export type SeasonState = "locked" | "unlocked" | "completed";

export const SEASON_STATE_LABELS: Record<SeasonState, string> = {
  locked: "Bloqueada",
  unlocked: "Liberada",
  completed: "Concluída",
};

/**
 * Linha da view season_cards (só temporadas publicadas). O gerador de tipos dá toda coluna de view como
 * anulável; aqui elas voltam aos tipos reais, e uma linha sem id ou título é recusada.
 */
export const seasonCardSchema = z.object({
  id: z.uuid(),
  title: z.string().min(1),
  cover: z.string().nullable(),
  level_id: z.uuid(),
  level_code: z.string(),
  level_position: z.number().int(),
  position: z.number().int(),
  featured: z.boolean(),
  published_at: z.string(),
  category_slugs: z
    .array(z.string())
    .nullable()
    .transform((slugs) => slugs ?? []),
  // O estado é o de quem consulta; sem linha em user_season_state, a temporada está bloqueada.
  state: z
    .enum(["locked", "unlocked", "completed"])
    .nullable()
    .transform((state): SeasonState => state ?? "locked"),
});

export type SeasonCardData = z.infer<typeof seasonCardSchema>;

type TrailPosition = Pick<SeasonCardData, "level_position" | "position">;

const isBefore = (a: TrailPosition, b: TrailPosition) =>
  a.level_position < b.level_position || (a.level_position === b.level_position && a.position < b.position);

/**
 * A temporada que libera esta: a publicada logo antes na trilha (nível, depois ordem). O unlock_next_season
 * faz o caminho inverso, da aprovada para a próxima publicada. A primeira da trilha não tem anterior.
 */
export function previousSeason<T extends TrailPosition>(trail: readonly T[], season: TrailPosition): T | null {
  return trail.reduce<T | null>((found, other) => (isBefore(other, season) && (!found || isBefore(found, other)) ? other : found), null);
}

/** Episódios publicados de uma temporada: quantos o aluno concluiu e quantos são. */
export interface EpisodeCount {
  completed: number;
  total: number;
}

/** Estado da temporada no detalhe. Bloqueada diz qual a libera (a anterior da trilha) e quanto o aluno fez nela. */
export type SeasonStatus =
  | { state: "unlocked" | "completed" }
  | { state: "locked"; previous: (Pick<SeasonCardData, "id" | "title" | "state"> & EpisodeCount) | null };

/** Próximo episódio a assistir: o primeiro, pela ordem, ainda não concluído; null quando já fez todos. */
export function nextEpisode<T extends { position: number; completed: boolean }>(episodes: readonly T[]): T | null {
  return episodes.filter((episode) => !episode.completed).sort((a, b) => a.position - b.position)[0] ?? null;
}

export type ExamStatus =
  | { status: "locked" }
  | { status: "passed" }
  | { status: "cooldown"; until: Date }
  | { status: "not_eligible"; completed: number; total: number; requiredPct: number; missing: number }
  | { status: "eligible" };

const HOUR_MS = 3_600_000;

/**
 * Card da prova, nas checagens e na ordem do start_exam: temporada liberada, espera depois de reprovar e
 * episódios concluídos. O banco confere tudo de novo ao começar a prova; aqui é só o que a tela mostra.
 */
export function examStatus(input: {
  state: SeasonState;
  eligibilityPct: number;
  cooldownHours: number;
  episodes: EpisodeCount;
  /** submitted_at da última tentativa reprovada desta temporada. */
  lastFailedAt: string | null;
  now: Date;
}): ExamStatus {
  const { state, eligibilityPct, cooldownHours, episodes, lastFailedAt, now } = input;
  // O start_exam só aceita temporada liberada: concluída (pela prova ou pelo nivelamento) não refaz.
  if (state === "completed") return { status: "passed" };
  if (state === "locked") return { status: "locked" };
  if (lastFailedAt) {
    // Barra enquanto submitted_at > now() - horas: a espera acaba exatamente em submitted_at + horas.
    const until = new Date(Date.parse(lastFailedAt) + cooldownHours * HOUR_MS);
    if (now.getTime() < until.getTime()) return { status: "cooldown", until };
  }
  const { completed, total } = episodes;
  // A conta do banco, em inteiros: count(completed_at) * 100 < pct * count(*). Sem episódio publicado, libera.
  if (completed * 100 < eligibilityPct * total) {
    const needed = Math.ceil((eligibilityPct * total) / 100);
    return { status: "not_eligible", completed, total, requiredPct: eligibilityPct, missing: needed - completed };
  }
  return { status: "eligible" };
}

// Os formatos dos checks das tabelas levels e categories.
const LEVEL_CODE = /^[A-Z][A-Z0-9+]{0,5}$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export interface SearchFilters {
  q?: string;
  level?: string;
  category?: string;
}

const param = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() ?? "";

/** Parâmetros de /busca?q=&nivel=&categoria=. Nunca lança: o que não serve fica ausente, como se não viesse. */
export function parseSearchParams(params: Record<string, string | string[] | undefined>): SearchFilters {
  // Corta por caractere (code point), para não partir um emoji ao meio.
  const q = [...param(params.q)].slice(0, 100).join("");
  const level = param(params.nivel).toUpperCase();
  const category = param(params.categoria).toLowerCase();
  return {
    q: q || undefined,
    level: LEVEL_CODE.test(level) ? level : undefined,
    category: category.length <= 60 && SLUG.test(category) ? category : undefined,
  };
}

const GENERIC_ERROR = "Algo deu errado. Tente de novo em instantes.";

// Códigos das exceções do start_track (migration progress).
const FUNCTION_ERRORS: Record<string, string> = {
  not_authenticated: "Sua sessão expirou. Entre de novo.",
  track_unavailable: "Ainda não há temporada publicada para começar. Volte em breve.",
};

/** Erro do PostgREST nas ações do catálogo, em PT-BR e sem detalhe interno. */
export function catalogErrorMessage(error: { code?: string; message?: string }): string {
  if (error.code === "P0001") return FUNCTION_ERRORS[error.message ?? ""] ?? GENERIC_ERROR;
  // RLS da my_list: só entra temporada visível (publicada); rascunho ou apagada é recusada.
  if (error.code === "42501") return "Essa temporada não está disponível.";
  return GENERIC_ERROR;
}
