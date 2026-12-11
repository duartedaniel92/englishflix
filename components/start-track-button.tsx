"use client";

import { useActionState } from "react";
import { startTrack, type CatalogResult } from "@/app/actions/catalog";

/** Libera a primeira temporada da trilha e leva a ela; se o banco recusar, diz por quê ali mesmo. */
export function StartTrackButton({ label }: { label: string }) {
  const [result, action, pending] = useActionState<CatalogResult | null>(startTrack, null);
  return (
    <form action={action} className="grid justify-items-start gap-2">
      <button
        type="submit"
        disabled={pending}
        className="h-11 rounded-md bg-primary px-4 font-medium text-primary-foreground disabled:opacity-60"
      >
        {pending ? "Começando..." : label}
      </button>
      {!pending && result?.ok === false && (
        <p role="alert" className="text-sm text-destructive">
          {result.message}
        </p>
      )}
    </form>
  );
}
