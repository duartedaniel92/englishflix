import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { headers } from "next/headers";

// 5 tentativas por minuto, por IP e por ação (prompt §8).
const limiter = process.env.UPSTASH_REDIS_REST_URL
  ? new Ratelimit({ redis: Redis.fromEnv(), limiter: Ratelimit.slidingWindow(5, "60 s"), prefix: "englishflix" })
  : null;

/** Mensagem para a tela se o IP passou do limite nesta ação; undefined se pode seguir. */
export async function rateLimited(action: string): Promise<string | undefined> {
  if (!limiter) {
    // shortcut: sem Upstash não há limite fora de produção (dev e CI); em produção, falha fechada.
    if (process.env.VERCEL_ENV === "production") throw new Error("Configure UPSTASH_REDIS_REST_URL e UPSTASH_REDIS_REST_TOKEN.");
    return undefined;
  }
  // Na Vercel, o primeiro IP do x-forwarded-for é o do aluno (a Vercel reescreve o header).
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "sem-ip";
  const { success } = await limiter.limit(`${action}:${ip}`);
  return success ? undefined : "Muitas tentativas. Espere um minuto e tente de novo.";
}
