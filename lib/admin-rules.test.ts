import { describe, expect, it } from "vitest";
import {
  adminErrorMessage,
  categorySchema,
  episodeSchema,
  examAnswerText,
  examCountError,
  examDeleteError,
  examQuestionSchema,
  examQuestionValues,
  isId,
  isValidExamQuestion,
  jsonStrings,
  newSeasonSchema,
  publishChecklist,
  quizQuestionSchema,
  quizQuestionValues,
  seasonSchema,
  slugify,
} from "./admin-rules";

const message = (result: { success: boolean; error?: { issues: { message: string }[] } }) => result.error?.issues[0]?.message;

describe("categoria", () => {
  it("gera o slug do nome quando ele fica vazio, e recusa slug inválido", () => {
    expect(slugify("Vida diária & Viagem")).toBe("vida-diaria-viagem");
    expect(categorySchema.parse({ name: "Negócios", slug: "" })).toEqual({ name: "Negócios", slug: "negocios", featured: false });
    expect(categorySchema.parse({ name: "Viagem", slug: "", featured: "on" }).featured).toBe(true);
    expect(categorySchema.safeParse({ name: "X", slug: "Com Espaço" }).success).toBe(false);
  });

  it("recusa slug com mais de 60 caracteres", () => {
    expect(message(categorySchema.safeParse({ name: "X", slug: "a".repeat(61) }))).toBe("Use no máximo 60 caracteres no slug.");
    expect(categorySchema.safeParse({ name: "X", slug: "a".repeat(60) }).success).toBe(true);
  });
});

