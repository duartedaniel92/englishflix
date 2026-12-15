import type { NextRequest } from "next/server";
import { isId } from "@/lib/admin-rules";
import { getSession } from "@/lib/auth";
import { FORBIDDEN, INVALID_PROGRESS, isSameOrigin, NOT_AUTHENTICATED, progressError, progressSchema, type Failure } from "@/lib/player-rules";

const reply = ({ status, body }: Failure) => Response.json(body, { status });

/**
 * Salva onde o aluno parou. Rota, e não Server Action, porque ao fechar a página o player usa sendBeacon,
 * que só faz um POST simples (ADR 0006). O record_progress confere de novo se o episódio está liberado.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/episodios/[id]/progresso">) {
  if (!isSameOrigin(request.headers)) return reply(FORBIDDEN);
  const { id } = await ctx.params;
  // O sendBeacon manda text/plain: o corpo é lido como JSON qualquer que seja o tipo.
  const body: unknown = await request.json().catch(() => null);
  const input = progressSchema.safeParse(body);
  if (!isId(id) || !input.success) return reply(INVALID_PROGRESS);

  const session = await getSession();
  if (!session) return reply(NOT_AUTHENTICATED);
  const { data, error } = await session.supabase.rpc("record_progress", {
    p_episode_id: id,
    p_position_s: input.data.position_s,
    p_watched_pct: input.data.watched_pct,
  });
  if (error) return reply(progressError(error));
  return Response.json({ watched_pct: data.watched_pct, completed: data.completed_at !== null });
}
