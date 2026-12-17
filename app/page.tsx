import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/app/actions/auth";
import { ROW_TITLES, SeasonRow, SeasonRowsSkeleton } from "@/components/catalog";
import { StartTrackButton } from "@/components/start-track-button";
import { getSession, requireSession } from "@/lib/auth";
import { loadCatalog, loadContinueWatching, loadSeasonList } from "@/lib/catalog-data";

// O preenchimento dá 44 px de toque até ao "Sair"; a margem negativa do menu deixa o texto alinhado com a página.
const MENU_ITEM = "px-2.5 py-3 underline-offset-4 hover:underline";

export default async function Home({ searchParams }: PageProps<"/">) {
  const session = await getSession();

  if (!session) {
    const { conta } = await searchParams;
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-4 px-6 py-16">
        {conta === "excluida" && <p role="status">Sua conta foi excluída.</p>}
        <h1 className="text-4xl font-semibold tracking-tight">EnglishFlix</h1>
        <p className="text-lg">Inglês do B1 ao C2 com vídeos reais, tarefas e provas.</p>
        <div className="flex gap-4">
          <Link href="/cadastro" className="rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground">
            Criar conta
          </Link>
          <Link href="/entrar" className="px-4 py-2 underline">
            Entrar
          </Link>
        </div>
      </main>
    );
  }

  // O RLS só devolve o perfil do próprio aluno.
  const { data: profile } = await session.supabase.from("profiles").select("display_name").eq("id", session.userId).single();
  return (
    <main className="mx-auto grid w-full max-w-5xl content-start gap-8 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6">
        <h1 className="text-3xl font-semibold tracking-tight wrap-anywhere">Olá, {profile?.display_name || "aluno"}</h1>
        <nav aria-label="Menu" className="-mx-2.5 flex text-sm">
          <Link href="/busca" className={MENU_ITEM}>
            Buscar
          </Link>
          <Link href="/revisao" className={MENU_ITEM}>
            Revisão
          </Link>
          <Link href="/perfil" className={MENU_ITEM}>
            Perfil
          </Link>
          <form action={signOut}>
            <button type="submit" className={MENU_ITEM}>
              Sair
            </button>
          </form>
        </nav>
      </div>
      {/* O nome e o menu aparecem na hora; as fileiras, quando o banco responder. */}
      <Suspense fallback={<SeasonRowsSkeleton />}>
        <HomeRows />
      </Suspense>
    </main>
  );
}

/** Fileiras da home. As vazias somem, menos a Minha lista, que diz como guardar uma temporada. */
async function HomeRows() {
  const { supabase } = await requireSession();
  const [{ seasons, categories }, continueWatching, recommended, launches, popular, myList] = await Promise.all([
    loadCatalog(supabase),
    loadContinueWatching(supabase),
    loadSeasonList(supabase, "recommended_seasons"),
    loadSeasonList(supabase, "launch_seasons"),
    loadSeasonList(supabase, "popular_seasons"),
    loadSeasonList(supabase, "my_list_seasons"),
  ]);
  const first = seasons[0];
  if (!first) return <p>Ainda não há temporada publicada. Volte em breve.</p>;

  const started = seasons.some((season) => season.state !== "locked");
  return (
    <>
      {!started && (
        <section aria-labelledby="comecar" className="grid gap-3">
          <h2 id="comecar" className="text-xl font-semibold">
            Comece sua trilha
          </h2>
          <p>A primeira temporada abre agora. As outras abrem uma a uma, quando você passa na prova da anterior.</p>
          <StartTrackButton label={`Começar pelo ${first.level_code}`} />
        </section>
      )}
      <SeasonRow title={ROW_TITLES.continueWatching} seasons={continueWatching} />
      <SeasonRow title={ROW_TITLES.recommended} seasons={recommended} />
      <SeasonRow title={ROW_TITLES.featured} seasons={seasons.filter((season) => season.featured)} />
      <SeasonRow title={ROW_TITLES.launches} seasons={launches} />
      <SeasonRow title={ROW_TITLES.popular} seasons={popular} />
      <SeasonRow title={ROW_TITLES.myList} seasons={myList} empty={<p>Toque em Minha lista na página de uma temporada para guardá-la aqui.</p>} />
      {categories.map(({ name, slug }) => (
        <SeasonRow key={slug} title={name} seasons={seasons.filter((season) => season.category_slugs.includes(slug))} />
      ))}
    </>
  );
}
