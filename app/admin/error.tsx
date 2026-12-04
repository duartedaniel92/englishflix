"use client";

/** Leitura do painel que falhou (o banco não respondeu): diz o que houve e deixa tentar de novo. */
export default function AdminError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="grid gap-4">
      <h1 className="text-3xl font-semibold tracking-tight">Não deu para carregar</h1>
      <p>O painel não conseguiu falar com o banco agora. Nada do que já estava salvo se perdeu.</p>
      <div>
        <button type="button" onClick={() => retry()} className="h-11 rounded-md bg-primary px-4 font-medium text-primary-foreground">
          Tentar de novo
        </button>
      </div>
    </main>
  );
}
