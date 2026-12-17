import { unstable_rethrow } from "next/navigation";

export const OFFLINE = "Não deu para salvar. Confira sua conexão e tente de novo.";

/**
 * Sem rede, a chamada da Server Action falha no navegador, e o React troca a página pelo error.tsx: o texto digitado
 * some e o vídeo para. Embrulhada aqui, a ação devolve o estado de falha e a página fica como estava.
 */
export function offlineSafe<S>(action: (state: S, form: FormData) => Promise<S>, offline: (form: FormData) => NoInfer<S>) {
  return async (state: S, form: FormData): Promise<S> => {
    try {
      return await action(state, form);
    } catch (failure) {
      unstable_rethrow(failure);
      return offline(form);
    }
  };
}
