import { z } from "zod";

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set(["youtube.com", "youtube-nocookie.com"]);

/** ID do vídeo a partir do link que o admin cola (watch, youtu.be, shorts, embed) ou do próprio ID. */
export function youtubeVideoId(input: string): string | null {
  const text = input.trim();
  if (VIDEO_ID.test(text)) return text;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m)\./, "");
  const id =
    host === "youtu.be"
      ? url.pathname.split("/")[1]
      : YOUTUBE_HOSTS.has(host)
        ? (url.searchParams.get("v") ?? /^\/(?:shorts|embed|live)\/([^/]+)/.exec(url.pathname)?.[1])
        : undefined;
  return id && VIDEO_ID.test(id) ? id : null;
}

/** Duração ISO 8601 do YouTube ("PT1H2M3S") em segundos; null se o formato for outro. */
export function isoDurationSeconds(iso: string): number | null {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso);
  if (!match) return null;
  const [days, hours, minutes, seconds] = match.slice(1).map((part) => Number(part ?? 0));
  return (days ?? 0) * 86_400 + (hours ?? 0) * 3_600 + (minutes ?? 0) * 60 + (seconds ?? 0);
}

// Resposta do videos.list (part=snippet,contentDetails,status): validada, porque vem de fora.
const videosResponse = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      snippet: z.object({
        title: z.string(),
        channelId: z.string(),
        channelTitle: z.string(),
        liveBroadcastContent: z.string().optional(),
        thumbnails: z.record(z.string(), z.object({ url: z.string() })).optional(),
      }),
      contentDetails: z.object({ duration: z.string() }),
      status: z.object({ privacyStatus: z.string(), embeddable: z.boolean() }),
    }),
  ),
});

export interface YoutubeVideo {
  id: string;
  title: string;
  channelName: string;
  channelUrl: string;
  durationS: number;
  thumbnailUrl: string | null;
}

export type YoutubeError =
  | "invalid_link"
  | "video_not_found"
  | "video_private"
  | "video_not_embeddable"
  | "video_live"
  | "youtube_unavailable"
  | "youtube_not_configured";

const THUMBNAIL_SIZES = ["maxres", "standard", "high", "medium", "default"];

/**
 * Confere o vídeo na YouTube Data API (1 unidade da cota por chamada) e devolve o que o episódio guarda.
 * Recusa vídeo inexistente, privado, sem incorporação ou ao vivo. A chave fica só no servidor.
 */
export async function lookupVideo(link: string): Promise<{ ok: true; video: YoutubeVideo } | { ok: false; code: YoutubeError }> {
  const id = youtubeVideoId(link);
  if (!id) return { ok: false, code: "invalid_link" };
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return { ok: false, code: "youtube_not_configured" };

  // YOUTUBE_API_URL existe só para o E2E apontar para um YouTube simulado.
  const api = process.env.YOUTUBE_API_URL ?? "https://www.googleapis.com/youtube/v3";
  const url = `${api}/videos?${new URLSearchParams({ part: "snippet,contentDetails,status", id, key })}`;
  const response = await fetch(url, { cache: "no-store" }).catch(() => null);
  const parsed = response?.ok ? videosResponse.safeParse(await response.json().catch(() => null)) : null;
  if (!parsed?.success) return { ok: false, code: "youtube_unavailable" };

  const item = parsed.data.items[0];
  if (!item) return { ok: false, code: "video_not_found" };
  if (item.status.privacyStatus === "private") return { ok: false, code: "video_private" };
  if (!item.status.embeddable) return { ok: false, code: "video_not_embeddable" };
  const durationS = isoDurationSeconds(item.contentDetails.duration);
  if (!durationS || (item.snippet.liveBroadcastContent ?? "none") !== "none") return { ok: false, code: "video_live" };

  const thumbnails = item.snippet.thumbnails ?? {};
  const thumbnail = THUMBNAIL_SIZES.map((size) => thumbnails[size]?.url).find((u) => u?.startsWith("https://"));
  return {
    ok: true,
    video: {
      id,
      title: item.snippet.title.slice(0, 160),
      channelName: item.snippet.channelTitle.slice(0, 120),
      channelUrl: `https://www.youtube.com/channel/${encodeURIComponent(item.snippet.channelId)}`,
      durationS,
      thumbnailUrl: thumbnail ?? null,
    },
  };
}

const MESSAGES: Record<YoutubeError, string> = {
  invalid_link: "Cole um link do YouTube (youtube.com/watch?v=... ou youtu.be/...).",
  video_not_found: "Vídeo não encontrado. Confira o link.",
  video_private: "O vídeo é privado. Só vídeos públicos ou não listados podem virar episódio.",
  video_not_embeddable: "O dono do vídeo não permite que ele seja tocado em outros sites.",
  video_live: "Transmissão ao vivo não pode virar episódio.",
  youtube_unavailable: "Não deu para consultar o YouTube agora. Tente de novo.",
  youtube_not_configured: "Falta configurar a chave da API do YouTube (YOUTUBE_API_KEY).",
};

export const youtubeErrorMessage = (code: YoutubeError): string => MESSAGES[code];
