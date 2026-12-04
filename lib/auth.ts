import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/** Sessão com o JWT verificado, uma vez por requisição; null sem aluno logado. */
export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data) return null;
  // O papel vem do app_metadata, que só o servidor do Supabase grava (o user_metadata o aluno edita).
  return { supabase, userId: data.claims.sub, isAdmin: data.claims.app_metadata?.role === "admin" };
});

export async function requireSession() {
  const session = await getSession();
  if (!session) redirect("/entrar");
  return session;
}

/**
 * Painel: só o admin; os outros recebem 404, sem saber que o /admin existe. Chamar em toda página e ação
 * do painel, não só no layout (o layout não roda de novo a cada navegação). O RLS barra a escrita de novo.
 */
export async function requireAdmin() {
  const session = await getSession();
  if (!session?.isAdmin) notFound();
  return session;
}
