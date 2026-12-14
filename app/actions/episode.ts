"use server";

import { isId } from "@/lib/admin-rules";
import { requireSession } from "@/lib/auth";
import { EPISODE_UNAVAILABLE, REPORT_INVALID, reportErrorMessage, reportSchema } from "@/lib/player-rules";
import { rateLimited } from "@/lib/rate-limit";

export type ReportState = { message?: string; done?: boolean; values?: Record<string, string> } | undefined;

/** O aluno avisa que o vídeo do episódio não abre. O RLS só aceita episódio que ele vê, e um aviso aberto por vez. */
export async function reportVideo(episodeId: string, _: ReportState, formData: FormData): Promise<ReportState> {
  const { supabase } = await requireSession();
  // Voltam preenchidos depois de um erro (o React limpa o formulário a cada envio).
  const values = { reason: String(formData.get("reason") ?? ""), details: String(formData.get("details") ?? "") };
  if (!isId(episodeId)) return { message: EPISODE_UNAVAILABLE, values };
  const parsed = reportSchema.safeParse(values);
  if (!parsed.success) return { message: REPORT_INVALID, values };
  const limited = await rateLimited("denuncia");
  if (limited) return { message: limited, values };

  const { error } = await supabase.from("video_reports").insert({ episode_id: episodeId, ...parsed.data });
  if (error) return { message: reportErrorMessage(error), values };
  return { done: true };
}
