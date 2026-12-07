import { z } from "zod";
import { youtubeVideoId } from "./youtube";

// Validação dos formulários do painel. Os limites repetem os checks das tabelas, para o erro sair em
// PT-BR antes de chegar ao banco; o banco confere de novo.

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** "Vida diária & Viagem" -> "vida-diaria-viagem". */
export const slugify = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const required = (label: string, max: number) =>
  z.string().trim().min(1, { error: `Informe ${label}.` }).max(max, { error: `Use no máximo ${max} caracteres em ${label}.` });

const integer = (label: string, min: number, max: number) =>
  z.coerce
    .number({ error: `${label}: informe um número.` })
    .int({ error: `${label}: use um número inteiro.` })
    .min(min, { error: `${label}: o mínimo é ${min}.` })
    .max(max, { error: `${label}: o máximo é ${max}.` });

/** Segundos opcionais: campo vazio vira null. */
const seconds = (label: string) => z.union([z.literal("").transform(() => null), integer(label, 0, 86_400)]);

// Checkbox desmarcado não vai no formulário.
const checkbox = z.literal("on").optional().transform((value) => value === "on");

/** Uma por linha, sem linhas vazias. */
const lines = (value: string) =>
  value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

const options = z
  .string()
  .transform(lines)
  .pipe(
    z
      .array(z.string().max(200, { error: "Use no máximo 200 caracteres em cada opção." }))
      .min(2, { error: "Escreva de 2 a 6 opções, uma por linha." })
      .max(6, { error: "Escreva de 2 a 6 opções, uma por linha." }),
  );

// A opção certa é digitada a partir de 1 (como aparece para o admin) e guardada a partir de 0.
const correct = integer("Opção certa", 1, 6);
const correctExists = (q: { options: string[]; correct: number }) => q.correct <= q.options.length;
const CORRECT_ERROR = { error: "Opção certa: escolha o número de uma das opções.", path: ["correct"] };

export const levelSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9+]{0,5}$/, { error: "Código: use letras maiúsculas e números, como B1 ou C2+." }),
  position: integer("Ordem", 1, 1000),
});

export const categorySchema = z
  .object({
    name: required("o nome", 60),
    slug: z.string().trim().max(60, { error: "Use no máximo 60 caracteres no slug." }),
    featured: checkbox,
  })
  .transform((category) => ({ ...category, slug: category.slug || slugify(category.name) }))
  .refine((category) => SLUG.test(category.slug), { error: "Slug: use letras minúsculas, números e hífens.", path: ["slug"] });

/** IDs que chegam de fora (parâmetro de rota, argumento de Server Action) só seguem se forem UUID. */
export const isId = (value: unknown): value is string => z.uuid().safeParse(value).success;

/** A temporada nasce em rascunho só com o nível e o título; o resto vem com os padrões da tabela. */
export const newSeasonSchema = z.object({
  level_id: z.uuid({ error: "Escolha o nível." }),
  title: required("o título", 120),
});

export const seasonSchema = z.object({
  level_id: z.uuid({ error: "Escolha o nível." }),
  position: integer("Ordem", 1, 1000),
  title: required("o título", 120),
  description: z.string().trim().max(2000, { error: "Use no máximo 2000 caracteres na descrição." }),
  cover_url: z
    .union([
      z.literal(""),
      z
        .string()
        .trim()
        .max(500, { error: "Use no máximo 500 caracteres no link da capa." })
        // A CSP só libera imagens do i.ytimg.com (img-src): capa de outro domínio não apareceria para o aluno.
        .regex(/^https:\/\/i\.ytimg\.com\/\S+$/, { error: "Capa: use o link de uma miniatura do YouTube (https://i.ytimg.com/...)." }),
    ])
    .transform((url) => url || null),
  featured: checkbox,
  exam_pass_score: integer("Nota mínima", 1, 100),
  exam_question_count: integer("Questões na prova", 1, 100),
  exam_time_limit_minutes: integer("Tempo da prova", 5, 180),
  retake_cooldown_hours: integer("Espera entre tentativas", 0, 720),
  min_watched_pct: integer("Assistido para concluir", 1, 100),
  exam_eligibility_pct: integer("Episódios para liberar a prova", 0, 100),
});

