import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteEpisode, updateEpisode } from "@/app/admin/actions";
import { AdminForm, Field, Select, VideoPreview } from "@/components/admin-forms";
import { found } from "@/lib/admin-data";
import { isId } from "@/lib/admin-rules";
import { requireAdmin } from "@/lib/auth";
import { formatDuration } from "@/lib/format";

export const metadata: Metadata = { title: "Episódio — Admin" };

export default async function EpisodePage({ params }: PageProps<"/admin/episodios/[id]">) {
  const { supabase } = await requireAdmin();
  const { id } = await params;
  if (!isId(id)) notFound();
  const episode = found(await supabase.from("episodes").select("*, seasons(title)").eq("id", id).maybeSingle());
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
