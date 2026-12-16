"use client";

import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { reviewFlashcard } from "@/app/actions/practice";
import { GRADES, type Flashcard } from "@/lib/practice-rules";

const OFFLINE = "Não deu para salvar. Confira sua conexão e tente de novo.";

/** Revisão das cartas, uma por vez: o aluno pensa, vê a resposta e diz como foi. O banco agenda a volta (SM-2). */
export function FlashcardReview({ cards }: { cards: Flashcard[] }) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const reveal = useRef<HTMLButtonElement>(null);
  const answer = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLParagraphElement>(null);
  // O foco só muda depois que o aluno age; ao abrir a página, fica onde o navegador pôs.
  const acted = useRef(false);

  useEffect(() => {
    if (!acted.current) return;
    if (revealed) answer.current?.focus();
    else (reveal.current ?? end.current)?.focus();
  }, [revealed, index]);

  if (cards.length === 0) {
    return <p>Nada para revisar agora. As cartas aparecem quando você começa um episódio e voltam no dia marcado.</p>;
  }

  function review(vocabularyId: string, grade: number) {
    setError(undefined);
    startTransition(async () => {
      try {
        const result = await reviewFlashcard(vocabularyId, grade);
        if (result.message) {
          setError(result.message);
          return;
        }
        setStatus(result.label ?? "");
        setRevealed(false);
        setIndex((current) => current + 1);
      } catch (failure) {
        unstable_rethrow(failure);
        setError(OFFLINE);
      }
    });
  }

  const card = cards[index];
  return (
    <div className="grid gap-4">
      {card ? (
        <div className="grid gap-4 rounded-md border border-border p-4">
          <p className="text-sm opacity-70">{`Carta ${index + 1} de ${cards.length}`}</p>
          <div className="grid gap-1">
            <p lang="en" className="text-3xl font-semibold tracking-tight wrap-anywhere">
              {card.term}
            </p>
            <p className="text-sm opacity-70 wrap-anywhere">{`Episódio: ${card.episode_title}`}</p>
          </div>
          {revealed ? (
            <>
              <div ref={answer} tabIndex={-1} className="grid gap-1 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <p className="wrap-anywhere">{card.definition_pt}</p>
                {card.example && (
                  <p lang="en" className="text-sm opacity-70 wrap-anywhere">
                    {card.example}
                  </p>
                )}
              </div>
              <div role="group" aria-label="Como foi?" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {GRADES.map(({ grade, label }) => (
                  <button
                    key={grade}
                    type="button"
                    disabled={pending}
                    onClick={() => review(card.vocabulary_id, grade)}
                    className="h-11 rounded-md border border-input px-3 font-medium disabled:opacity-60"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <button
              ref={reveal}
              type="button"
              onClick={() => {
                acted.current = true;
                setRevealed(true);
              }}
              className="h-11 justify-self-start rounded-md bg-primary px-4 font-medium text-primary-foreground"
            >
              Ver resposta
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-1">
          <p ref={end} tabIndex={-1} className="outline-none">
            Revisão feita por agora.
          </p>
          <Link href="/" className="-mx-2.5 justify-self-start px-2.5 py-3 underline">
            Voltar ao início
          </Link>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {/* Sempre no lugar: o leitor de tela anuncia quando a carta volta. */}
      <p role="status" className="min-h-5 text-sm">
        {status}
      </p>
    </div>
  );
}
