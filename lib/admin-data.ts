import { z } from "zod";
import { publishChecklist } from "./admin-rules";
import type { createClient } from "./supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Dados de uma leitura do painel. Se o banco falhar, lança: a página cai no error.tsx, com "tentar de novo". */
export function must<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  if (result.data === null) throw new Error("Leitura sem dados.");
  return result.data;
}

const examBank = z.object({ total: z.number(), valid: z.number(), needed: z.number() });

/** Contagem do banco da prova da temporada (admin_exam_bank): total, válidas e quantas o sorteio exige. */
export async function loadExamBank(supabase: Client, seasonId: string) {
  return examBank.parse(must(await supabase.rpc("admin_exam_bank", { p_season_id: seasonId })));
}

/** Checklist de publicação da temporada, com os dados do banco (a regra está em publishChecklist). */
export async function loadChecklist(supabase: Client, seasonId: string) {
  const [episodes, bank] = await Promise.all([
    supabase.from("episodes").select("title, status, quiz_questions(count)").eq("season_id", seasonId).order("position"),
    loadExamBank(supabase, seasonId),
  ]);
  const published = must(episodes).filter((episode) => episode.status === "published");
  return publishChecklist({
    publishedEpisodes: published.length,
    episodesWithoutQuiz: published.filter((episode) => !episode.quiz_questions[0]?.count).map((episode) => episode.title),
    bank,
  });
}
