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

/** Corpo de erro das rotas do app (prompt §6): código estável e mensagem em PT-BR, sem detalhe interno. */
export interface ApiError {
  code: string;
  message: string;
}

export interface Failure {
  status: number;
  body: ApiError;
}

const failure = (status: number, code: string, message: string): Failure => ({ status, body: { code, message } });

export const FORBIDDEN = failure(403, "forbidden", "Pedido recusado.");
export const INVALID_PROGRESS = failure(400, "invalid_progress", "Progresso inválido. Recarregue a página.");
export const NOT_AUTHENTICATED = failure(401, "not_authenticated", "Sua sessão expirou. Entre de novo.");

/**
 * O pedido saiu de uma página do próprio app (proteção contra CSRF da rota). Com `origin`, o host dele tem de
 * ser o desta resposta (na Vercel, o `x-forwarded-host`); sem `origin`, só vale o `sec-fetch-site` do navegador.
 */
export function isSameOrigin(headers: Headers): boolean {
  const origin = headers.get("origin");
  if (origin === null) return headers.get("sec-fetch-site") === "same-origin";
  try {
    return new URL(origin).host === (headers.get("x-forwarded-host") ?? headers.get("host"));
  } catch {
    return false;
  }
}

/** Erro do record_progress, para a resposta da rota. */
export function progressError(error: { code?: string; message?: string }): Failure {
  if (error.code === "P0001" && error.message === "episode_unavailable") {
    return failure(403, "episode_unavailable", "Esse episódio não está liberado para você.");
  }
  return failure(500, "unknown", "Não deu para salvar o progresso. Tente de novo em instantes.");
}

/** Depois de um erro, a fila do aparelho fica se der para tentar de novo (sessão, limite, servidor fora). */
export const keepPendingAfter = (status: number) => status === 401 || status === 429 || status >= 500;

/** Motivos que o aluno escolhe ao avisar que o vídeo não abre (check da tabela video_reports). */
export const REPORT_REASONS: Record<string, string> = {
  broken: "Não toca",
  private: "Ficou privado",
  removed: "Foi removido",
  other: "Outro motivo",
};

export const reportSchema = z.object({
  reason: z.enum(["broken", "private", "removed", "other"]),
  details: z.string().trim().max(500),
});

export const REPORT_INVALID = "Escolha o que aconteceu. Os detalhes vão até 500 caracteres.";
export const EPISODE_UNAVAILABLE = "Esse episódio não está disponível.";

/** Erro do insert em video_reports: um aviso aberto por aluno e episódio (23505); o RLS barra episódio que ele não vê (42501). */
export function reportErrorMessage(error: { code?: string }): string {
  if (error.code === "23505") return "Você já avisou sobre este vídeo. Estamos conferindo.";
  if (error.code === "42501") return EPISODE_UNAVAILABLE;
  return "Não deu para enviar o aviso. Tente de novo em instantes.";
}
