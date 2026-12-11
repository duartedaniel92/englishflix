/** Duração do vídeo como o YouTube mostra: 5:30, ou 1:02:03 quando passa de uma hora. */
export function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = String(seconds % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

const DATE_TIME = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

/** Data e hora de Brasília, como 10/12/2026, 22:30. */
export function formatDateTime(date: Date): string {
  return DATE_TIME.format(date);
}
