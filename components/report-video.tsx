"use client";

import { useActionState, useMemo } from "react";
import { reportVideo } from "@/app/actions/episode";
import { REPORT_REASONS } from "@/lib/player-rules";

/** Aviso de vídeo que não abre, fechado até o aluno pedir. Vai para a fila de denúncias do painel. */
export function ReportVideo({ episodeId }: { episodeId: string }) {
  const action = useMemo(() => reportVideo.bind(null, episodeId), [episodeId]);
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <details className="rounded-md border border-border px-3">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">O vídeo não abre? Avise a gente</summary>
      <form action={formAction} aria-label="Avisar que o vídeo não abre" className="grid gap-4 pb-3">
        {!state?.done && (
          <>
            <fieldset className="grid">
              <legend className="mb-1 text-sm font-medium">O que aconteceu?</legend>
              {Object.entries(REPORT_REASONS).map(([value, label]) => (
                <label key={value} className="flex min-h-11 items-center gap-3">
                  <input
                    type="radio"
                    name="reason"
                    value={value}
                    required
                    defaultChecked={state?.values?.reason === value}
                    className="size-5"
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            <div className="grid gap-1.5">
              <label htmlFor="aviso-detalhes" className="text-sm font-medium">
                Detalhes (opcional)
              </label>
              <textarea
                id="aviso-detalhes"
                name="details"
                rows={3}
                maxLength={500}
                defaultValue={state?.values?.details}
                className="rounded-md border border-input bg-background px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
            {state?.message && (
              <p role="alert" className="text-sm text-destructive">
                {state.message}
              </p>
            )}
          </>
        )}
        {/* A região de status existe desde o começo, para o leitor de tela anunciar o agradecimento. */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {!state?.done && (
            <button
              type="submit"
              disabled={pending}
              className="h-11 rounded-md bg-primary px-4 font-medium text-primary-foreground disabled:opacity-60"
            >
              {pending ? "Enviando..." : "Enviar aviso"}
            </button>
          )}
          <p role="status" className="text-sm">
            {state?.done ? "Obrigado! Vamos conferir o vídeo." : ""}
          </p>
        </div>
      </form>
    </details>
  );
}
