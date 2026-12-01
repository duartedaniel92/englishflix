import type { AdminState } from "@/app/admin/actions";
import { AdminForm, ExamQuestionFields, Select } from "@/components/admin-forms";
import { EXAM_TYPE_LABELS, examAnswerText, examQuestionValues, type StoredExamQuestion } from "@/lib/admin-rules";

type Action = (state: AdminState, formData: FormData) => Promise<AdminState>;

/**
 * Questões da prova ou do nivelamento (Server Component): cada uma com o gabarito, a edição e o apagar.
 * No nivelamento, `levels` põe o nível na edição e `scope` distingue os rótulos das listas da mesma página.
 */
export function ExamQuestionList(props: {
  questions: (StoredExamQuestion & { id: string; placement_level_id: string | null })[];
  save: (id: string) => Action;
  remove: (id: string) => () => Promise<AdminState>;
  levels?: [string, string][];
  scope?: string;
}) {
  const { questions, save, remove, levels, scope } = props;
  if (!questions.length) return <p className="text-sm opacity-70">Nenhuma questão ainda.</p>;
  const name = (verb: string, index: number) => `${verb} a questão ${index + 1}${scope ? ` (${scope})` : ""}`;
  return (
    <ol className="grid gap-2">
      {questions.map((question, index) => (
        <li key={question.id}>
          <details className="rounded-md border border-border px-3">
            <summary className="cursor-pointer py-3">
              <span className="opacity-70">{EXAM_TYPE_LABELS[question.type]}: </span>
              <span className="font-medium">{question.prompt}</span>
            </summary>
            <div className="grid gap-6 pb-4">
              <p className="text-sm">Resposta: {examAnswerText(question)}</p>
              <AdminForm action={save(question.id)} label={name("Editar", index)} submit="Salvar">
                {levels && (
                  <Select label="Nível" name="placement_level_id" options={levels} defaultValue={question.placement_level_id ?? undefined} />
                )}
                <ExamQuestionFields initial={examQuestionValues(question)} />
              </AdminForm>
              <AdminForm action={remove(question.id)} label={name("Apagar", index)} submit="Apagar questão" confirm="Apagar esta questão do banco?" />
            </div>
          </details>
        </li>
      ))}
    </ol>
  );
}