/** Edição do episódio; o trecho precisa caber no vídeo (durationS vem do YouTube). */
export const episodeSchema = (durationS: number) =>
  z
    .object({
      title: required("o título", 160),
      position: integer("Ordem", 1, 1000),
      start_s: seconds("Início"),
      end_s: seconds("Fim"),
      status: z.enum(["draft", "published"]),
    })
    .refine((e) => e.end_s === null || (e.end_s > (e.start_s ?? 0) && e.end_s <= durationS), {
      error: `Fim: precisa ser depois do início e até o fim do vídeo (${durationS} s).`,
      path: ["end_s"],
    })
    .refine((e) => (e.start_s ?? 0) < durationS, { error: `Início: o vídeo tem ${durationS} s.`, path: ["start_s"] });

export const vocabularySchema = z.object({
  term: required("o termo", 80),
  definition_pt: required("a definição", 300),
  example: z.string().trim().max(300, { error: "Use no máximo 300 caracteres no exemplo." }),
});

export const quizQuestionSchema = z
  .object({ prompt: required("a pergunta", 500), options, correct })
  .refine(correctExists, CORRECT_ERROR)
  .transform((q) => ({ p_prompt: q.prompt, p_options: q.options, p_correct_option: q.correct - 1 }));

/** Opções guardadas em jsonb (lista de textos); o que não for texto fica de fora. */
export const jsonStrings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

/** Pergunta guardada nos campos da edição, como o admin digita: uma opção por linha, a certa contada de 1. */
export function quizQuestionValues(question: { prompt: string; options: unknown; quiz_answer_keys: { correct_option: number } | null }) {
  const key = question.quiz_answer_keys;
  return { prompt: question.prompt, options: jsonStrings(question.options).join("\n"), correct: key ? String(key.correct_option + 1) : "" };
}

const examPrompt = required("o enunciado", 1000);

/** Questão da prova ou do nivelamento: o tipo decide quais campos valem; os outros são ignorados. */
export const examQuestionSchema = z
  .discriminatedUnion("type", [
    z.object({ type: z.literal("mcq"), prompt: examPrompt, options, correct }),
    z.object({
      type: z.literal("listening"),
      prompt: examPrompt,
      options,
      correct,
      media: z.string().transform((link, ctx) => {
        const id = youtubeVideoId(link);
        // No addIssue a chave é `message` (a `error` é dos parâmetros do schema e aqui seria ignorada).
        if (!id) ctx.addIssue({ code: "custom", message: "Trecho: cole o link do vídeo do YouTube." });
        return id ?? "";
      }),
      media_start_s: integer("Início do trecho", 0, 86_400),
      media_end_s: integer("Fim do trecho", 1, 86_400),
    }),
    z.object({
      type: z.literal("cloze"),
      prompt: examPrompt,
      accepted: z
        .string()
        .transform(lines)
        .pipe(
          z
            .array(z.string().max(100, { error: "Use no máximo 100 caracteres em cada resposta." }))
            .min(1, { error: "Escreva as respostas aceitas, uma por linha." })
            .max(20, { error: "Use no máximo 20 respostas aceitas." }),
        ),
    }),
  ])
  .refine((q) => q.type === "cloze" || correctExists(q), CORRECT_ERROR)
  .refine((q) => q.type !== "listening" || q.media_end_s > q.media_start_s, {
    error: "Fim do trecho: precisa ser depois do início.",
    path: ["media_end_s"],
  })
  .transform((q) =>
    q.type === "cloze"
      ? { p_type: q.type, p_prompt: q.prompt, p_accepted_answers: q.accepted }
      : {
          p_type: q.type,
          p_prompt: q.prompt,
          p_options: q.options,
          p_correct_option: q.correct - 1,
          ...(q.type === "listening" && {
            p_media_video_id: q.media,
            p_media_start_s: q.media_start_s,
            p_media_end_s: q.media_end_s,
          }),
        },
  );

