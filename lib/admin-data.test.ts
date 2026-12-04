import { describe, expect, it } from "vitest";
import { found, must } from "./admin-data";

describe("leitura do painel", () => {
  it("devolve os dados, e lança quando o banco falha para a página mostrar o erro", () => {
    expect(must({ data: [{ id: "1" }], error: null })).toEqual([{ id: "1" }]);
    expect(() => must({ data: null, error: { message: "connection refused" } })).toThrow("connection refused");
  });

  it("um registro pelo ID: 404 quando não existe, erro quando o banco falha", () => {
    expect(found({ data: { id: "1" }, error: null })).toEqual({ id: "1" });
    expect(() => found({ data: null, error: null })).toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
    expect(() => found({ data: null, error: { message: "connection refused" } })).toThrow("connection refused");
  });
});
