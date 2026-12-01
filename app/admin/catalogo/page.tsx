import type { Metadata } from "next";
import { deleteCategory, deleteLevel, saveCategory, saveLevel } from "@/app/admin/actions";
import { AdminForm, Checkbox, Field } from "@/components/admin-forms";
import { must } from "@/lib/admin-data";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Níveis e categorias — Admin" };

function LevelFields({ code, position }: { code?: string; position: number }) {
  return (
    <>
      <Field label="Código" name="code" defaultValue={code} hint="Letras maiúsculas e números, como B1 ou C2+." />
      <Field label="Ordem na trilha" name="position" type="number" defaultValue={position} />
    </>
  );
}

function CategoryFields({ name, slug, featured }: { name?: string; slug?: string; featured?: boolean }) {
  return (
    <>
      <Field label="Nome" name="name" defaultValue={name} />
      <Field label="Slug" name="slug" defaultValue={slug} optional hint="Vazio: gerado do nome (vida-diaria)." />
      <Checkbox label="Em destaque na home" name="featured" defaultChecked={featured} />
    </>
  );
}

export default async function CatalogPage() {
  const { supabase } = await requireAdmin();
  const [levels, categories] = await Promise.all([
    supabase.from("levels").select("id, code, position").order("position").then(must),
    supabase.from("categories").select("id, name, slug, featured").order("name").then(must),
  ]);

  return (
    <main className="grid gap-10">
      <h1 className="text-3xl font-semibold tracking-tight">Níveis e categorias</h1>

      <section className="grid gap-4" aria-labelledby="niveis">
        <h2 id="niveis" className="text-xl font-semibold">
          Níveis
        </h2>
        <p className="text-sm opacity-70">A ordem define a trilha: o aluno termina um nível antes de começar o seguinte.</p>
        <ul className="grid gap-2">
          {levels.map((level) => (
            <li key={level.id}>
              <details className="rounded-md border border-border px-3">
                <summary className="cursor-pointer py-3 font-medium">
                  <span>{level.code}</span> <span className="font-normal opacity-70">· ordem {level.position}</span>
                </summary>
                <div className="grid gap-6 pb-4">
                  <AdminForm action={saveLevel.bind(null, level.id)} label={`Editar o nível ${level.code}`} submit="Salvar">
                    <LevelFields code={level.code} position={level.position} />
                  </AdminForm>
                  <AdminForm
                    action={deleteLevel.bind(null, level.id)}
                    label={`Apagar o nível ${level.code}`}
                    submit="Apagar nível"
                    confirm={`Apagar o nível ${level.code}? As questões de nivelamento dele saem junto.`}
                  />
                </div>
              </details>
            </li>
          ))}
        </ul>
        <h3 className="font-semibold">Novo nível</h3>
        <AdminForm action={saveLevel.bind(null, null)} label="Novo nível" submit="Criar nível">
          <LevelFields position={(levels.at(-1)?.position ?? 0) + 1} />
        </AdminForm>
      </section>

      <section className="grid gap-4" aria-labelledby="categorias">
        <h2 id="categorias" className="text-xl font-semibold">
          Categorias
        </h2>
        <ul className="grid gap-2">
          {categories.map((category) => (
            <li key={category.id}>
              <details className="rounded-md border border-border px-3">
                <summary className="cursor-pointer py-3 font-medium">
                  <span>{category.name}</span>
                  {category.featured && <span className="font-normal opacity-70"> · em destaque</span>}
                </summary>
                <div className="grid gap-6 pb-4">
                  <AdminForm action={saveCategory.bind(null, category.id)} label={`Editar a categoria ${category.name}`} submit="Salvar">
                    <CategoryFields name={category.name} slug={category.slug} featured={category.featured} />
                  </AdminForm>
                  <AdminForm
                    action={deleteCategory.bind(null, category.id)}
                    label={`Apagar a categoria ${category.name}`}
                    submit="Apagar categoria"
                    confirm={`Apagar a categoria ${category.name}? As temporadas continuam, só sem ela.`}
                  />
                </div>
              </details>
            </li>
          ))}
        </ul>
        <h3 className="font-semibold">Nova categoria</h3>
        <AdminForm action={saveCategory.bind(null, null)} label="Nova categoria" submit="Criar categoria">
          <CategoryFields />
        </AdminForm>
      </section>
    </main>
  );
}
