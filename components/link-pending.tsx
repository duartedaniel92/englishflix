"use client";

import { useLinkStatus } from "next/link";

/**
 * Sinal de toque num link sem prefetch: uma barra fina na base do link enquanto a próxima página carrega. Fica por
 * cima (o link precisa de `relative`) e só muda de opacidade, então nada na página se mexe; pulsa só para quem não
 * pediu menos movimento.
 */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-current transition-opacity ${pending ? "opacity-70 motion-safe:animate-pulse" : "opacity-0"}`}
    />
  );
}
