import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { publicEnv } from "@/lib/env";

const TURNSTILE = "https://challenges.cloudflare.com";
// Miniaturas dos vídeos (servidas pelo YouTube; o endereço vem da YouTube Data API).
const YOUTUBE_THUMBNAILS = "https://i.ytimg.com";
// Player oficial no modo sem cookies (ADR 0006). O script da IFrame API não precisa de origem: entra pelo 'strict-dynamic'.
const YOUTUBE_PLAYER = "https://www.youtube-nocookie.com";

/** CSP com nonce em toda página e renovação da sessão do Supabase antes de a página ler os cookies. */
export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  // O React usa eval só em desenvolvimento, para montar as pilhas de erro.
  const devEval = process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${devEval}`,
    `style-src 'self' 'nonce-${nonce}'`,
    `img-src 'self' blob: data: ${YOUTUBE_THUMBNAILS}`,
    "font-src 'self'",
    `frame-src ${TURNSTILE} ${YOUTUBE_PLAYER}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const next = () => NextResponse.next({ request: { headers: requestHeaders } });

  let response = next();
  const env = publicEnv();
  const supabase = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, cacheHeaders) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        requestHeaders.set("cookie", request.headers.get("cookie") ?? "");
        response = next();
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        // Resposta com cookie de sessão não pode ficar em cache de CDN: serviria o token a outro aluno.
        for (const [key, value] of Object.entries(cacheHeaders)) response.headers.set(key, value);
      },
    },
  });
  await supabase.auth.getClaims();

  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
