import { expect, test } from "@playwright/test";
import { scrollsSideways } from "./helpers";

test("a home abre no celular em português, sem rolagem horizontal", async ({ page }) => {
  const response = await page.goto("/");

  expect(response?.headers()["content-security-policy"]).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
  await expect(page.getByRole("heading", { level: 1, name: "EnglishFlix" })).toBeVisible();
  expect(await scrollsSideways(page)).toBe(false);
});
