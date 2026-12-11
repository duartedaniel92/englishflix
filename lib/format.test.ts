import { describe, expect, it } from "vitest";
import { formatDateTime, formatDuration } from "./format";

describe("duração do vídeo", () => {
  it("mostra minutos e segundos, e as horas só quando há", () => {
    expect(formatDuration(330)).toBe("5:30");
    expect(formatDuration(59)).toBe("0:59");
    expect(formatDuration(3723)).toBe("1:02:03");
  });
});

describe("data e hora", () => {
  it("mostra o horário de São Paulo, qualquer que seja o fuso do servidor", () => {
    // 01:30 do dia 11 em UTC ainda é 22:30 do dia 10 em São Paulo.
    expect(formatDateTime(new Date("2026-12-11T01:30:00Z"))).toBe("10/12/2026, 22:30");
  });
});