export const reportSchema = z.object({ status: z.enum(["resolved", "dismissed"]) });

const GENERIC_ERROR = "Não deu para salvar agora. Tente de novo.";

// Restrições de unicidade, pelo nome que o Postgres dá (tabela_coluna_key).
const UNIQUE_ERRORS: Record<string, string> = {
  levels_code_key: "Já existe um nível com esse código.",
  levels_position_key: "Já existe um nível nessa ordem.",
  categories_slug_key: "Já existe uma categoria com esse slug.",
  seasons_level_position_key: "Já existe uma temporada nessa ordem neste nível.",
  episodes_season_position_key: "Já existe um episódio nessa ordem nesta temporada.",
  vocabulary_episode_id_term_key: "Esse termo já está no vocabulário do episódio.",
};

// Chaves estrangeiras com "on delete restrict": o que impede apagar.
const FOREIGN_KEY_ERRORS: Record<string, string> = {
  seasons_level_id_fkey: "O nível tem temporadas: mova ou apague as temporadas antes.",
  certificates_level_id_fkey: "O nível já tem certificados emitidos e não pode ser apagado.",
};

// Códigos das exceções das funções do painel (migration admin).
const FUNCTION_ERRORS: Record<string, string> = {
  invalid_answer_key: "A opção certa precisa ser uma das opções.",
  question_not_found: "A questão não existe mais. Recarregue a página.",
  not_admin: "Só o admin pode fazer isso.",
};

/** Erro do PostgREST em PT-BR, pelo código do Postgres e pelo nome da restrição, sem mostrar detalhe interno. */
export function adminErrorMessage(error: { code?: string; message?: string }): string {
  const message = error.message ?? "";
  const constraint = /constraint "([^"]+)"/.exec(message)?.[1] ?? "";
  switch (error.code) {
    case "23505":
      return UNIQUE_ERRORS[constraint] ?? "Esse registro já existe.";
    case "23503":
      // Inserir ou editar apontando para um registro que outra aba apagou; o resto é apagar com filhos.
      if (message.startsWith("insert or update on table")) return "O registro ligado não existe mais. Recarregue a página.";
      return FOREIGN_KEY_ERRORS[constraint] ?? "Há registros ligados a este. Apague-os antes.";
    case "P0001":
      return FUNCTION_ERRORS[message] ?? GENERIC_ERROR;
    case "42501":
      return "Só o admin pode fazer isso.";
    default:
      return GENERIC_ERROR;
  }
}

export interface ChecklistItem {
  label: string;
  ok: boolean;
  detail: string;
}

/**
 * O que a temporada precisa para ser publicada: o aluno precisa ter o que assistir, o quiz de cada episódio
 * (sem ele, o episódio conclui só com o vídeo) e um banco de prova que dê para sortear (o start_exam exige
 * o dobro das questões da prova, contando só as válidas).
 */
export function publishChecklist(input: {
  publishedEpisodes: number;
  episodesWithoutQuiz: string[];
  bank: { valid: number; needed: number };
}): { items: ChecklistItem[]; ready: boolean } {
  const { publishedEpisodes, episodesWithoutQuiz, bank } = input;
  const items: ChecklistItem[] = [
    {
      label: "Pelo menos um episódio publicado",
      ok: publishedEpisodes > 0,
      detail: `${publishedEpisodes} ${publishedEpisodes === 1 ? "publicado" : "publicados"}`,
    },
    {
      label: "Quiz em todos os episódios publicados",
      ok: episodesWithoutQuiz.length === 0,
      detail: episodesWithoutQuiz.length ? `Falta em: ${episodesWithoutQuiz.join(", ")}` : "Completo",
    },
    {
      label: "Banco da prova com o dobro das questões da prova",
      ok: bank.valid >= bank.needed,
      detail: `${bank.valid} válidas de ${bank.needed}`,
    },
  ];
  return { items, ready: items.every((item) => item.ok) };
}

export type ExamQuestionType = "mcq" | "cloze" | "listening";

