"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { loadChecklist, loadExamBank } from "@/lib/admin-data";
import {
  adminErrorMessage,
  categorySchema,
  episodeSchema,
  examCountError,
  examDeleteError,
  examQuestionSchema,
  isId,
  levelSchema,
  newSeasonSchema,
  quizQuestionSchema,
  reportSchema,
  seasonSchema,
  vocabularySchema,
} from "@/lib/admin-rules";
import { requireAdmin } from "@/lib/auth";
import { lookupVideo, youtubeErrorMessage, type YoutubeVideo } from "@/lib/youtube";

// Cada ação é uma porta pública (um POST que qualquer um pode mandar): confere o admin, valida a entrada
// e devolve só o que a tela mostra. O RLS barra a escrita de quem não é admin de novo, no banco.

export type AdminState =
  | {
      message?: string;
      done?: string;
      fieldErrors?: Partial<Record<string, string[]>>;
      values?: Record<string, string>;
      preview?: YoutubeVideo;
    }
  | undefined;

const GONE = "Esse registro não existe mais. Recarregue a página.";
const UNAVAILABLE = "Não deu para conferir agora. Tente de novo.";

/** O que foi digitado, para voltar nos campos depois de um erro. Campo repetido vira uma linha por valor. */
function typed(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const key of new Set(formData.keys())) {
    if (key.startsWith("$ACTION")) continue;
    values[key] = formData.getAll(key).filter((value) => typeof value === "string").join("\n");
  }
  return values;
}

function invalid(error: z.ZodError, formData: FormData): AdminState {
  const { formErrors, fieldErrors } = z.flattenError(error);
  return { message: formErrors[0], fieldErrors, values: typed(formData) };
}

const failed = (error: { code?: string; message?: string }, formData?: FormData): AdminState => ({
  message: adminErrorMessage(error),
  values: formData && typed(formData),
});

function saved(done: string): AdminState {
  revalidatePath("/admin", "layout");
  return { done };
}

// Níveis e categorias

export async function saveLevel(id: string | null, _: AdminState, formData: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  if (id !== null && !isId(id)) return { message: GONE };
  const parsed = levelSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const { error } = id
    ? await supabase.from("levels").update(parsed.data).eq("id", id)
    : await supabase.from("levels").insert(parsed.data);
  if (error) return failed(error, formData);
  return saved(id ? "Nível salvo." : "Nível criado.");
}

/** As questões de nivelamento do nível vão junto (cascata); temporadas e certificados impedem. */
export async function deleteLevel(id: string): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  if (!isId(id)) return { message: GONE };
  const { error } = await supabase.from("levels").delete().eq("id", id);
  if (error) return failed(error);
  return saved("Nível apagado.");
}

export async function saveCategory(id: string | null, _: AdminState, formData: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  if (id !== null && !isId(id)) return { message: GONE };
  const parsed = categorySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const { error } = id
    ? await supabase.from("categories").update(parsed.data).eq("id", id)
    : await supabase.from("categories").insert(parsed.data);
  if (error) return failed(error, formData);
  return saved(id ? "Categoria salva." : "Categoria criada.");
}

/** A categoria sai das temporadas que a usavam; as temporadas ficam. */
export async function deleteCategory(id: string): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  if (!isId(id)) return { message: GONE };
  const { error } = await supabase.from("categories").delete().eq("id", id);
  if (error) return failed(error);
  return saved("Categoria apagada.");
}

// Temporadas

/** Cria em rascunho, no fim da trilha do nível; o resto se preenche na página da temporada. */
export async function createSeason(_: AdminState, formData: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const parsed = newSeasonSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const last = await supabase
    .from("seasons")
    .select("position")
    .eq("level_id", parsed.data.level_id)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (last.error) return failed(last.error, formData);
  const { data, error } = await supabase
    .from("seasons")
    .insert({ ...parsed.data, position: (last.data?.position ?? 0) + 1 })
    .select("id")
    .single();
  if (error) return failed(error, formData);
  revalidatePath("/admin", "layout");
  redirect(`/admin/temporadas/${data.id}`);
}

export async function updateSeason(id: string, _: AdminState, formData: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  if (!isId(id)) return { message: GONE };
  const parsed = seasonSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error, formData);
  const categories = formData.getAll("categories");
  if (categories.length > 50) return { message: "Escolha no máximo 50 categorias.", values: typed(formData) };
  if (!categories.every(isId)) return { message: "Categoria inválida. Recarregue a página.", values: typed(formData) };

  const current = await supabase.from("seasons").select("status, exam_question_count").eq("id", id).maybeSingle();
  if (current.error) return failed(current.error, formData);
  if (!current.data) return { message: GONE };
  // Publicada: mais questões na prova só se o banco aguentar o sorteio (o dobro), senão o aluno trava.
  const count = { current: current.data.exam_question_count, next: parsed.data.exam_question_count };
  if (current.data.status === "published" && count.next > count.current) {
    const bank = await loadExamBank(supabase, id).catch(() => null);
    if (!bank) return { message: UNAVAILABLE, values: typed(formData) };
    const error = examCountError({ ...count, valid: bank.valid });
    if (error) return { fieldErrors: { exam_question_count: [error] }, values: typed(formData) };
  }

  const update = await supabase.from("seasons").update(parsed.data).eq("id", id);
  if (update.error) return failed(update.error, formData);
  // Categorias: tira as desmarcadas e põe as novas (as que ficaram não mudam, e o audit_log não enche).
  const removed = categories.length
    ? await supabase.from("season_categories").delete().eq("season_id", id).not("category_id", "in", `(${categories.join(",")})`)
    : await supabase.from("season_categories").delete().eq("season_id", id);
  if (removed.error) return failed(removed.error, formData);
  if (categories.length) {
    const added = await supabase
      .from("season_categories")
      .upsert(categories.map((category_id) => ({ season_id: id, category_id })), { onConflict: "season_id,category_id", ignoreDuplicates: true });
    if (added.error) return failed(added.error, formData);
  }
  return saved("Temporada salva.");
}

