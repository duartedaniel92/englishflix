import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { publicEnv, serverSecretKey } from "@/lib/env";

/**
 * Supabase com a chave secreta: passa por cima do RLS. Só em código de servidor sem aluno (cron, verificação
 * pública do certificado), e só para o que a função pede; nunca com entrada do aluno sem validar.
 */
export function createAdminClient() {
  return createClient<Database>(publicEnv().NEXT_PUBLIC_SUPABASE_URL, serverSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
