import { describe, expect, it } from "vitest";
import { formatDuration } from "./format";

describe("duração do vídeo", () => {
  it("mostra minutos e segundos, e as horas só quando há", () => {
    expect(formatDuration(330)).toBe("5:30");
    expect(formatDuration(59)).toBe("0:59");
    expect(formatDuration(3723)).toBe("1:02:03");
  });
});