/** Publica só com o checklist completo, conferido aqui (a página também mostra, mas o POST pode vir de fora). */
export async function publishSeason(id: string): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  if (!isId(id)) return { message: GONE };
  const checklist = await loadChecklist(supabase, id).catch(() => null);
  if (!checklist) return { message: UNAVAILABLE };
  const missing = checklist.items.filter((item) => !item.ok);
  if (missing.length) return { message: `Ainda falta: ${missing.map((item) => `${item.label} (${item.detail})`).join("; ")}.` };

  const { error } = await supabase.from("seasons").update({ status: "published" }).eq("id", id);
  if (error) return failed(error);
  return saved("Temporada publicada: os alunos já podem vê-la.");
}

export async function unpublishSeason(id: string): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  if (!isId(id)) return { message: GONE };
  const { error } = await supabase.from("seasons").update({ status: "draft" }).eq("id", id);
  if (error) return failed(error);
  return saved("A temporada voltou para rascunho: os alunos não a veem mais.");
}

/** Só em rascunho: apagar leva junto, em cascata, os episódios, as questões e o progresso dos alunos nela. */
export async function deleteSeason(id: string): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  if (!isId(id)) return { message: GONE };
  const { data, error } = await supabase.from("seasons").delete().eq("id", id).eq("status", "draft").select("id");
  if (error) return failed(error);
  if (!data.length) return { message: "Só dá para apagar uma temporada em rascunho." };
  revalidatePath("/admin", "layout");
  redirect("/admin/temporadas");
}

// Episódios

/**
 * Episódio pelo link do YouTube. "Conferir" só consulta e devolve a prévia; "Adicionar" consulta de novo
 * (a prévia veio do navegador e pode ter sido trocada) e cria em rascunho, no fim da temporada. Se o link
 * mudou depois da prévia, devolve a prévia do novo em vez de criar.
 */
export async function addEpisode(seasonId: string, _: AdminState, formData: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  if (!isId(seasonId)) return { message: GONE };
  const values = { link: String(formData.get("link") ?? "") };
  const result = await lookupVideo(values.link);
  if (!result.ok) return { fieldErrors: { link: [youtubeErrorMessage(result.code)] }, values };
  const video = result.video;
  if (formData.get("intent") !== "add" || formData.get("previewed") !== video.id) return { preview: video, values };

  const last = await supabase
    .from("episodes")
    .select("position")
    .eq("season_id", seasonId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (last.error) return failed(last.error, formData);
  const { data, error } = await supabase
    .from("episodes")
    .insert({
      season_id: seasonId,
      position: (last.data?.position ?? 0) + 1,
      title: video.title,
      youtube_video_id: video.id,
      channel_name: video.channelName,
      channel_url: video.channelUrl,
      duration_s: video.durationS,
      thumbnail_url: video.thumbnailUrl,
      embeddable_checked_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error) return failed(error, formData);
  revalidatePath("/admin", "layout");
  redirect(`/admin/episodios/${data.id}`);
}

/** O trecho é conferido contra a duração guardada do vídeo (veio do YouTube no cadastro). */
export async function updateEpisode(id: string, _: AdminState, formData: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  if (!isId(id)) return { message: GONE };
  const current = await supabase.from("episodes").select("duration_s").eq("id", id).maybeSingle();
  if (current.error) return failed(current.error, formData);
  if (!current.data) return { message: GONE };
  const parsed = episodeSchema(current.data.duration_s).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const { error } = await supabase.from("episodes").update(parsed.data).eq("id", id);
  if (error) return failed(error, formData);
  return saved("Episódio salvo.");
}

/** Só em rascunho: apagar leva junto o vocabulário, o quiz e o progresso dos alunos no episódio. */
export async function deleteEpisode(id: string): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  if (!isId(id)) return { message: GONE };
  const { data, error } = await supabase.from("episodes").delete().eq("id", id).eq("status", "draft").select("season_id");
  if (error) return failed(error);
  const deleted = data[0];
  if (!deleted) return { message: "Só dá para apagar um episódio em rascunho." };
  revalidatePath("/admin", "layout");
  redirect(`/admin/temporadas/${deleted.season_id}`);
}

// Vocabulário e quiz do episódio

export async function saveVocabulary(episodeId: string, id: string | null, _: AdminState, formData: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  if (!isId(episodeId) || (id !== null && !isId(id))) return { message: GONE };
  const parsed = vocabularySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const { error } = id
    ? await supabase.from("vocabulary").update(parsed.data).eq("id", id)
    : await supabase.from("vocabulary").insert({ ...parsed.data, episode_id: episodeId });
  if (error) return failed(error, formData);
  return saved(id ? "Termo salvo." : "Termo adicionado.");
}

/** Os flashcards dos alunos com esse termo saem junto (cascata). */
export async function deleteVocabulary(id: string): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  if (!isId(id)) return { message: GONE };
  const { error } = await supabase.from("vocabulary").delete().eq("id", id);
  if (error) return failed(error);
  return saved("Termo apagado.");
}

