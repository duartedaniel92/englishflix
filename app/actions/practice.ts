"use server";

import { revalidatePath } from "next/cache";
import { isId } from "@/lib/admin-rules";
import { getSession } from "@/lib/auth";
import { EPISODE_UNAVAILABLE, NOT_AUTHENTICATED } from "@/lib/player-rules";
import {
  gradeSchema,
  nextReviewLabel,
  practiceErrorMessage,
  quizAnswers,
  quizResultSchema,
  REVIEW_INVALID,
  reviewResultSchema,
  WRITING_TOO_LONG,
  writingSchema,
  type QuizResult,
} from "@/lib/practice-rules";
import { rateLimited } from "@/lib/rate-limit";

// As tarefas usam getSession, sem redirect: com a sessão vencida, a tela avisa e as respostas e o texto ficam.
type Session = NonNullable<Awaited<ReturnType<typeof getSession>>>;

/** answers volta sempre: o React limpa os rádios depois do envio, e eles voltam marcados pelo defaultChecked. */
export type QuizState = { message?: string; result?: QuizResult; answers?: Record<string, number> } | undefined;
export type TaskState = { message?: string; done?: boolean } | undefined;
/** saved é o texto gravado: o "Texto salvo." some quando o aluno muda o texto depois de salvar. */
export type WritingState = { message?: string; saved?: string } | undefined;
export type ReviewResult = { message?: string; label?: string };

const SESSION_EXPIRED = NOT_AUTHENTICATED.body.message;

/** Quiz do episódio: o banco corrige, guarda a melhor nota e conclui o episódio se o vídeo já foi visto. */
export async function submitQuiz(episodeId: string, _: QuizState, formData: FormData): Promise<QuizState> {
  const answers = quizAnswers(formData);
  if (!isId(episodeId)) return { message: EPISODE_UNAVAILABLE, answers };
  const session = await getSession();
  if (!session) return { message: SESSION_EXPIRED, answers };

  const { data, error } = await session.supabase.rpc("submit_quiz", { p_episode_id: episodeId, p_answers: answers });
  if (error) return { message: practiceErrorMessage(error), answers };
  const result = quizResultSchema.safeParse(data);
  if (!result.success) return { message: practiceErrorMessage({}), answers };
  revalidatePath(`/episodios/${episodeId}`);
  return { result: result.data, answers };
}

/** Grava as tarefas livres: o aluno não tem update no episode_id, então o upsert com merge falharia. Cria a linha se faltar e atualiza. */
async function saveTasks(supabase: Session["supabase"], episodeId: string, fields: { shadowing_done: true } | { writing_text: string }) {
  const created = await supabase
    .from("episode_progress")
    .upsert({ episode_id: episodeId }, { onConflict: "user_id,episode_id", ignoreDuplicates: true });
  if (created.error) return practiceErrorMessage(created.error);
  const { error } = await supabase.from("episode_progress").update(fields).eq("episode_id", episodeId);
  return error ? practiceErrorMessage(error) : undefined;
}

export async function markShadowing(episodeId: string): Promise<TaskState> {
  if (!isId(episodeId)) return { message: EPISODE_UNAVAILABLE };
  const session = await getSession();
  if (!session) return { message: SESSION_EXPIRED };

  const message = await saveTasks(session.supabase, episodeId, { shadowing_done: true });
  if (message) return { message };
  revalidatePath(`/episodios/${episodeId}`);
  return { done: true };
}

export async function saveWriting(episodeId: string, _: WritingState, formData: FormData): Promise<WritingState> {
  if (!isId(episodeId)) return { message: EPISODE_UNAVAILABLE };
  const parsed = writingSchema.safeParse(formData.get("text") ?? "");
  if (!parsed.success) return { message: WRITING_TOO_LONG };
  const session = await getSession();
  if (!session) return { message: SESSION_EXPIRED };
  const limited = await rateLimited("escrita");
  if (limited) return { message: limited };

  const message = await saveTasks(session.supabase, episodeId, { writing_text: parsed.data });
  if (message) return { message };
  revalidatePath(`/episodios/${episodeId}`);
  return { saved: parsed.data };
}

/** Revisão de uma carta: o banco aplica o SM-2, dá o XP do dia e diz quando ela volta. */
export async function reviewFlashcard(vocabularyId: string, grade: number): Promise<ReviewResult> {
  if (!isId(vocabularyId) || !gradeSchema.safeParse(grade).success) return { message: REVIEW_INVALID };
  const session = await getSession();
  if (!session) return { message: SESSION_EXPIRED };

  const { data, error } = await session.supabase.rpc("review_flashcard", { p_vocabulary_id: vocabularyId, p_grade: grade });
  if (error) return { message: practiceErrorMessage(error) };
  const result = reviewResultSchema.safeParse(data);
  if (!result.success) return { message: practiceErrorMessage({}) };
  return { label: nextReviewLabel(result.data.interval_days) };
}
