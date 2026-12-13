import { describe, expect, it } from "vitest";
import { clipPosition, parsePending, pendingKey, progressSchema, resumePoint, shouldSendPending, watchedPct } from "./player-rules";

// Trecho de 300 s que começa aos 20 s do vídeo (start_s 20, end_s 320).
const CLIP = { startS: 20, clipS: 300 };

describe("posição no trecho", () => {
  it("conta os segundos inteiros desde o começo do trecho, não do vídeo", () => {
    expect(clipPosition(115.9, CLIP)).toBe(95);
  });

  it("fica dentro do trecho: antes do começo é 0, depois do fim é o fim", () => {
    expect(clipPosition(5, CLIP)).toBe(0);
    expect(clipPosition(999, CLIP)).toBe(300);
  });

  it("tempo ilegível do player vira 0", () => {
    expect(clipPosition(Number.NaN, CLIP)).toBe(0);
  });
});

describe("ponto de retomada", () => {
  it("volta onde parou", () => {
    expect(resumePoint(95, 300)).toBe(95);
    expect(resumePoint(289, 300)).toBe(289);
  });

  it("recomeça do início quando faltam 10 s ou menos", () => {
    expect(resumePoint(290, 300)).toBe(0);
    expect(resumePoint(5, 8)).toBe(0);
  });

  it("posição fora do trecho (o trecho mudou depois) não quebra: recomeça", () => {
    expect(resumePoint(500, 300)).toBe(0);
    expect(resumePoint(-3, 300)).toBe(0);
  });
});

describe("quanto do vídeo foi assistido", () => {
  it("é o ponto mais longe sobre o trecho, com duas casas", () => {
    expect(watchedPct(95, 300)).toBe(31.67);
    expect(watchedPct(0, 300)).toBe(0);
  });

  it("não passa de 100", () => {
    expect(watchedPct(300, 300)).toBe(100);
    expect(watchedPct(400, 300)).toBe(100);
  });
});

describe("corpo do progresso", () => {
  it("aceita o começo do vídeo", () => {
    expect(progressSchema.parse({ position_s: 0, watched_pct: 0 })).toEqual({ position_s: 0, watched_pct: 0 });
  });

  it("recusa posição quebrada, negativa ou maior que um dia, e porcentagem acima de 100", () => {
    for (const body of [
      { position_s: 1.5, watched_pct: 10 },
      { position_s: -1, watched_pct: 10 },
      { position_s: 86_401, watched_pct: 10 },
      { position_s: 10, watched_pct: 100.01 },
      { position_s: 10, watched_pct: -1 },
    ]) {
      expect(progressSchema.safeParse(body).success).toBe(false);
    }
  });
});

describe("fila do aparelho", () => {
  const pending = { position_s: 95, watched_pct: 31.67, at: Date.UTC(2026, 11, 13, 20, 0, 0, 123) };

  it("uma chave por episódio", () => {
    expect(pendingKey("abc")).toBe("englishflix:progresso:abc");
    expect(pendingKey("abc")).not.toBe(pendingKey("abd"));
  });

  it("lê o que gravou e descarta o que não serve, sem lançar", () => {
    expect(parsePending(JSON.stringify(pending))).toEqual(pending);
    expect(parsePending(null)).toBeNull();
    expect(parsePending("{")).toBeNull();
    expect(parsePending('{"position_s":"9"}')).toBeNull();
    expect(parsePending(JSON.stringify({ ...pending, at: 0 }))).toBeNull();
  });

  it("reenvia o que é mais novo que o salvo no banco e descarta o resto", () => {
    // O formato do PostgREST, com microssegundos.
    const saved = "2026-12-13T20:00:00.123456+00:00";
    expect(shouldSendPending({ ...pending, at: pending.at + 1 }, saved)).toBe(true);
    expect(shouldSendPending(pending, saved)).toBe(false);
    expect(shouldSendPending({ ...pending, at: pending.at - 60_000 }, saved)).toBe(false);
  });

  it("reenvia quando o banco ainda não tem progresso, ou quando a data dele não dá para ler", () => {
    expect(shouldSendPending(pending, null)).toBe(true);
    expect(shouldSendPending(pending, "ontem")).toBe(true);
  });
});