export const EXAM_TYPE_LABELS: Record<ExamQuestionType, string> = {
  mcq: "Múltipla escolha",
  cloze: "Lacuna",
  listening: "Listening",
};

/** Questão da prova ou do nivelamento como sai do banco, com o gabarito (só o admin lê os dois). */
export interface StoredExamQuestion {
  type: ExamQuestionType;
  prompt: string;
  options: unknown;
  media_video_id: string | null;
  media_start_s: number | null;
  media_end_s: number | null;
  exam_answer_keys: { correct_option: number | null; accepted_answers: readonly string[] | null } | null;
}

/** Campos do formulário da questão da prova, todos como texto. */
export interface ExamQuestionValues {
  type: string;
  prompt: string;
  options: string;
  correct: string;
  accepted: string;
  media: string;
  media_start_s: string;
  media_end_s: string;
}

/** Questão guardada nos campos da edição, como o admin digita (o trecho volta a ser um link do YouTube). */
export function examQuestionValues(question: StoredExamQuestion): ExamQuestionValues {
  const key = question.exam_answer_keys;
  return {
    type: question.type,
    prompt: question.prompt,
    options: jsonStrings(question.options).join("\n"),
    correct: typeof key?.correct_option === "number" ? String(key.correct_option + 1) : "",
    accepted: key?.accepted_answers?.join("\n") ?? "",
    media: question.media_video_id ? `https://youtu.be/${question.media_video_id}` : "",
    media_start_s: question.media_start_s?.toString() ?? "",
    media_end_s: question.media_end_s?.toString() ?? "",
  };
}

type ExamQuestionKey = Pick<StoredExamQuestion, "type" | "options" | "exam_answer_keys">;

/** Entra no sorteio pela regra do admin_exam_bank e do start_exam: lacuna com respostas aceitas; as outras com uma opção que existe. */
export function isValidExamQuestion(question: ExamQuestionKey): boolean {
  const key = question.exam_answer_keys;
  if (question.type === "cloze") return key?.accepted_answers != null;
  const correct = key?.correct_option;
  return typeof correct === "number" && Array.isArray(question.options) && correct < question.options.length;
}

/** Temporada publicada: subir as questões da prova sem o dobro de válidas no banco travaria o start_exam. */
export function examCountError(input: { current: number; next: number; valid: number }): string | null {
  const { current, next, valid } = input;
  if (next <= current || valid >= 2 * next) return null;
  return `A temporada está publicada e o banco tem ${valid} questões válidas: ${next} na prova pedem ${2 * next}.`;
}

/** Temporada publicada: apagar uma questão válida não pode deixar o sorteio sem questões. Inválida não conta. */
export function examDeleteError(question: ExamQuestionKey, bank: { valid: number; needed: number }): string | null {
  if (!isValidExamQuestion(question) || bank.valid - 1 >= bank.needed) return null;
  return `A temporada está publicada e o sorteio precisa de ${bank.needed} questões válidas: sem esta, ficariam ${bank.valid - 1}.`;
}

const OUT_OF_DRAW = "fica fora do sorteio";

/** A resposta certa para o admin conferir: o número e o texto da opção, ou as respostas aceitas da lacuna. */
export function examAnswerText(question: StoredExamQuestion): string {
  const key = question.exam_answer_keys;
  if (!key) return `sem gabarito (${OUT_OF_DRAW})`;
  if (question.type === "cloze") return key.accepted_answers?.join(" / ") ?? `sem gabarito (${OUT_OF_DRAW})`;
  const correct = key.correct_option;
  const option = correct === null ? undefined : jsonStrings(question.options)[correct];
  return correct === null || option === undefined ? `a opção certa não existe (${OUT_OF_DRAW})` : `${correct + 1}. ${option}`;
}

/** Motivos que o aluno escolhe ao denunciar um vídeo (check da tabela video_reports). */
export const REPORT_REASONS: Record<string, string> = {
  broken: "Não toca",
  private: "Ficou privado",
  removed: "Foi removido",
  other: "Outro motivo",
};
