"use client";

import Image from "next/image";
import { createContext, useActionState, useContext, useId, useState, type ReactNode } from "react";
import type { AdminState } from "@/app/admin/actions";
import type { ExamQuestionValues } from "@/lib/admin-rules";
import { formatDuration } from "@/lib/format";
import type { YoutubeVideo } from "@/lib/youtube";

type Action = (state: AdminState, formData: FormData) => Promise<AdminState>;

const FormState = createContext<AdminState>(undefined);

const INPUT =
  "min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";
const BUTTON = "h-11 rounded-md px-4 font-medium disabled:opacity-60";
const PRIMARY = `${BUTTON} bg-primary text-primary-foreground`;
const DANGER = `${BUTTON} border border-destructive text-destructive`;

/**
 * Formulário do painel: erros por campo e mensagem geral vindos da Server Action. Depois de um erro, os
 * campos voltam com o que foi digitado (o React limpa o formulário a cada envio). `confirm` pede
 * confirmação antes de enviar, para o que não tem volta.
 */
export function AdminForm(props: { action: Action; label: string; submit: string; confirm?: string; children?: ReactNode }) {
  const { action, label, submit, confirm, children } = props;
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form
      action={formAction}
      aria-label={label}
      onSubmit={confirm ? (event) => (window.confirm(confirm) ? undefined : event.preventDefault()) : undefined}
      className="grid gap-4"
    >
      <FormState value={state}>{children}</FormState>
      <Feedback state={state} pending={pending} />
      <div>
        <button type="submit" disabled={pending} className={confirm ? DANGER : PRIMARY}>
          {pending ? "Enviando..." : submit}
        </button>
      </div>
    </form>
  );
}

function Feedback({ state, pending }: { state: AdminState; pending: boolean }) {
  if (pending) return null;
  if (state?.message) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {state.message}
      </p>
    );
  }
  return state?.done ? (
    <p role="status" className="text-sm">
      {state.done}
    </p>
  ) : null;
}

