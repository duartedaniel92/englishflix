import { must } from "./admin-data";
import { flashcardSchema, quizQuestionSchema, type Flashcard, type QuizQuestion } from "./practice-rules";
import type { createClient } from "./supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export interface EpisodeTasks {
  questions: QuizQuestion[];
  vocabulary: { id: string; term: string; definition_pt: string; example: string }[];
  quizScore: number | null;
  shadowingDone: boolean;
  writingText: string;
}

/** O que as abas do episódio mostram. O RLS deixa só o progresso do próprio aluno. Se o banco falhar, lança (error.tsx). */
export async function loadEpisodeTasks(supabase: Client, episodeId: string): Promise<EpisodeTasks> {
  const [questions, vocabulary, progress] = await Promise.all([
    supabase.from("quiz_questions").select("id, position, prompt, options").eq("episode_id", episodeId).order("position"),
    supabase.from("vocabulary").select("id, term, definition_pt, example").eq("episode_id", episodeId).order("term"),
    supabase.from("episode_progress").select("quiz_score, shadowing_done, writing_text").eq("episode_id", episodeId).maybeSingle(),
  ]);
  // Sem linha de progresso (nunca abriu o vídeo) não é erro: tudo ainda por fazer.
  if (progress.error) throw new Error(progress.error.message);
  return {
    questions: quizQuestionSchema.array().parse(must(questions)),
    vocabulary: must(vocabulary),
    quizScore: progress.data?.quiz_score ?? null,
    shadowingDone: progress.data?.shadowing_done ?? false,
    writingText: progress.data?.writing_text ?? "",
  };
}

/** Cartas da revisão de agora (até 20): as vencidas primeiro, depois as novas. */
export async function loadDueFlashcards(supabase: Client): Promise<Flashcard[]> {
  return flashcardSchema.array().parse(must(await supabase.rpc("due_flashcards")));
}
