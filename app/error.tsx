"use client";

/** Página que não carregou (o banco não respondeu, por exemplo): avisa sem detalhe técnico e deixa tentar de novo. */
export default function PageError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto grid w-full max-w-2xl content-start gap-4 px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Não deu para carregar</h1>
      <p>Algo deu errado do nosso lado. Tente de novo em instantes.</p>
      <div>
        <button type="button" onClick={() => retry()} className="h-11 rounded-md bg-primary px-4 font-medium text-primary-foreground">
          Tentar de novo
        </button>
      </div>
    </main>
  );
}
