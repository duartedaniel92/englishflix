"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { adminErrorMessage, categorySchema, levelSchema } from "@/lib/admin-rules";
import { requireAdmin } from "@/lib/auth";
import type { YoutubeVideo } from "@/lib/youtube";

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
const isId = (id: unknown): id is string => z.uuid().safeParse(id).success;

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

