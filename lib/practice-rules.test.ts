import { describe, expect, it } from "vitest";
import {
  completionSteps,
  flashcardSchema,
  gradeSchema,
  nextReviewLabel,
  practiceErrorMessage,
  quizAnswers,
  quizResultSchema,
  REVIEW_INVALID,
  WRITING_MAX,
  writingSchema,
} from "./practice-rules";

const A = "3f1c2a4e-5b6d-4c7e-8f90-1a2b3c4d5e6f";
const B = "9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d";
const C = "0b1c2d3e-4f50-4a6b-8c7d-8e9f0a1b2c3d";

describe("quiz do episódio", () => {
  it("lê só os campos q-<uuid> com uma opção de 0 a 5", () => {
    const form = new FormData();
    form.set(`q-${A}`, "1");
    form.set(`q-${B}`, "5");
    form.set(`q-${C}`, "6");
    form.set("q-nao-e-uuid", "1");
    form.set("outro", "2");
    for (const [index, value] of ["abc", "1.5", "-1", " 2"].entries()) {
      form.set(`q-${C.slice(0, -1)}${index}`, value);
    }

    expect(quizAnswers(form)).toEqual({ [A]: 1, [B]: 5 });
    // Questão sem resposta fica de fora: o banco a conta como errada.
    expect(quizAnswers(new FormData())).toEqual({});
  });

  it("lê o resultado do submit_quiz", () => {
    const sent = {
      score: 50,
      results: [
        { question_id: A, correct: true, correct_option: 0 },
        { question_id: B, correct: false, correct_option: 2 },
      ],
    };

    expect(quizResultSchema.parse(sent)).toEqual(sent);
    expect(quizResultSchema.safeParse({ score: 101, results: [] }).success).toBe(false);
  });

  it("o que falta para concluir: vídeo e quiz, ou só o vídeo sem quiz", () => {
    expect(completionSteps({ minWatchedPct: 90, watched: false, hasQuiz: true, quizDone: true })).toEqual([
      { label: "Assistir a 90% do vídeo", done: false },
      { label: "Fazer o quiz", done: true },
    ]);
    // Episódio publicado sem quiz não trava o aluno: só o vídeo conta.
    expect(completionSteps({ minWatchedPct: 80, watched: true, hasQuiz: false, quizDone: false })).toEqual([
      { label: "Assistir a 80% do vídeo", done: true },
    ]);
  });
});

describe("escrita", () => {
  it("a quebra de linha do formulário conta como uma", () => {
    // O navegador manda \r\n: 7.500 caracteres no envio para os 5.000 que a caixa de texto aceitou.
    expect(writingSchema.parse("a\r\n".repeat(2500))).toBe("a\n".repeat(2500));
    expect(writingSchema.parse("one\rtwo")).toBe("one\ntwo");
    expect(writingSchema.parse("")).toBe("");
    expect(writingSchema.safeParse("a".repeat(WRITING_MAX + 1)).success).toBe(false);
  });
});

describe("flashcards", () => {
  it("nota do flashcard de 0 a 3", () => {
    for (const grade of [0, 1, 2, 3]) expect(gradeSchema.safeParse(grade).success).toBe(true);
    for (const grade of [4, -1, 1.5]) expect(gradeSchema.safeParse(grade).success).toBe(false);
  });

  it("lê o baralho do due_flashcards", () => {
    const card = {
      vocabulary_id: A,
      term: "catch up",
      definition_pt: "pôr a conversa em dia",
      example: "Let's catch up soon.",
      episode_title: "Small talk",
      is_new: true,
    };

    expect(flashcardSchema.array().parse([card])).toEqual([card]);
    expect(flashcardSchema.safeParse({ ...card, vocabulary_id: "x" }).success).toBe(false);
  });

  it("quando a carta volta", () => {
    expect(nextReviewLabel(0)).toBe("Volta em 10 minutos");
    expect(nextReviewLabel(1)).toBe("Volta amanhã");
    expect(nextReviewLabel(6)).toBe("Volta em 6 dias");
  });
});

describe("erros", () => {
  it("erros do banco em PT-BR", () => {
    const locked = "Esse episódio não está liberado para você.";
    expect(practiceErrorMessage({ code: "P0001", message: "episode_unavailable" })).toBe(locked);
    // O RLS barra a escrita em episódio que o aluno não pode estudar.
    expect(practiceErrorMessage({ code: "42501", message: "new row violates row-level security policy" })).toBe(locked);
    expect(practiceErrorMessage({ code: "P0001", message: "quiz_unavailable" })).toBe("Este episódio ainda não tem quiz.");
    expect(practiceErrorMessage({ code: "P0001", message: "flashcard_unavailable" })).toBe("Essa carta não está disponível. Recarregue a página.");
    expect(practiceErrorMessage({ code: "P0001", message: "invalid_grade" })).toBe(REVIEW_INVALID);
    expect(practiceErrorMessage({ code: "XX000", message: "boom" })).toBe("Não deu para salvar. Tente de novo em instantes.");
  });
});
