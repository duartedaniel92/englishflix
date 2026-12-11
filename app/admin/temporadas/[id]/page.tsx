import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addEpisode, deleteSeason, publishSeason, unpublishSeason, updateSeason } from "@/app/admin/actions";
import { AddEpisodeForm, AdminForm, Checkbox, Field, Select } from "@/components/admin-forms";
import { found, loadChecklist, must } from "@/lib/admin-data";
import { isId } from "@/lib/admin-rules";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Temporada — Admin" };

const date = (iso: string) => new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(iso));

export default async function SeasonPage({ params }: PageProps<"/admin/temporadas/[id]">) {
  const { supabase } = await requireAdmin();
  const { id } = await params;
  if (!isId(id)) notFound();
  const season = found(await supabase.from("seasons").select("*").eq("id", id).maybeSingle());
  const [levels, categories, chosen, episodes, checklist] = await Promise.all([
    supabase.from("levels").select("id, code").order("position").then(must),
    supabase.from("categories").select("id, name").order("name").then(must),
    supabase.from("season_categories").select("category_id").eq("season_id", id).then(must),
    supabase
      .from("episodes")
      .select("id, position, title, status, is_broken, quiz_questions(count), vocabulary(count)")
      .eq("season_id", id)
      .order("position")
      .then(must),
    loadChecklist(supabase, id),
  ]);
  const chosenIds = new Set(chosen.map((row) => row.category_id));
  const published = season.status === "published";

  return (
    <main className="grid gap-10">
      <div className="grid gap-2">
        <Link href="/admin/temporadas" className="text-sm underline">
          Temporadas
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">{season.title}</h1>
        <p>{published && season.published_at ? `Publicada em ${date(season.published_at)}.` : "Rascunho: os alunos ainda não a veem."}</p>
      </div>

      <section className="grid gap-3" aria-labelledby="publicacao">
        <h2 id="publicacao" className="text-xl font-semibold">
          Publicação
        </h2>
        <ul className="grid gap-2">
          {checklist.items.map((item) => (
            <li key={item.label} className="flex flex-wrap items-baseline gap-x-2">
              <span className={item.ok ? "font-medium" : "font-medium text-destructive"}>{item.ok ? "Feito" : "Falta"}</span>
              <span>{item.label}</span>
              <span className="text-sm opacity-70">({item.detail})</span>
            </li>
          ))}
        </ul>
        {published && !checklist.ready && (
          <p role="alert" className="text-sm text-destructive">
            A temporada está publicada com pendências: os alunos podem ficar sem quiz ou sem prova.
          </p>
        )}
        <Link href={`/admin/temporadas/${id}/prova`} className="underline">
          Banco de questões da prova
        </Link>
        {published ? (
          <AdminForm
            action={unpublishSeason.bind(null, id)}
            label="Voltar para rascunho"
            submit="Voltar para rascunho"
            confirm="Os alunos deixam de ver a temporada até ela ser publicada de novo, e quem passar na prova da anterior nesse meio-tempo recebe a seguinte. Continuar?"
          />
        ) : (
          <AdminForm action={publishSeason.bind(null, id)} label="Publicar temporada" submit="Publicar" />
        )}
      </section>

      <section className="grid gap-3" aria-labelledby="dados">
        <h2 id="dados" className="text-xl font-semibold">
          Dados da temporada
        </h2>
        <AdminForm action={updateSeason.bind(null, id)} label="Dados da temporada" submit="Salvar temporada">
          <Select label="Nível" name="level_id" options={levels.map((level) => [level.id, level.code])} defaultValue={season.level_id} />
          <Field label="Ordem no nível" name="position" type="number" defaultValue={season.position} />
          <Field label="Título" name="title" defaultValue={season.title} />
          <Field label="Descrição" name="description" rows={4} defaultValue={season.description} optional />
          <Field
            label="Capa"
            name="cover_url"
            defaultValue={season.cover_url}
            optional
            hint="Miniatura do YouTube (https://i.ytimg.com/...). Sem capa, o aluno vê a miniatura do primeiro episódio."
          />
          <Checkbox label="Em destaque na home" name="featured" defaultChecked={season.featured} />
          <fieldset className="grid gap-1">
            <legend className="text-sm font-medium">Categorias</legend>
            {categories.map((category) => (
              <Checkbox key={category.id} label={category.name} name="categories" value={category.id} defaultChecked={chosenIds.has(category.id)} />
            ))}
          </fieldset>
          <fieldset className="grid gap-4">
            <legend className="text-sm font-medium">Prova e conclusão</legend>
            <Field
              label="Questões na prova"
              name="exam_question_count"
              type="number"
              defaultValue={season.exam_question_count}
              hint="O banco precisa do dobro de questões válidas para o sorteio."
            />
            <Field label="Nota mínima para passar (%)" name="exam_pass_score" type="number" defaultValue={season.exam_pass_score} />
            <Field label="Tempo da prova (minutos)" name="exam_time_limit_minutes" type="number" defaultValue={season.exam_time_limit_minutes} />
            <Field label="Espera entre tentativas (horas)" name="retake_cooldown_hours" type="number" defaultValue={season.retake_cooldown_hours} />
            <Field label="Assistido para concluir o episódio (%)" name="min_watched_pct" type="number" defaultValue={season.min_watched_pct} />
            <Field
              label="Episódios concluídos para liberar a prova (%)"
              name="exam_eligibility_pct"
              type="number"
              defaultValue={season.exam_eligibility_pct}
            />
          </fieldset>
        </AdminForm>
      </section>

      <section className="grid gap-3" aria-labelledby="episodios">
        <h2 id="episodios" className="text-xl font-semibold">
          Episódios
        </h2>
        {episodes.length ? (
          <ol className="grid gap-2">
            {episodes.map((episode) => (
              <li key={episode.id}>
                <Link href={`/admin/episodios/${episode.id}`} className="grid gap-1 rounded-md border border-border p-3 hover:bg-muted">
                  <span className="font-medium">
                    {episode.position}. {episode.title}
                  </span>
                  <span className="text-sm opacity-70">
                    {episode.status === "published" ? "Publicado" : "Rascunho"} · {episode.quiz_questions[0]?.count ?? 0} perguntas no quiz ·{" "}
                    {episode.vocabulary[0]?.count ?? 0} termos
                    {episode.is_broken && " · marcado como quebrado"}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm opacity-70">Nenhum episódio ainda. Cole abaixo o link de um vídeo do YouTube.</p>
        )}
        <h3 className="font-semibold">Novo episódio</h3>
        <p className="text-sm opacity-70">
          O vídeo precisa ser público ou não listado e permitir ser tocado em outros sites. Título, canal, duração e miniatura vêm do
          YouTube; o episódio entra em rascunho, no fim da temporada.
        </p>
        <AddEpisodeForm action={addEpisode.bind(null, id)} />
      </section>

      {!published && (
        <section className="grid gap-3" aria-labelledby="apagar">
          <h2 id="apagar" className="text-xl font-semibold">
            Apagar temporada
          </h2>
          <p className="text-sm opacity-70">Leva junto os episódios, as questões e o progresso dos alunos nela.</p>
          <AdminForm
            action={deleteSeason.bind(null, id)}
            label="Apagar temporada"
            submit="Apagar temporada"
            confirm={`Apagar "${season.title}" e tudo o que há nela? Não dá para desfazer.`}
          />
        </section>
      )}
    </main>
  );
}
