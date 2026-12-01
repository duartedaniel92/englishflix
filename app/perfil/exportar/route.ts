import { requireSession } from "@/lib/auth";

/** LGPD: baixa em JSON tudo o que o EnglishFlix guarda sobre o aluno. */
export async function GET() {
  const { supabase } = await requireSession();
  const { data, error } = await supabase.rpc("export_my_data");
  if (error) return new Response("Não deu para exportar agora. Tente de novo.", { status: 500 });
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="englishflix-meus-dados.json"',
      "Cache-Control": "no-store",
    },
  });
}
