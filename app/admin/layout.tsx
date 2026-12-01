import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Admin — EnglishFlix", robots: { index: false } };

const LINKS = [
  ["/admin", "Painel"],
  ["/admin/catalogo", "Níveis e categorias"],
  ["/admin/temporadas", "Temporadas"],
  ["/admin/nivelamento", "Nivelamento"],
  ["/admin/denuncias", "Denúncias"],
] as const;

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireAdmin();
  return (
    <div className="mx-auto grid w-full max-w-4xl content-start gap-6 px-4 py-6">
      <nav aria-label="Painel admin" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {LINKS.map(([href, label]) => (
          <Link key={href} href={href} className="py-2 underline-offset-4 hover:underline">
            {label}
          </Link>
        ))}
        <Link href="/" className="py-2 underline-offset-4 hover:underline sm:ml-auto">
          Voltar ao app
        </Link>
      </nav>
      {children}
    </div>
  );
}
