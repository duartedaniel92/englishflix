import { notFound } from "next/navigation";
import { z } from "zod";
import { publishChecklist } from "./admin-rules";
import type { createClient } from "./supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;
// A resposta do Supabase é uma união (sucesso ou falha): o tipo do dado sai direto do campo `data`.
type Response = { data: unknown; error: { message: string } | null };

/** Dados de uma leitura do painel. Se o banco falhar, lança: a página cai no error.tsx, com "tentar de novo". */
export function must<R extends Response>(result: R): NonNullable<R["data"]> {
  if (result.error) throw new Error(result.error.message);
  const { data } = result;
  if (data === null || data === undefined) throw new Error("Leitura sem dados.");
  return data;
}

/** Um registro pelo ID (com maybeSingle): sem ele, a página responde 404; se o banco falhar, lança. */
export function found<R extends Response>(result: R): NonNullable<R["data"]> {
  if (result.error) throw new Error(result.error.message);
  const { data } = result;
  if (data === null || data === undefined) notFound();
  return data;
}

/** Colunas da questão da prova ou do nivelamento com o gabarito, para as listas do painel. */
export const EXAM_QUESTION_COLUMNS =
  "id, type, prompt, options, media_video_id, media_start_s, media_end_s, placement_level_id, exam_answer_keys(correct_option, accepted_answers)";

const examBank = z.object({ total: z.number(), valid: z.number(), needed: z.number() });

/** Contagem do banco da prova da temporada (admin_exam_bank): total, válidas e quantas o sorteio exige. */
export async function loadExamBank(supabase: Client, seasonId: string) {
  return examBank.parse(must(await supabase.rpc("admin_exam_bank", { p_season_id: seasonId })));
}

/** Checklist de publicação da temporada, com os dados do banco (a regra está em publishChecklist). */
export async function loadChecklist(supabase: Client, seasonId: string) {
  const [episodes, bank] = await Promise.all([
    supabase.from("episodes").select("title, status, quiz_questions(quiz_answer_keys(question_id))").eq("season_id", seasonId).order("position"),
    loadExamBank(supabase, seasonId),
  ]);
  const published = must(episodes).filter((episode) => episode.status === "published");
  // O submit_quiz só corrige pergunta com gabarito: sem nenhuma, o quiz fica indisponível e o episódio não conclui.
  const hasQuiz = (episode: (typeof published)[number]) => episode.quiz_questions.some((question) => question.quiz_answer_keys !== null);
  return publishChecklist({
    publishedEpisodes: published.length,
    episodesWithoutQuiz: published.filter((episode) => !hasQuiz(episode)).map((episode) => episode.title),
    bank,
  });
}
