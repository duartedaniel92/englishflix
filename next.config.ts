import type { NextConfig } from "next";
import { assertNoPublicSecrets } from "./lib/env";

// O build (e o dev) para antes de uma chave secreta ir parar no JavaScript do navegador.
assertNoPublicSecrets();

// cacheComponents fica desligado: a CSP com nonce exige renderização dinâmica (ver docs/adr/0001).
const nextConfig: NextConfig = {
  // A CSP fica no proxy.ts, porque o nonce muda a cada requisição.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
