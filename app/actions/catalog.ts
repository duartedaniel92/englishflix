"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isId } from "@/lib/admin-rules";
import { requireSession } from "@/lib/auth";
import { catalogErrorMessage } from "@/lib/catalog-rules";

/** Resultado das ações do catálogo. Com ok false, o cliente desfaz a mudança otimista e mostra a mensagem. */
export type CatalogResult = { ok: true } | { ok: false; message: string };

/** "Começar pelo B1": libera a primeira temporada publicada da trilha e leva a ela. Repetir não muda nada. */
export async function startTrack(): Promise<CatalogResult> {
  const { supabase } = await requireSession();
  const { data, error } = await supabase.rpc("start_track");
  if (error) return { ok: false, message: catalogErrorMessage(error) };
  // A home guardada no navegador (botão Voltar) ainda mostraria "Começar".
  revalidatePath("/");
  redirect(`/temporadas/${data}`);
}

/**
 * Põe (saved true) ou tira (saved false) a temporada da Minha lista. Como toda Server Action, é um POST
 * público: os argumentos chegam como o cliente mandar. O RLS só deixa pôr temporada visível e tirar da própria lista.
 */
export async function toggleMyList(seasonId: string, saved: boolean): Promise<CatalogResult> {
  const { supabase, userId } = await requireSession();
  if (!isId(seasonId) || typeof saved !== "boolean") return { ok: false, message: "Temporada inválida. Recarregue a página." };

  const { error } = saved
    ? await supabase.from("my_list").insert({ season_id: seasonId })
    : await supabase.from("my_list").delete().eq("user_id", userId).eq("season_id", seasonId);
  // 23505: já estava na lista (outra aba, clique repetido); o pedido está cumprido.
  if (error && error.code !== "23505") return { ok: false, message: catalogErrorMessage(error) };
  // Toda revalidação devolve a página atual de novo na mesma resposta: o botão otimista assenta no que o banco gravou.
  revalidatePath("/");
  return { ok: true };
}
