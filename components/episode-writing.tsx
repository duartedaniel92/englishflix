"use client";

import { useActionState, useMemo, useState } from "react";
import { saveWriting } from "@/app/actions/practice";
import { OFFLINE, offlineSafe } from "@/lib/offline-action";
import { WRITING_CHECKLIST, WRITING_MAX } from "@/lib/practice-rules";

/** Escrita livre sobre o episódio, sem correção automática: o aluno revisa com a lista. */
export function WritingForm({ episodeId, text }: { episodeId: string; text: string }) {
  const action = useMemo(() => offlineSafe(saveWriting.bind(null, episodeId), () => ({ message: OFFLINE })), [episodeId]);
  const [state, formAction, pending] = useActionState(action, undefined);
  // Controlada: o React mantém o texto depois do envio, inclusive quando a sessão venceu.
  const [value, setValue] = useState(text);
  return (
    <div className="grid gap-4">
      <p>Escreva em inglês sobre o episódio. Não há correção automática: use a lista para revisar.</p>
      {/* Fora do formulário: o React limpa o formulário a cada envio, e as marcas não são gravadas. */}
      <fieldset className="grid">
        <legend className="mb-1 text-sm font-medium">Lista para revisar</legend>
        {WRITING_CHECKLIST.map((item) => (
          <label key={item} className="flex min-h-11 items-center gap-3">
            <input type="checkbox" className="size-5 shrink-0" />
            {item}
          </label>
        ))}
      </fieldset>
      <form action={formAction} aria-label="Escrita" className="grid gap-3">
        <div className="grid gap-1.5">
          <label htmlFor="escrita-texto" className="text-sm font-medium">
            Seu texto em inglês
          </label>
          <textarea
            id="escrita-texto"
            name="text"
            lang="en"
            rows={8}
            maxLength={WRITING_MAX}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            aria-describedby="escrita-contador"
            className="rounded-md border border-input bg-background px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <p id="escrita-contador" className="text-sm opacity-70">{`${value.length}/${WRITING_MAX}`}</p>
        </div>
        {state?.message && (
          <p role="alert" className="text-sm text-destructive">
            {state.message}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <button type="submit" disabled={pending} className="h-11 rounded-md bg-primary px-4 font-medium text-primary-foreground disabled:opacity-60">
            {pending ? "Salvando..." : "Salvar texto"}
          </button>
          <p role="status" className="text-sm">
            {state?.saved !== undefined && state.saved === value ? "Texto salvo." : ""}
          </p>
        </div>
      </form>
    </div>
  );
}
