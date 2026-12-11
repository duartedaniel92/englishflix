"use client";

import { unstable_rethrow } from "next/navigation";
import { startTransition, useOptimistic, useState } from "react";
import { toggleMyList } from "@/app/actions/catalog";

/** Põe ou tira a temporada da Minha lista. Muda na hora e volta, dizendo por quê, se o servidor recusar ou a rede cair. */
export function MyListButton({ seasonId, saved }: { seasonId: string; saved: boolean }) {
  const [shown, setShown] = useOptimistic(saved);
  const [error, setError] = useState<string>();

  function toggle() {
    setError(undefined);
    startTransition(async () => {
      setShown(!shown);
      try {
        const result = await toggleMyList(seasonId, !shown);
        if (!result.ok) setError(result.message);
      } catch (failure) {
        // Sessão expirada: o redirecionamento para o login chega aqui como exceção e precisa seguir.
        unstable_rethrow(failure);
        setError("Não deu para salvar. Confira sua conexão e tente de novo.");
      }
    });
  }

  return (
    <div className="grid justify-items-start gap-2">
      {/* O nome não muda; quem diz se está na lista é o aria-pressed e, na tela, o ícone. */}
      <button
        type="button"
        onClick={toggle}
        aria-pressed={shown}
        className="inline-flex h-11 items-center gap-2 rounded-md border border-input px-4 font-medium aria-pressed:bg-secondary"
      >
        <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 fill-none stroke-current stroke-2">
          <path d={shown ? "M3 8.5 6.5 12 13 4.5" : "M8 3v10M3 8h10"} />
        </svg>
        Minha lista
      </button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