describe("temporada", () => {
  const base = {
    level_id: "6f1c2c1e-4a8b-4c8e-9a43-2f1f4f1b2a10",
    position: "1",
    title: "Daily Life",
    description: "",
    cover_url: "",
    exam_pass_score: "70",
    exam_question_count: "20",
    exam_time_limit_minutes: "30",
    retake_cooldown_hours: "24",
    min_watched_pct: "90",
    exam_eligibility_pct: "80",
  };

  it("converte números e deixa a capa vazia como null", () => {
    expect(seasonSchema.parse(base)).toMatchObject({ position: 1, cover_url: null, featured: false, exam_pass_score: 70 });
  });

  it("recusa capa sem https e nota fora de 1 a 100", () => {
    const onlyYoutube = "Capa: use o link de uma miniatura do YouTube (https://i.ytimg.com/...).";
    expect(message(seasonSchema.safeParse({ ...base, cover_url: "http://i.ytimg.com/vi/x/hqdefault.jpg" }))).toBe(onlyYoutube);
    // A CSP só libera imagens do i.ytimg.com: capa de outro domínio não apareceria para o aluno.
    expect(message(seasonSchema.safeParse({ ...base, cover_url: "https://example.com/a.jpg" }))).toBe(onlyYoutube);
    expect(seasonSchema.parse({ ...base, cover_url: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg" }).cover_url).toBe(
      "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
    );
    expect(message(seasonSchema.safeParse({ ...base, exam_pass_score: "0" }))).toBe("Nota mínima: o mínimo é 1.");
  });

  it("recusa link da capa com mais de 500 caracteres", () => {
    const long = `https://i.ytimg.com/${"a".repeat(481)}`;
    expect(message(seasonSchema.safeParse({ ...base, cover_url: long }))).toBe("Use no máximo 500 caracteres no link da capa.");
  });

  it("nova temporada pede só o nível e o título", () => {
    expect(newSeasonSchema.parse({ level_id: base.level_id, title: " Daily Life " })).toEqual({ level_id: base.level_id, title: "Daily Life" });
    expect(message(newSeasonSchema.safeParse({ level_id: "", title: "Daily Life" }))).toBe("Escolha o nível.");
    expect(message(newSeasonSchema.safeParse({ level_id: base.level_id, title: " " }))).toBe("Informe o título.");
  });
});

describe("identificador vindo do formulário", () => {
  it("aceita só UUID", () => {
    expect(isId("6f1c2c1e-4a8b-4c8e-9a43-2f1f4f1b2a10")).toBe(true);
    expect(isId("1 or 1=1")).toBe(false);
    expect(isId(null)).toBe(false);
  });
});

describe("episódio", () => {
  const episode = { title: "Aula 1", position: "1", start_s: "", end_s: "", status: "published" };

  it("aceita o vídeo inteiro ou um trecho que cabe nele", () => {
    expect(episodeSchema(600).parse(episode)).toMatchObject({ start_s: null, end_s: null });
    expect(episodeSchema(600).parse({ ...episode, start_s: "30", end_s: "600" })).toMatchObject({ start_s: 30, end_s: 600 });
  });

  it("recusa trecho invertido ou maior que o vídeo", () => {
    expect(episodeSchema(600).safeParse({ ...episode, start_s: "100", end_s: "90" }).success).toBe(false);
    expect(episodeSchema(600).safeParse({ ...episode, end_s: "601" }).success).toBe(false);
    expect(episodeSchema(600).safeParse({ ...episode, start_s: "600" }).success).toBe(false);
  });
});

describe("questões", () => {
  it("no quiz, lê uma opção por linha e guarda a certa a partir de 0", () => {
    expect(quizQuestionSchema.parse({ prompt: "Pick one", options: " a \n\n b\r\nc ", correct: "2" })).toEqual({
      p_prompt: "Pick one",
      p_options: ["a", "b", "c"],
      p_correct_option: 1,
    });
    expect(message(quizQuestionSchema.safeParse({ prompt: "P", options: "a\nb", correct: "3" }))).toBe(
      "Opção certa: escolha o número de uma das opções.",
    );
    expect(quizQuestionSchema.safeParse({ prompt: "P", options: "só uma", correct: "1" }).success).toBe(false);
  });

  it("na prova, o tipo decide os campos: lacuna com respostas aceitas, listening com trecho do vídeo", () => {
    const form = { prompt: "I ___ coffee", options: "", correct: "", accepted: "drink\nlike", media: "", media_start_s: "", media_end_s: "" };
    expect(examQuestionSchema.parse({ ...form, type: "cloze" })).toEqual({
      p_type: "cloze",
      p_prompt: "I ___ coffee",
      p_accepted_answers: ["drink", "like"],
    });
    expect(examQuestionSchema.safeParse({ ...form, type: "cloze", accepted: "" }).success).toBe(false);

    const listening = { ...form, type: "listening", options: "yes\nno", correct: "1", media: "https://youtu.be/dQw4w9WgXcQ", media_start_s: "10" };
    expect(examQuestionSchema.parse({ ...listening, media_end_s: "20" })).toMatchObject({
      p_type: "listening",
      p_correct_option: 0,
      p_media_video_id: "dQw4w9WgXcQ",
      p_media_start_s: 10,
      p_media_end_s: 20,
    });
    expect(examQuestionSchema.safeParse({ ...listening, media_end_s: "5" }).success).toBe(false);
    expect(message(examQuestionSchema.safeParse({ ...listening, media: "https://vimeo.com/1", media_end_s: "20" }))).toBe(
      "Trecho: cole o link do vídeo do YouTube.",
    );
  });
});

describe("erros do banco", () => {
  // Formato do PostgREST: o código do Postgres e a mensagem com o nome da restrição.
  const unique = (constraint: string) => ({ code: "23505", message: `duplicate key value violates unique constraint "${constraint}"` });

  it("diz qual valor repetiu, pela restrição", () => {
    expect(adminErrorMessage(unique("levels_code_key"))).toBe("Já existe um nível com esse código.");
    expect(adminErrorMessage(unique("seasons_level_position_key"))).toBe("Já existe uma temporada nessa ordem neste nível.");
    expect(adminErrorMessage(unique("episodes_season_position_key"))).toBe("Já existe um episódio nessa ordem nesta temporada.");
    expect(adminErrorMessage(unique("vocabulary_episode_id_term_key"))).toBe("Esse termo já está no vocabulário do episódio.");
    expect(adminErrorMessage(unique("outra_key"))).toBe("Esse registro já existe.");
  });

  it("explica por que um nível com temporadas não sai", () => {
    expect(
      adminErrorMessage({
        code: "23503",
        message: 'update or delete on table "levels" violates foreign key constraint "seasons_level_id_fkey" on table "seasons"',
      }),
    ).toBe("O nível tem temporadas: mova ou apague as temporadas antes.");
  });

  it("avisa quando o registro ligado foi apagado antes de salvar", () => {
    expect(
      adminErrorMessage({
        code: "23503",
        message: 'insert or update on table "seasons" violates foreign key constraint "seasons_level_id_fkey"',
      }),
    ).toBe("O registro ligado não existe mais. Recarregue a página.");
  });

  it("traduz os códigos das funções do painel e o RLS, e cai numa mensagem genérica no resto", () => {
    expect(adminErrorMessage({ code: "P0001", message: "invalid_answer_key" })).toBe("A opção certa precisa ser uma das opções.");
    expect(adminErrorMessage({ code: "P0001", message: "question_not_found" })).toBe("A questão não existe mais. Recarregue a página.");
    expect(adminErrorMessage({ code: "42501", message: "new row violates row-level security policy" })).toBe("Só o admin pode fazer isso.");
    expect(adminErrorMessage({ code: "08006", message: "connection failure" })).toBe("Não deu para salvar agora. Tente de novo.");
  });
});

describe("checklist de publicação", () => {
  const ready = { publishedEpisodes: 3, episodesWithoutQuiz: [], bank: { valid: 40, needed: 40 } };

  it("libera com episódio publicado, quiz em todos e banco com o dobro das questões", () => {
    expect(publishChecklist(ready).ready).toBe(true);
  });

  it("barra sem episódio publicado", () => {
    expect(publishChecklist({ ...ready, publishedEpisodes: 0 }).ready).toBe(false);
  });

  it("barra episódio publicado sem quiz e diz qual", () => {
    const checklist = publishChecklist({ ...ready, episodesWithoutQuiz: ["Aula 2"] });
    expect(checklist.ready).toBe(false);
    expect(checklist.items.find((item) => !item.ok)?.detail).toBe("Falta em: Aula 2");
  });

  it("barra banco com uma questão a menos que o sorteio exige", () => {
    const checklist = publishChecklist({ ...ready, bank: { valid: 39, needed: 40 } });
    expect(checklist.ready).toBe(false);
    expect(checklist.items.find((item) => !item.ok)?.detail).toBe("39 válidas de 40");
  });
});

describe("valores dos formulários de edição", () => {
  it("lê as opções guardadas em jsonb, ignorando o que não for texto", () => {
    expect(jsonStrings(["a", "b"])).toEqual(["a", "b"]);
    expect(jsonStrings(["a", 1, null])).toEqual(["a"]);
    expect(jsonStrings(null)).toEqual([]);
  });

  it("abrir a pergunta do quiz para editar e salvar de novo não muda nada", () => {
    const stored = { prompt: "Pick one", options: ["a", "b", "c"], quiz_answer_keys: { correct_option: 1 } };
    expect(quizQuestionValues(stored)).toEqual({ prompt: "Pick one", options: "a\nb\nc", correct: "2" });
    expect(quizQuestionSchema.parse(quizQuestionValues(stored))).toEqual({ p_prompt: "Pick one", p_options: ["a", "b", "c"], p_correct_option: 1 });
    expect(quizQuestionValues({ ...stored, quiz_answer_keys: null }).correct).toBe("");
  });
});

describe("questão da prova guardada", () => {
  const none = { options: null, media_video_id: null, media_start_s: null, media_end_s: null };
  const mcq = { ...none, type: "mcq", prompt: "P", options: ["x", "y"], exam_answer_keys: { correct_option: 1, accepted_answers: null } } as const;
  const cloze = { ...none, type: "cloze", prompt: "I ___", exam_answer_keys: { correct_option: null, accepted_answers: ["drink", "have"] } } as const;
  const listening = {
    type: "listening",
    prompt: "What did he say?",
    options: ["yes", "no"],
    media_video_id: "dQw4w9WgXcQ",
    media_start_s: 10,
    media_end_s: 20,
    exam_answer_keys: { correct_option: 0, accepted_answers: null },
  } as const;

  it("abrir para editar e salvar de novo não muda nada, em cada tipo", () => {
    expect(examQuestionSchema.parse(examQuestionValues(mcq))).toEqual({ p_type: "mcq", p_prompt: "P", p_options: ["x", "y"], p_correct_option: 1 });
    expect(examQuestionSchema.parse(examQuestionValues(cloze))).toEqual({ p_type: "cloze", p_prompt: "I ___", p_accepted_answers: ["drink", "have"] });
    expect(examQuestionSchema.parse(examQuestionValues(listening))).toEqual({
      p_type: "listening",
      p_prompt: "What did he say?",
      p_options: ["yes", "no"],
      p_correct_option: 0,
      p_media_video_id: "dQw4w9WgXcQ",
      p_media_start_s: 10,
      p_media_end_s: 20,
    });
    expect(examQuestionValues({ ...mcq, exam_answer_keys: null }).correct).toBe("");
  });

  it("mostra a resposta certa: o número e o texto da opção, ou as respostas aceitas", () => {
    expect(examAnswerText(mcq)).toBe("2. y");
    expect(examAnswerText(cloze)).toBe("drink / have");
    expect(examAnswerText({ ...mcq, exam_answer_keys: null })).toBe("sem gabarito (fica fora do sorteio)");
    expect(examAnswerText({ ...mcq, exam_answer_keys: { correct_option: 5, accepted_answers: null } })).toBe(
      "a opção certa não existe (fica fora do sorteio)",
    );
  });

  it("é válida pela mesma regra do sorteio (admin_exam_bank e start_exam)", () => {
    expect(isValidExamQuestion(mcq)).toBe(true);
    expect(isValidExamQuestion(cloze)).toBe(true);
    expect(isValidExamQuestion(listening)).toBe(true);
    expect(isValidExamQuestion({ ...mcq, exam_answer_keys: null })).toBe(false);
    expect(isValidExamQuestion({ ...mcq, exam_answer_keys: { correct_option: 2, accepted_answers: null } })).toBe(false);
    expect(isValidExamQuestion({ ...cloze, exam_answer_keys: { correct_option: null, accepted_answers: null } })).toBe(false);
  });

  describe("temporada publicada", () => {
    it("só sobe as questões da prova se o banco tiver o dobro de válidas", () => {
      expect(examCountError({ current: 10, next: 11, valid: 21 })).toBe(
        "A temporada está publicada e o banco tem 21 questões válidas: 11 na prova pedem 22.",
      );
      expect(examCountError({ current: 10, next: 11, valid: 22 })).toBeNull();
      // Manter ou baixar nunca trava o sorteio.
      expect(examCountError({ current: 10, next: 10, valid: 0 })).toBeNull();
      expect(examCountError({ current: 10, next: 5, valid: 0 })).toBeNull();
    });

    it("não apaga questão válida se o sorteio ficaria sem questões; inválida sai sempre", () => {
      const bank = { valid: 20, needed: 20 };
      expect(examDeleteError(mcq, bank)).toBe("A temporada está publicada e o sorteio precisa de 20 questões válidas: sem esta, ficariam 19.");
      expect(examDeleteError(mcq, { valid: 21, needed: 20 })).toBeNull();
      expect(examDeleteError({ ...mcq, exam_answer_keys: null }, bank)).toBeNull();
    });
  });
});
