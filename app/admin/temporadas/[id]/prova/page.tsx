import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteExamQuestion, saveSeasonExamQuestion } from "@/app/admin/actions";
import { ExamQuestionList } from "@/components/exam-question-list";
import { AdminForm, ExamQuestionFields } from "@/components/admin-forms";
import { EXAM_QUESTION_COLUMNS, found, loadExamBank, must } from "@/lib/admin-data";
import { isId } from "@/lib/admin-rules";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Banco da prova — Admin" };

export default async function ExamBankPage({ params }: PageProps<"/admin/temporadas/[id]/prova">) {
  const { supabase } = await requireAdmin();
  const { id } = await params;
  if (!isId(id)) notFound();
  const season = found(await supabase.from("seasons").select("title, exam_question_count").eq("id", id).maybeSingle());
  const [bank, questions] = await Promise.all([
    loadExamBank(supabase, id),
    supabase.from("exam_questions").select(EXAM_QUESTION_COLUMNS).eq("season_id", id).order("created_at").then(must),
  ]);
  const missing = Math.max(bank.needed - bank.valid, 0);

  return (
    <main className="grid gap-10">
      <div className="grid gap-2">
        <Link href={`/admin/temporadas/${id}`} className="text-sm underline">
          {season.title}
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">Banco da prova</h1>
        <p>
          {bank.valid} válidas de {bank.needed} ({bank.total} no total). A prova sorteia {season.exam_question_count}{" "}
          {season.exam_question_count === 1 ? "questão" : "questões"}, e o sorteio pede o dobro de válidas.
        </p>
        {missing > 0 && <p className="text-destructive">Faltam {missing} questões válidas para o sorteio.</p>}
      </div>

      <ExamQuestionList
        questions={questions}
        save={(questionId) => saveSeasonExamQuestion.bind(null, id, questionId)}
        remove={(questionId) => deleteExamQuestion.bind(null, questionId)}
      />

      <section className="grid gap-3" aria-labelledby="nova-questao">
        <h2 id="nova-questao" className="text-xl font-semibold">
          Nova questão
        </h2>
        <AdminForm action={saveSeasonExamQuestion.bind(null, id, null)} label="Nova questão da prova" submit="Adicionar questão">
          <ExamQuestionFields />
        </AdminForm>
      </section>
    </main>
  );
}