/** Pergunta e gabarito juntos, pela função do banco, que confere de novo se a opção certa existe. */
export async function saveQuizQuestion(episodeId: string, id: string | null, _: AdminState, formData: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  if (!isId(episodeId) || (id !== null && !isId(id))) return { message: GONE };
  const parsed = quizQuestionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const { error } = await supabase.rpc("admin_save_quiz_question", { ...parsed.data, p_episode_id: episodeId, p_id: id ?? undefined });
  if (error) return failed(error, formData);
  return saved(id ? "Pergunta salva." : "Pergunta adicionada.");
}

export async function deleteQuizQuestion(id: string): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  if (!isId(id)) return { message: GONE };
  const { error } = await supabase.from("quiz_questions").delete().eq("id", id);
  if (error) return failed(error);
  return saved("Pergunta apagada.");
}

// Banco da prova e nivelamento

type Client = Awaited<ReturnType<typeof requireAdmin>>["supabase"];
type ExamScope = { p_season_id: string } | { p_placement_level_id: string };

/** Questão e gabarito juntos, pela função do banco, com a mesma regra de "válida" do sorteio. */
async function saveExamQuestion(supabase: Client, scope: ExamScope, id: string | null, formData: FormData): Promise<AdminState> {
  if (id !== null && !isId(id)) return { message: GONE };
  const parsed = examQuestionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const { error } = await supabase.rpc("admin_save_exam_question", { ...parsed.data, ...scope, p_id: id ?? undefined });
  if (error) return failed(error, formData);
  return saved(id ? "Questão salva." : "Questão adicionada.");
}

export async function saveSeasonExamQuestion(seasonId: string, id: string | null, _: AdminState, formData: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  if (!isId(seasonId)) return { message: GONE };
  return saveExamQuestion(supabase, { p_season_id: seasonId }, id, formData);
}

/** O nível vem do formulário: na edição, a questão pode mudar de nível. */
export async function savePlacementQuestion(id: string | null, _: AdminState, formData: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const level = formData.get("placement_level_id");
  if (!isId(level)) return { fieldErrors: { placement_level_id: ["Escolha o nível."] }, values: typed(formData) };
  return saveExamQuestion(supabase, { p_placement_level_id: level }, id, formData);
}

/** Temporada publicada: não apaga se o sorteio ficaria sem questões válidas (o aluno travaria na temporada). */
export async function deleteExamQuestion(id: string): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  if (!isId(id)) return { message: GONE };
  const question = await supabase
    .from("exam_questions")
    .select("season_id, type, options, seasons(status), exam_answer_keys(correct_option, accepted_answers)")
    .eq("id", id)
    .maybeSingle();
  if (question.error) return failed(question.error);
  if (!question.data) return { message: GONE };
  const { season_id: seasonId, seasons: season } = question.data;
  if (seasonId && season?.status === "published") {
    const bank = await loadExamBank(supabase, seasonId).catch(() => null);
    if (!bank) return { message: UNAVAILABLE };
    const error = examDeleteError(question.data, bank);
    if (error) return { message: error };
  }

  const { error } = await supabase.from("exam_questions").delete().eq("id", id);
  if (error) return failed(error);
  return saved("Questão apagada.");
}

// Denúncias

export async function closeReport(id: string, status: string): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const parsed = reportSchema.safeParse({ status });
  if (!isId(id) || !parsed.success) return { message: GONE };
  const { error } = await supabase
    .from("video_reports")
    .update({ status: parsed.data.status, resolved_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "open");
  if (error) return failed(error);
  return saved(parsed.data.status === "resolved" ? "Denúncia resolvida." : "Denúncia descartada.");
}

/** A marca de quebrado fica no episódio; o que o aluno vê com ela chega no catálogo e no player (Fases 4 e 5). */
export async function setEpisodeBroken(episodeId: string, broken: boolean): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  if (!isId(episodeId) || typeof broken !== "boolean") return { message: GONE };
  const { error } = await supabase.from("episodes").update({ is_broken: broken }).eq("id", episodeId);
  if (error) return failed(error);
  return saved(broken ? "Episódio marcado como quebrado." : "Marca de quebrado retirada.");
}
