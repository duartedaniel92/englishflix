import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteEpisode, deleteQuizQuestion, deleteVocabulary, saveQuizQuestion, saveVocabulary, updateEpisode } from "@/app/admin/actions";
import { AdminForm, Field, Select, VideoPreview } from "@/components/admin-forms";
import { found, must } from "@/lib/admin-data";
import { isId, jsonStrings, quizQuestionValues } from "@/lib/admin-rules";
import { requireAdmin } from "@/lib/auth";
import { formatDuration } from "@/lib/format";

export const metadata: Metadata = { title: "Episódio — Admin" };

function VocabularyFields({ term, definition, example }: { term?: string; definition?: string; example?: string }) {
  return (
    <>
      <Field label="Termo" name="term" defaultValue={term} />
      <Field label="Definição em português" name="definition_pt" defaultValue={definition} />
      <Field label="Exemplo em inglês" name="example" defaultValue={example} optional />
    </>
  );
}

function QuizFields({ initial }: { initial?: { prompt: string; options: string; correct: string } }) {
  return (
    <>
      <Field label="Pergunta" name="prompt" rows={2} defaultValue={initial?.prompt} />
      <Field label="Opções" name="options" rows={4} defaultValue={initial?.options} hint="De 2 a 6, uma por linha." />
      <Field label="Número da opção certa" name="correct" type="number" defaultValue={initial?.correct} hint="1 é a primeira linha." />
    </>
  );
}

