import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Para onde cada link do e-mail leva. Sem parâmetro "next" na URL: não há como redirecionar para fora.
const AFTER = { email: "/", recovery: "/redefinir-senha" } as const;

export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  if (tokenHash && (type === "email" || type === "recovery")) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) redirect(AFTER[type]);
  }
  redirect("/entrar?link=invalido");
}
