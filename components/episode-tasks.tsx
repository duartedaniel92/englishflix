"use client";

import { useActionState, useMemo } from "react";
import { markShadowing, submitQuiz } from "@/app/actions/practice";
import { OFFLINE, offlineSafe } from "@/lib/offline-action";
import { QUIZ_FIELD, quizAnswers, SHADOWING_STEPS, type QuizQuestion } from "@/lib/practice-rules";

const BUTTON = "h-11 rounded-md bg-primary px-4 font-medium text-primary-foreground disabled:opacity-60";

/** Quiz do episódio: o servidor corrige e devolve a opção certa de cada questão (é prática; o gabarito da prova não sai). */
export function QuizForm({ episodeId, questions, bestScore }: { episodeId: string; questions: QuizQuestion[]; bestScore: number | null }) {
  // Sem rede, as respostas voltam junto com o aviso, para os rádios continuarem marcados.
  const action = useMemo(
    () => offlineSafe(submitQuiz.bind(null, episodeId), (form) => ({ message: OFFLINE, answers: quizAnswers(form) })),
    [episodeId],
  );
  const [state, formAction, pending] = useActionState(action, undefined);
  if (questions.length === 0) return <p>Este episódio não tem quiz.</p>;

  const results = new Map(state?.result?.results.map((result) => [result.question_id, result]));
  const right = state?.result?.results.filter((result) => result.correct).length ?? 0;
  return (
    <form action={formAction} aria-label="Quiz do episódio" className="grid gap-5">
      {bestScore !== null && <p className="text-sm">{`Sua melhor nota: ${bestScore}%`}</p>}
      {questions.map((question, number) => {
        const result = results.get(question.id);
        return (
          <fieldset key={question.id} className="grid">
            <legend className="mb-1 font-medium wrap-anywhere">
              {`${number + 1}. `}
              <span lang="en">{question.prompt}</span>
            </legend>
            {question.options.map((option, index) => (
              <label key={index} className="flex min-h-11 items-center gap-3">
                {/* Sem controle: depois do envio o React limpa o formulário, e a resposta enviada volta pelo defaultChecked. */}
                <input
                  type="radio"
                  name={`${QUIZ_FIELD}${question.id}`}
                  value={index}
                  required
                  defaultChecked={state?.answers?.[question.id] === index}
                  className="size-5 shrink-0"
                />
                <span lang="en" className="wrap-anywhere">
                  {option}
                </span>
              </label>
            ))}
            {result && (
              <p className="text-sm font-medium">
                {result.correct ? (
                  "Certa"
                ) : (
                  <>
                    {"Errada. A certa: "}
                    <span lang="en">{question.options[result.correct_option]}</span>
                  </>
                )}
              </p>
            )}
          </fieldset>
        );
      })}
      {state?.message && (
        <p role="alert" className="text-sm text-destructive">
          {state.message}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <button type="submit" disabled={pending} className={BUTTON}>
          {pending ? "Enviando..." : "Enviar respostas"}
        </button>
        <p role="status" className="text-sm">
          {state?.result ? `Você acertou ${right} de ${state.result.results.length} (${state.result.score}%).` : ""}
        </p>
      </div>
    </form>
  );
}

/** Shadowing: o aluno fala junto com o vídeo e marca que fez. Não grava voz e não conta para concluir. */
export function ShadowingTask({ episodeId, done }: { episodeId: string; done: boolean }) {
  const action = useMemo(() => offlineSafe(markShadowing.bind(null, episodeId), () => ({ message: OFFLINE })), [episodeId]);
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <div className="grid gap-3">
      <ol className="grid list-decimal gap-1 pl-5">
        {SHADOWING_STEPS.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {state?.message && (
        <p role="alert" className="text-sm text-destructive">
          {state.message}
        </p>
      )}
      <form action={formAction} aria-label="Marcar o shadowing" className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {!state?.done && (done ? <p className="text-sm">Shadowing feito.</p> : (
          <button type="submit" disabled={pending} className={BUTTON}>
            {pending ? "Salvando..." : "Fiz o shadowing"}
          </button>
        ))}
        <p role="status" className="text-sm">
          {state?.done ? "Shadowing marcado como feito." : ""}
        </p>
      </form>
    </div>
  );
}
