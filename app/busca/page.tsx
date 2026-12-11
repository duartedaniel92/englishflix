import type { Metadata } from "next";
import Link from "next/link";
import { SeasonGrid } from "@/components/catalog";
import { requireSession } from "@/lib/auth";
import { loadCatalog, searchSeasons } from "@/lib/catalog-data";
import { parseSearchParams, searchView } from "@/lib/catalog-rules";

export const metadata: Metadata = { title: "Buscar — EnglishFlix" };

const LABEL = "grid gap-1.5 text-sm font-medium";
const FIELD =
  "min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring";

// Sem Suspense nem loading.tsx: o que chega depois de um esqueleto só aparece com JavaScript, e a busca funciona sem ele.
export default async function SearchPage({ searchParams }: PageProps<"/busca">) {
  const { supabase } = await requireSession();
  const filters = parseSearchParams(await searchParams);
  const [catalog, found] = await Promise.all([loadCatalog(supabase), filters.q ? searchSeasons(supabase, filters.q) : null]);
  const { levels, level, category, results } = searchView(catalog, filters, found ?? catalog.seasons);

  return (
    <main className="mx-auto grid w-full max-w-5xl content-start gap-8 px-4 py-6 sm:px-6">
      <div className="grid justify-items-start">
        <Link href="/" className="-mx-2.5 px-2.5 py-3 text-sm underline">
          Início
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">Buscar</h1>
      </div>
      {/* GET simples: o endereço guarda a busca. A key refaz os campos quando os filtros mudam sem recarregar ("Limpar a busca"). */}
      <form
        key={JSON.stringify(filters)}
        action="/busca"
        role="search"
        className="grid items-end gap-4 sm:grid-cols-[2fr_1fr_1fr_auto]"
      >
        <label className={LABEL}>
          Título, canal ou tema
          <input type="search" name="q" defaultValue={filters.q} maxLength={100} className={FIELD} />
        </label>
        <label className={LABEL}>
          Nível
          <select name="nivel" defaultValue={level} className={FIELD}>
            <option value="">Todos os níveis</option>
            {levels.map((code) => (
              <option key={code}>{code}</option>
            ))}
          </select>
        </label>
        <label className={LABEL}>
          Categoria
          <select name="categoria" defaultValue={category} className={FIELD}>
            <option value="">Todas as categorias</option>
            {catalog.categories.map(({ name, slug }) => (
              <option key={slug} value={slug}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="h-11 rounded-md bg-primary px-4 font-medium text-primary-foreground">
          Buscar
        </button>
      </form>

      <section aria-labelledby="resultados" className="grid min-w-0 gap-4">
        <h2 id="resultados" className="text-xl font-semibold wrap-anywhere">
          {filters.q ? `Resultados para “${filters.q}”` : "Temporadas"}
        </h2>
        <SeasonGrid
          seasons={results}
          empty={
            catalog.seasons.length ? (
              <div className="grid justify-items-start">
                <p>Nada encontrado. Tente outra palavra ou menos filtros.</p>
                <Link href="/busca" className="py-3 underline">
                  Limpar a busca
                </Link>
              </div>
            ) : (
              <p>Ainda não há temporada publicada. Volte em breve.</p>
            )
          }
        />
      </section>
    </main>
  );
}
