import { defineConfig, devices } from "@playwright/test";

// E2E_PORT deixa rodar mais de um app ao mesmo tempo (um por worktree), contra o mesmo Supabase local.
const PORT = process.env.E2E_PORT ?? "3000";
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  // A primeira visita a uma rota no `next dev` compila sob demanda; 30 s por teste é pouco a frio.
  timeout: 90_000,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: { baseURL: BASE_URL },
  projects: [
    {
      name: "celular-360",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 360, height: 780 },
        isMobile: true,
        hasTouch: true,
        // Máquina com outro Chromium já instalado (ambiente de nuvem): PW_CHROMIUM aponta para ele.
        launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
      },
    },
  ],
  webServer: [
    {
      // YouTube Data API simulada: o app aponta para ela com YOUTUBE_API_URL (no CI, no env do job).
      command: "node e2e/youtube-fake.mjs",
      url: "http://127.0.0.1:3999/health",
      reuseExistingServer: !process.env.CI,
    },
    {
      // No CI o build já foi feito, então `next start` sobe rápido; local, reaproveita o `next dev`.
      command: process.env.CI ? "npm run start" : `npx next dev -p ${PORT}`,
      url: BASE_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
