// YouTube Data API simulada para o E2E do CI (o app aponta para ela com YOUTUBE_API_URL).
// Responde só ao videos.list, com o mesmo formato da API real, para três vídeos conhecidos.
import { createServer } from "node:http";

const PORT = 3999;

const video = (id, { privacyStatus = "public", embeddable = true } = {}) => ({
  id,
  snippet: {
    title: "Daily Routines in English",
    channelId: "UCe2eTestChannel000000000",
    channelTitle: "Canal de Teste",
    liveBroadcastContent: "none",
    thumbnails: { high: { url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` } },
  },
  contentDetails: { duration: "PT5M30S" },
  status: { privacyStatus, embeddable },
});

const VIDEOS = {
  e2eVideo001: video("e2eVideo001"),
  e2ePrivat01: video("e2ePrivat01", { privacyStatus: "private" }),
  e2eNoEmbed1: video("e2eNoEmbed1", { embeddable: false }),
};

createServer((request, response) => {
  const url = new URL(request.url ?? "/", `http://127.0.0.1:${PORT}`);
  if (url.pathname === "/health") return response.end("ok");
  // Como a API real, exige a chave; o app a manda no cabeçalho X-Goog-Api-Key (o Node entrega em minúsculas).
  if (url.pathname !== "/youtube/v3/videos" || !request.headers["x-goog-api-key"]) {
    response.writeHead(400).end();
    return;
  }
  const item = VIDEOS[url.searchParams.get("id") ?? ""];
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify({ items: item ? [item] : [] }));
}).listen(PORT, "127.0.0.1");