export default async function EpisodePage({ params }: PageProps<"/admin/episodios/[id]">) {
  const { supabase } = await requireAdmin();
  const { id } = await params;
  if (!isId(id)) notFound();
  const episode = found(await supabase.from("episodes").select("*, seasons(title)").eq("id", id).maybeSingle());
  const [vocabulary, quiz] = await Promise.all([
    supabase.from("vocabulary").select("id, term, definition_pt, example").eq("episode_id", id).order("term").then(must),
    supabase
      .from("quiz_questions")
      .select("id, prompt, options, quiz_answer_keys(correct_option)")
      .eq("episode_id", id)
      .order("position")
      .then(must),
  ]);
  const draft = episode.status === "draft";

  return (
    <main className="grid gap-10">
      <div className="grid gap-2">
        <Link href={`/admin/temporadas/${episode.season_id}`} className="text-sm underline">
          {episode.seasons?.title ?? "Temporada"}
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">{episode.title}</h1>
        <p>
          {draft ? "Rascunho: os alunos ainda não o veem." : "Publicado."}
          {episode.is_broken && " Marcado como quebrado por denúncia."}
        </p>
      </div>

      <VideoPreview
        video={{
          id: episode.youtube_video_id,
          title: episode.title,
          channelName: episode.channel_name,
          channelUrl: episode.channel_url,
          durationS: episode.duration_s,
          thumbnailUrl: episode.thumbnail_url,
        }}
      />

      <section className="grid gap-3" aria-labelledby="dados">
        <h2 id="dados" className="text-xl font-semibold">
          Dados do episódio
        </h2>
        <AdminForm action={updateEpisode.bind(null, id)} label="Dados do episódio" submit="Salvar episódio">
          <Field label="Título" name="title" defaultValue={episode.title} />
          <Field label="Ordem na temporada" name="position" type="number" defaultValue={episode.position} />
          <Field
            label="Início do trecho (segundos)"
            name="start_s"
            type="number"
            defaultValue={episode.start_s}
            optional
            hint="Vazio: do começo do vídeo."
          />
          <Field
            label="Fim do trecho (segundos)"
            name="end_s"
            type="number"
            defaultValue={episode.end_s}
            optional
            hint={`Vazio: até o fim do vídeo (${formatDuration(episode.duration_s)}, ${episode.duration_s} s).`}
          />
          <Select
            label="Status"
            name="status"
            options={[
              ["draft", "Rascunho"],
              ["published", "Publicado"],
            ]}
            defaultValue={episode.status}
          />
        </AdminForm>
      </section>

      <section className="grid gap-3" aria-labelledby="vocabulario">
        <h2 id="vocabulario" className="text-xl font-semibold">
          Vocabulário
        </h2>
        <p className="text-sm opacity-70">Cada termo vira um flashcard do aluno.</p>
        {vocabulary.length ? (
          <ul className="grid gap-2">
            {vocabulary.map((entry) => (
              <li key={entry.id}>
                <details className="rounded-md border border-border px-3">
                  <summary className="cursor-pointer py-3">
                    <span className="font-medium">{entry.term}</span> <span className="opacity-70">· {entry.definition_pt}</span>
                  </summary>
                  <div className="grid gap-6 pb-4">
                    <AdminForm action={saveVocabulary.bind(null, id, entry.id)} label={`Editar o termo ${entry.term}`} submit="Salvar">
                      <VocabularyFields term={entry.term} definition={entry.definition_pt} example={entry.example} />
                    </AdminForm>
                    <AdminForm
                      action={deleteVocabulary.bind(null, entry.id)}
                      label={`Apagar o termo ${entry.term}`}
                      submit="Apagar termo"
                      confirm={`Apagar "${entry.term}"? Os flashcards dos alunos com ele saem junto.`}
                    />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm opacity-70">Nenhum termo ainda.</p>
        )}
        <h3 className="font-semibold">Novo termo</h3>
        <AdminForm action={saveVocabulary.bind(null, id, null)} label="Novo termo" submit="Adicionar termo">
          <VocabularyFields />
        </AdminForm>
      </section>

      <section className="grid gap-3" aria-labelledby="quiz">
        <h2 id="quiz" className="text-xl font-semibold">
          Quiz
        </h2>
        <p className="text-sm opacity-70">O aluno faz depois do vídeo; o episódio só conclui com o quiz feito.</p>
        {quiz.length ? (
          <ol className="grid gap-2">
            {quiz.map((question, index) => {
              const values = quizQuestionValues(question);
              const options = jsonStrings(question.options);
              const correct = question.quiz_answer_keys?.correct_option;
              return (
                <li key={question.id}>
                  <details className="rounded-md border border-border px-3">
                    <summary className="cursor-pointer py-3">
                      <span className="font-medium">{question.prompt}</span>
                    </summary>
                    <div className="grid gap-6 pb-4">
                      <ol className="list-decimal pl-6 text-sm">
                        {options.map((option, position) => (
                          <li key={position} className={position === correct ? "font-semibold" : undefined}>
                            {option}
                            {position === correct && " (certa)"}
                          </li>
                        ))}
                      </ol>
                      <AdminForm action={saveQuizQuestion.bind(null, id, question.id)} label={`Editar a pergunta ${index + 1}`} submit="Salvar">
                        <QuizFields initial={values} />
                      </AdminForm>
                      <AdminForm
                        action={deleteQuizQuestion.bind(null, question.id)}
                        label={`Apagar a pergunta ${index + 1}`}
                        submit="Apagar pergunta"
                        confirm="Apagar esta pergunta do quiz?"
                      />
                    </div>
                  </details>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="text-sm opacity-70">Nenhuma pergunta ainda.</p>
        )}
        <h3 className="font-semibold">Nova pergunta</h3>
        <AdminForm action={saveQuizQuestion.bind(null, id, null)} label="Nova pergunta do quiz" submit="Adicionar pergunta">
          <QuizFields />
        </AdminForm>
      </section>

      {draft && (
        <section className="grid gap-3" aria-labelledby="apagar">
          <h2 id="apagar" className="text-xl font-semibold">
            Apagar episódio
          </h2>
          <p className="text-sm opacity-70">Leva junto o vocabulário, o quiz e o progresso dos alunos no episódio.</p>
          <AdminForm
            action={deleteEpisode.bind(null, id)}
            label="Apagar episódio"
            submit="Apagar episódio"
            confirm={`Apagar "${episode.title}"? Não dá para desfazer.`}
          />
        </section>
      )}
    </main>
  );
}
