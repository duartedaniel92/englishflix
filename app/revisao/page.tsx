import type { Metadata } from "next";
import Link from "next/link";
import { FlashcardReview } from "@/components/flashcard-review";
import { requireSession } from "@/lib/auth";
import { loadDueFlashcards } from "@/lib/practice-data";

export const metadata: Metadata = { title: "Revisão de flashcards — EnglishFlix" };

export default async function ReviewPage() {
  const { supabase } = await requireSession();
  const cards = await loadDueFlashcards(supabase);
  return (
    <main className="mx-auto grid w-full max-w-3xl content-start gap-6 px-4 py-6 sm:px-6">
      <div className="grid gap-1">
        <Link href="/" className="-mx-2.5 justify-self-start px-2.5 py-3 text-sm underline">
          Início
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">Revisão de flashcards</h1>
      </div>
      <FlashcardReview cards={cards} />
    </main>
  );
}
