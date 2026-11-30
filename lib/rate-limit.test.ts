import { afterEach, describe, expect, it, vi } from "vitest";

describe("rate limit sem Upstash", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("em produção, recusa em vez de seguir sem limite", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("VERCEL_ENV", "production");
    const { rateLimited } = await import("./rate-limit");

    await expect(rateLimited("login")).rejects.toThrow("Configure UPSTASH_REDIS_REST_URL");
  });

  it("fora de produção (dev, CI, preview), deixa seguir", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("VERCEL_ENV", "preview");
    const { rateLimited } = await import("./rate-limit");

    await expect(rateLimited("login")).resolves.toBeUndefined();
  });
});
