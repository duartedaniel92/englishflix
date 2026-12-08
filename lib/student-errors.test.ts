import { describe, expect, it } from "vitest";
import { GENERIC_STUDENT_ERROR, studentError } from "./student-errors";

describe("studentError", () => {
  it("traduz o código da função", () => {
    expect(studentError({ code: "P0001", message: "exam_cooldown" })).toEqual({
      code: "exam_cooldown",
      message: "Espere o fim do intervalo para tentar a prova de novo.",
    });
  });

  it("não vaza detalhe interno de erro desconhecido", () => {
    expect(studentError({ code: "42P01", message: 'relation "x" does not exist' })).toEqual({
      code: "unknown",
      message: GENERIC_STUDENT_ERROR,
    });
    expect(studentError(null).message).toBe(GENERIC_STUDENT_ERROR);
  });
});