/** Campo de texto ou número; com `rows`, vira área de texto. */
export function Field(props: {
  label: string;
  name: string;
  defaultValue?: string | number | null;
  type?: "text" | "number";
  rows?: number;
  hint?: string;
  optional?: boolean;
}) {
  const { label, name, defaultValue, type = "text", rows, hint, optional } = props;
  const state = useContext(FormState);
  const id = useId();
  const error = state?.fieldErrors?.[name]?.[0];
  const describedBy = [hint && `${id}-dica`, error && `${id}-erro`].filter(Boolean).join(" ") || undefined;
  const common = {
    id,
    name,
    defaultValue: state?.values?.[name] ?? (defaultValue ?? "").toString(),
    required: !optional,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy,
    className: INPUT,
  };
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
        {optional && <span className="font-normal opacity-70"> (opcional)</span>}
      </label>
      {rows ? <textarea rows={rows} {...common} /> : <input type={type} inputMode={type === "number" ? "numeric" : undefined} {...common} />}
      {hint && (
        <p id={`${id}-dica`} className="text-sm opacity-70">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-erro`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function Select(props: { label: string; name: string; options: [value: string, label: string][]; defaultValue?: string }) {
  const { label, name, options, defaultValue } = props;
  const state = useContext(FormState);
  const id = useId();
  const error = state?.fieldErrors?.[name]?.[0];
  const selected = state?.values?.[name] ?? defaultValue;
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {/* O React só aplica o defaultValue do select ao montar, e limpa o formulário a cada envio: a key
          remonta o select quando o valor salvo ou digitado muda, senão ele voltaria ao valor antigo. */}
      <select
        key={selected}
        id={id}
        name={name}
        defaultValue={selected}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-erro` : undefined}
        className={INPUT}
      >
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
      {error && (
        <p id={`${id}-erro`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** Caixa de marcar; várias com o mesmo `name` e valores diferentes formam um grupo. */
export function Checkbox(props: { label: string; name: string; value?: string; defaultChecked?: boolean }) {
  const { label, name, value = "on", defaultChecked } = props;
  const state = useContext(FormState);
  const checked = state?.values ? (state.values[name] ?? "").split("\n").includes(value) : defaultChecked;
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm">
      <input type="checkbox" name={name} value={value} defaultChecked={checked} className="size-5" />
      {label}
    </label>
  );
}

/** Miniatura e dados do vídeo como vieram do YouTube, com crédito e link para o canal. */
export function VideoPreview({ video }: { video: Pick<YoutubeVideo, "id" | "title" | "channelName" | "channelUrl" | "durationS" | "thumbnailUrl"> }) {
  return (
    <figure className="grid gap-2 rounded-md border border-border p-3 sm:grid-cols-[12rem_1fr] sm:items-start">
      {video.thumbnailUrl ? (
        <Image src={video.thumbnailUrl} alt="" width={320} height={180} unoptimized className="aspect-video w-full rounded object-cover" />
      ) : (
        <div className="aspect-video w-full rounded bg-muted" />
      )}
      <figcaption className="grid gap-1 text-sm">
        <span className="text-base font-medium">{video.title}</span>
        <a href={video.channelUrl} target="_blank" rel="noopener noreferrer" className="underline">
          {video.channelName}
        </a>
        <span>Duração: {formatDuration(video.durationS)}</span>
        <a href={`https://www.youtube.com/watch?v=${video.id}`} target="_blank" rel="noopener noreferrer" className="underline">
          Abrir no YouTube
        </a>
      </figcaption>
    </figure>
  );
}

/**
 * Novo episódio pelo link do YouTube: "Conferir" mostra a prévia do vídeo; "Adicionar" confere de novo no
 * servidor e cria o episódio em rascunho (se o link mudou depois da prévia, mostra a prévia do novo).
 */
export function AddEpisodeForm({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const preview = state?.preview;
  return (
    <form action={formAction} aria-label="Novo episódio" className="grid gap-4">
      <FormState value={state}>
        <Field label="Link do vídeo no YouTube" name="link" hint="youtube.com/watch?v=..., youtu.be/... ou o ID do vídeo." />
      </FormState>
      {preview && (
        <>
          <input type="hidden" name="previewed" value={preview.id} />
          <VideoPreview video={preview} />
        </>
      )}
      <Feedback state={state} pending={pending} />
      <div className="flex flex-wrap gap-3">
        <button type="submit" name="intent" value="check" disabled={pending} className={preview ? `${BUTTON} border border-border` : PRIMARY}>
          {pending ? "Conferindo..." : "Conferir vídeo"}
        </button>
        {preview && (
          <button type="submit" name="intent" value="add" disabled={pending} className={PRIMARY}>
            Adicionar episódio
          </button>
        )}
      </div>
    </form>
  );
}

const EXAM_TYPES: [string, string][] = [
  ["mcq", "Múltipla escolha"],
  ["cloze", "Lacuna (resposta escrita)"],
  ["listening", "Listening (trecho do YouTube)"],
];

/** Campos da questão da prova ou do nivelamento: o tipo escolhido decide quais aparecem. */
export function ExamQuestionFields({ initial }: { initial?: ExamQuestionValues }) {
  // O tipo fica no estado do React e nos radios não controlados (defaultChecked): o React atualiza o
  // defaultChecked a cada render, e a limpeza do formulário depois do envio marca o tipo certo. Com
  // `checked`, a limpeza voltava ao radio da montagem e o envio seguinte levava o tipo errado.
  const [type, setType] = useState(initial?.type ?? "mcq");
  return (
    <>
      <fieldset className="grid gap-1.5">
        <legend className="text-sm font-medium">Tipo</legend>
        <div className="flex flex-wrap gap-x-4">
          {EXAM_TYPES.map(([value, label]) => (
            <label key={value} className="flex min-h-11 items-center gap-2 text-sm">
              <input type="radio" name="type" value={value} defaultChecked={type === value} onChange={() => setType(value)} className="size-5" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Enunciado" name="prompt" rows={3} defaultValue={initial?.prompt} />
      {type === "cloze" ? (
        <Field
          label="Respostas aceitas"
          name="accepted"
          rows={3}
          defaultValue={initial?.accepted}
          hint="Uma por linha. A correção ignora maiúsculas e espaços a mais."
        />
      ) : (
        <>
          <Field label="Opções" name="options" rows={4} defaultValue={initial?.options} hint="De 2 a 6, uma por linha." />
          <Field label="Número da opção certa" name="correct" type="number" defaultValue={initial?.correct} hint="1 é a primeira linha." />
        </>
      )}
      {type === "listening" && (
        <>
          <Field label="Vídeo do trecho" name="media" defaultValue={initial?.media} hint="Link do YouTube." />
          <Field label="Início do trecho (segundos)" name="media_start_s" type="number" defaultValue={initial?.media_start_s} />
          <Field label="Fim do trecho (segundos)" name="media_end_s" type="number" defaultValue={initial?.media_end_s} />
        </>
      )}
    </>
  );
}
