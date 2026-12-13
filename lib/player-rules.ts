import { z } from "zod";

// Regras do player do episódio, sem React nem Supabase. Posição = segundos desde o começo do trecho
// (start_s ?? 0); trecho = (end_s ?? duration_s) - (start_s ?? 0), a mesma conta do record_progress.

/** Faltando isso ou menos para o fim, a retomada recomeça do início. */
export const RESTART_MARGIN_S = 10;
/** Enquanto toca, salva a cada 10 s. */
export const SAVE_EVERY_MS = 10_000;

export interface Clip {
  startS: number;
  clipS: number;
}

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

/** Tempo do player (segundos do vídeo inteiro) como posição inteira no trecho. */
export function clipPosition(videoTime: number, { startS, clipS }: Clip): number {
  return Number.isNaN(videoTime) ? 0 : clamp(Math.floor(videoTime - startS), clipS);
}

/** Onde o player volta: a posição salva, ou o início se ela já está no fim. */
export function resumePoint(positionS: number, clipS: number): number {
  const position = clamp(positionS, clipS);
  return clipS - position <= RESTART_MARGIN_S ? 0 : position;
}

/** Porcentagem assistida: o ponto mais longe sobre o trecho, com duas casas (a coluna é numeric(5,2)). */
export function watchedPct(furthestS: number, clipS: number): number {
  return Math.round(clamp(furthestS / clipS, 1) * 10_000) / 100;
}

/** Corpo de POST /episodios/[id]/progresso. */
export const progressSchema = z.object({
  position_s: z.number().int().min(0).max(86_400),
  watched_pct: z.number().min(0).max(100),
});

export type ProgressInput = z.infer<typeof progressSchema>;

/** Progresso guardado no aparelho até o servidor confirmar; `at` é o relógio do aparelho, em ms. */
export interface PendingProgress extends ProgressInput {
  at: number;
}

const pendingSchema = progressSchema.extend({ at: z.number().int().positive() });

export const pendingKey = (episodeId: string) => `englishflix:progresso:${episodeId}`;

/** O que estava no localStorage; qualquer coisa que não sirva vira null. */
export function parsePending(raw: string | null): PendingProgress | null {
  if (raw === null) return null;
  try {
    return pendingSchema.parse(JSON.parse(raw));
  } catch {
    return null;
  }
}

/**
 * Reenvia a fila só se ela for mais nova que o progresso do banco. Relógios diferentes no aparelho e no
 * servidor podem reenviar uma posição antiga; data ilegível conta como "sem progresso" e reenvia.
 */
export function shouldSendPending(pending: PendingProgress, serverUpdatedAt: string | null): boolean {
  const saved = serverUpdatedAt === null ? Number.NaN : Date.parse(serverUpdatedAt);
  return Number.isNaN(saved) || pending.at > saved;
}
