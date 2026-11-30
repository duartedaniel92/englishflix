import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/** Sessão com o JWT verificado, uma vez por requisição; null sem aluno logado. */
export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data ? { supabase, userId: data.claims.sub } : null;
});

export async function requireSession() {
  const session = await getSession();
  if (!session) redirect("/entrar");
  return session;
}
