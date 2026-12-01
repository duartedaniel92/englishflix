import { describe, expect, it } from "vitest";
import { authErrorMessage, deleteAccountSchema, profileSchema, signUpSchema } from "./auth-rules";

const valid = { display_name: " Ana ", email: " Ana@Exemplo.com ", password: "Senha12345", consent: "on" };

describe("cadastro", () => {
  it("aceita senha forte e normaliza nome e e-mail", () => {
    expect(signUpSchema.parse(valid)).toEqual({ ...valid, display_name: "Ana", email: "ana@exemplo.com" });
  });

  it.each([
    ["curta", "Senha1234"],
    ["sem maiúscula", "senha12345"],
    ["sem minúscula", "SENHA12345"],
    ["sem número", "SenhaForteX"],
  ])("recusa senha %s", (_, password) => {
    expect(signUpSchema.safeParse({ ...valid, password }).success).toBe(false);
  });

  it("exige confirmar a idade e aceitar os termos", () => {
    expect(signUpSchema.safeParse({ ...valid, consent: undefined }).success).toBe(false);
  });
});

describe("perfil", () => {
  it("aceita a meta dentro dos limites do banco e recusa fora deles", () => {
    expect(profileSchema.parse({ display_name: "Ana", weekly_goal_minutes: "90" })).toEqual({ display_name: "Ana", weekly_goal_minutes: 90 });
    expect(profileSchema.safeParse({ display_name: "Ana", weekly_goal_minutes: "5" }).success).toBe(false);
    expect(profileSchema.safeParse({ display_name: "Ana", weekly_goal_minutes: "1201" }).success).toBe(false);
  });

  it("excluir a conta exige digitar EXCLUIR", () => {
    expect(deleteAccountSchema.safeParse({ confirm: "EXCLUIR" }).success).toBe(true);
    expect(deleteAccountSchema.safeParse({ confirm: "excluir" }).success).toBe(false);
  });
});

describe("mensagens de erro", () => {
  it("traduz o código conhecido e esconde o desconhecido", () => {
    expect(authErrorMessage("invalid_credentials")).toBe("E-mail ou senha incorretos.");
    expect(authErrorMessage("unexpected_failure")).toBe("Algo deu errado. Tente de novo em instantes.");
    expect(authErrorMessage(undefined)).toBe("Algo deu errado. Tente de novo em instantes.");
  });
});
