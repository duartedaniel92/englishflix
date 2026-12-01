import { describe, expect, it } from "vitest";
import { must } from "./admin-data";

describe("leitura do painel", () => {
  it("devolve os dados, e lança quando o banco falha para a página mostrar o erro", () => {
    expect(must({ data: [{ id: "1" }], error: null })).toEqual([{ id: "1" }]);
    expect(() => must({ data: null, error: { message: "connection refused" } })).toThrow("connection refused");
  });
});
