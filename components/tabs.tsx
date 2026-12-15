"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";

/**
 * Abas acessíveis (padrão do WAI-ARIA): a aba focada abre na hora; setas trocam (com volta), Home e End vão às pontas.
 * Todos os painéis ficam montados, os outros escondidos: o que o aluno digitou numa aba fica quando ele troca.
 */
export function Tabs({ label, tabs }: { label: string; tabs: { id: string; title: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(tabs[0]?.id);
  const list = useRef<HTMLDivElement>(null);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = tabs.findIndex((tab) => tab.id === active);
    const target: Record<string, number> = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    const next = tabs[target[event.key] ?? -1];
    if (!next) return;
    event.preventDefault();
    setActive(next.id);
    list.current?.querySelector<HTMLElement>(`#aba-${next.id}`)?.focus();
  }

  return (
    <div className="grid gap-4">
      <div role="tablist" aria-label={label} ref={list} onKeyDown={onKeyDown} className="flex overflow-x-auto border-b border-border">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`aba-${tab.id}`}
            aria-controls={`painel-${tab.id}`}
            aria-selected={tab.id === active}
            tabIndex={tab.id === active ? 0 : -1}
            onClick={() => setActive(tab.id)}
            className="-mb-px min-h-11 shrink-0 border-b-2 border-transparent px-4 font-medium opacity-70 outline-none focus-visible:ring-2 focus-visible:ring-ring aria-selected:border-primary aria-selected:opacity-100"
          >
            {tab.title}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`painel-${tab.id}`}
          aria-labelledby={`aba-${tab.id}`}
          hidden={tab.id !== active}
          tabIndex={0}
          className="grid content-start gap-4 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {tab.content}
        </div>
      ))}
    </div>
  );
}
