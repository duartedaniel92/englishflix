import { z } from "zod";
import { isId } from "./admin-rules";

// Regras das tarefas do episódio (quiz, shadowing, escrita) e da revisão de flashcards, sem React nem Supabase.

/** Questão do quiz como o aluno a lê (quiz_questions; o gabarito fica em quiz_answer_keys). */
export const quizQuestionSchema = z.object({
  id: z.uuid(),
  position: z.number().int(),
  prompt: z.string(),
  options: z.array(z.string()).min(2).max(6),
});

export type QuizQuestion = z.infer<typeof quizQuestionSchema>;

/** Nome do rádio de cada questão: q-<id da questão>. */
export const QUIZ_FIELD = "q-";

/** Respostas do formulário para o submit_quiz. Campo ausente ou inválido fica de fora e o banco o conta como errado. */
export function quizAnswers(form: FormData): Record<string, number> {
  const answers: Record<string, number> = {};
  for (const [name, value] of form) {
    const id = name.slice(QUIZ_FIELD.length);
    if (name.startsWith(QUIZ_FIELD) && isId(id) && typeof value === "string" && /^[0-5]$/.test(value)) {
      answers[id] = Number(value);
    }
  }
  return answers;
}

/** Retorno do submit_quiz: a nota desta tentativa e a opção certa de cada questão. */
export const quizResultSchema = z.object({
  score: z.number().int().min(0).max(100),
  results: z.array(
    z.object({
      question_id: z.uuid(),
      correct: z.boolean(),
      correct_option: z.number().int().min(0),
    }),
  ),
});

export type QuizResult = z.infer<typeof quizResultSchema>;

/** O que conclui o episódio (private.complete_episode): o vídeo até o mínimo da temporada e, se houver, o quiz. */
export function completionSteps({
  minWatchedPct,
  watched,
  hasQuiz,
  quizDone,
}: {
  minWatchedPct: number;
  watched: boolean;
  hasQuiz: boolean;
  quizDone: boolean;
}): { label: string; done: boolean }[] {
  const steps = [{ label: `Assistir a ${minWatchedPct}% do vídeo`, done: watched }];
  if (hasQuiz) steps.push({ label: "Fazer o quiz", done: quizDone });
  return steps;
}

export const SHADOWING_STEPS: readonly string[] = [
  "Escolha um trecho curto, de uma ou duas frases.",
  "Ouça uma vez prestando atenção no ritmo e na entonação.",
  "Volte e fale junto com o vídeo, imitando a pronúncia.",
  "Repita até acompanhar sem travar.",
];

export const WRITING_CHECKLIST: readonly string[] = [
  "Escrevi pelo menos cinco frases em inglês.",
  "Usei palavras do vocabulário do episódio.",
  "Contei o que aconteceu com as minhas palavras.",
  "Reli o texto procurando erros de digitação.",
];

export const WRITING_MAX = 5000;
export const WRITING_TOO_LONG = "O texto vai até 5.000 caracteres.";

/** Texto da escrita. O navegador envia cada quebra como \r\n; volta a ser uma só para caber no que o maxLength aceitou. */
export const writingSchema = z
  .string()
  .transform((text) => text.replace(/\r\n?/g, "\n"))
  .pipe(z.string().max(WRITING_MAX));

/** Carta do due_flashcards. */
export const flashcardSchema = z.object({
  vocabulary_id: z.uuid(),
  term: z.string(),
  definition_pt: z.string(),
  example: z.string(),
  episode_title: z.string(),
  is_new: z.boolean(),
});

export type Flashcard = z.infer<typeof flashcardSchema>;

/** Botões da revisão; a nota vira a qualidade do SM-2 no banco (ADR 0007). */
export const GRADES = [
  { grade: 0, label: "Errei" },
  { grade: 1, label: "Difícil" },
  { grade: 2, label: "Bom" },
  { grade: 3, label: "Fácil" },
] as const;

export const gradeSchema = z.number().int().min(0).max(3);

/** Parte do retorno do review_flashcard que a tela usa. */
export const reviewResultSchema = z.object({
  interval_days: z.number().int().min(0),
  xp: z.number().int().min(0),
});

/** Quando a carta volta: intervalo 0 é o "Errei", que volta em 10 minutos. */
export function nextReviewLabel(days: number): string {
  if (days === 0) return "Volta em 10 minutos";
  if (days === 1) return "Volta amanhã";
  return `Volta em ${days} dias`;
}

export const REVIEW_INVALID = "Nota inválida. Recarregue a página.";

const EPISODE_LOCKED = "Esse episódio não está liberado para você.";

// Códigos das exceções do submit_quiz e do review_flashcard (migrations progress e practice).
const FUNCTION_ERRORS: Record<string, string> = {
  episode_unavailable: EPISODE_LOCKED,
  quiz_unavailable: "Este episódio ainda não tem quiz.",
  flashcard_unavailable: "Essa carta não está disponível. Recarregue a página.",
  invalid_grade: REVIEW_INVALID,
};

const GENERIC_ERROR = "Não deu para salvar. Tente de novo em instantes.";

/** Erro do PostgREST nas tarefas e na revisão, em PT-BR e sem detalhe interno. */
export function practiceErrorMessage(error: { code?: string; message?: string }): string {
  if (error.code === "P0001") return FUNCTION_ERRORS[error.message ?? ""] ?? GENERIC_ERROR;
  // RLS do episode_progress: shadowing e escrita só em episódio que o aluno pode estudar.
  if (error.code === "42501") return EPISODE_LOCKED;
  return GENERIC_ERROR;
}
