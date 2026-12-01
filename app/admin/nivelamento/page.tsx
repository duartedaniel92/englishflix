import type { Metadata } from "next";
import { deleteExamQuestion, savePlacementQuestion } from "@/app/admin/actions";
import { AdminForm, ExamQuestionFields, Select } from "@/components/admin-forms";
import { ExamQuestionList } from "@/components/exam-question-list";
import { EXAM_QUESTION_COLUMNS, must } from "@/lib/admin-data";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Nivelamento — Admin" };

export default async function PlacementPage() {
  const { supabase } = await requireAdmin();
  const [levels, questions] = await Promise.all([
    supabase.from("levels").select("id, code").order("position").then(must),
    supabase.from("exam_questions").select(EXAM_QUESTION_COLUMNS).not("placement_level_id", "is", null).order("created_at").then(must),
  ]);
  const options = levels.map((level): [string, string] => [level.id, level.code]);

  return (
    <main className="grid gap-10">
      <div className="grid gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Nivelamento</h1>
        <p>
          O teste de nivelamento usa cerca de 25 questões, do B1 ao C2, e o resultado define a primeira temporada liberada ao aluno.{" "}
          {questions.length} {questions.length === 1 ? "questão cadastrada" : "questões cadastradas"}.
        </p>
      </div>

      {levels.map((level) => {
        const list = questions.filter((question) => question.placement_level_id === level.id);
        return (
          <section key={level.id} className="grid gap-3" aria-labelledby={`nivel-${level.id}`}>
            <h2 id={`nivel-${level.id}`} className="text-xl font-semibold">
              {level.code} <span className="font-normal opacity-70">· {list.length}</span>
            </h2>
            <ExamQuestionList
              questions={list}
              levels={options}
              scope={level.code}
              save={(questionId) => savePlacementQuestion.bind(null, questionId)}
              remove={(questionId) => deleteExamQuestion.bind(null, questionId)}
            />
          </section>
        );
      })}

      <section className="grid gap-3" aria-labelledby="nova-questao">
        <h2 id="nova-questao" className="text-xl font-semibold">
          Nova questão de nivelamento
        </h2>
        <AdminForm action={savePlacementQuestion.bind(null, null)} label="Nova questão de nivelamento" submit="Adicionar questão">
          <Select label="Nível" name="placement_level_id" options={options} />
          <ExamQuestionFields />
        </AdminForm>
      </section>
    </main>
  );
}
