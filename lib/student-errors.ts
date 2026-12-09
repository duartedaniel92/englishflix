// Erros das funções do aluno: o banco lança um código em inglês na mensagem (ARCHITECTURE, "Erros das
// funções"); a tela mostra o texto em PT-BR, sem detalhe interno. Contrato único { code, message }.

export interface StudentError {
  code: string;
  message: string;
}

const MESSAGES: Record<string, string> = {
  not_authenticated: "Sua sessão expirou. Entre de novo.",
  track_unavailable: "Ainda não há temporadas publicadas. Volte em breve.",
  episode_unavailable: "Esse episódio não está liberado para você.",
  quiz_unavailable: "Esse episódio ainda não tem quiz.",
  season_locked: "Essa temporada ainda está bloqueada.",
  exam_in_progress: "Você tem outra prova aberta. Termine-a antes.",
  exam_cooldown: "Espere o fim do intervalo para tentar a prova de novo.",
  exam_not_eligible: "Conclua mais episódios para liberar a prova.",
  exam_unavailable: "A prova desta temporada ainda não está pronta.",
  attempt_not_open: "Essa tentativa já foi enviada.",
  placement_done: "Você já fez ou recusou o nivelamento.",
  placement_unavailable: "O nivelamento ainda não está disponível. Comece pelo B1.",
  flashcard_unavailable: "Essa carta não está disponível para você.",
  invalid_grade: "Resposta inválida. Tente de novo.",
  certificate_not_eligible: "Conclua todas as temporadas do nível para emitir o certificado.",
  attempt_not_found: "Essa tentativa não existe ou ainda não foi enviada.",
};

export const GENERIC_STUDENT_ERROR = "Algo deu errado. Tente de novo em instantes.";

/** Erro do PostgREST (ou qualquer falha) para o formato da tela. Código desconhecido vira mensagem genérica. */
export function studentError(error: { code?: string; message?: string } | null | undefined): StudentError {
  const code = error?.message && error.message in MESSAGES ? error.message : "unknown";
  return { code, message: MESSAGES[code] ?? GENERIC_STUDENT_ERROR };
}
