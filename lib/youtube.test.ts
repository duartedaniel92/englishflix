import { afterEach, describe, expect, it, vi } from "vitest";
import { isoDurationSeconds, lookupVideo, youtubeVideoId } from "./youtube";

const ID = "dQw4w9WgXcQ";

/** Resposta do videos.list no formato da API (part=snippet,contentDetails,status). */
function apiVideo(overrides: { privacyStatus?: string; embeddable?: boolean; duration?: string; live?: string } = {}) {
  return {
    kind: "youtube#videoListResponse",
    items: [
      {
        kind: "youtube#video",
        id: ID,
        snippet: {
          title: "How to talk about your daily routine",
          channelId: "UC1234567890abcdefghijkl",
          channelTitle: "Canal de Inglês",
          liveBroadcastContent: overrides.live ?? "none",
          thumbnails: {
            default: { url: `https://i.ytimg.com/vi/${ID}/default.jpg`, width: 120, height: 90 },
            high: { url: `https://i.ytimg.com/vi/${ID}/hqdefault.jpg`, width: 480, height: 360 },
          },
        },
        contentDetails: { duration: overrides.duration ?? "PT12M34S" },
        status: { uploadStatus: "processed", privacyStatus: overrides.privacyStatus ?? "public", embeddable: overrides.embeddable ?? true },
      },
    ],
  };
}

function stubApi(body: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("link do YouTube", () => {
  it("acha o ID nos formatos de link comuns e no ID puro", () => {
    for (const link of [
      `https://www.youtube.com/watch?v=${ID}`,
      `https://youtube.com/watch?v=${ID}&t=42s`,
      `https://m.youtube.com/watch?v=${ID}`,
      `https://youtu.be/${ID}?si=abc`,
      `https://www.youtube.com/shorts/${ID}`,
      `https://www.youtube.com/embed/${ID}`,
      `https://www.youtube-nocookie.com/embed/${ID}`,
      `https://www.youtube.com/live/${ID}`,
      `HTTPS://youtu.be/${ID}`,
      ` ${ID} `,
    ]) {
      expect(youtubeVideoId(link)).toBe(ID);
    }
  });

  it("aceita o link sem https://, no formato que a dica do formulário mostra", () => {
    for (const link of [
      `youtu.be/${ID}`,
      `youtube.com/watch?v=${ID}`,
      `www.youtube.com/watch?v=${ID}`,
      `m.youtube.com/watch?v=${ID}`,
      `youtube.com/shorts/${ID}`,
    ]) {
      expect(youtubeVideoId(link)).toBe(ID);
    }
  });

  it("recusa o que não é vídeo do YouTube", () => {
    for (const link of [
      "https://vimeo.com/123456",
      "vimeo.com/123456",
      "https://www.youtube.com/watch?v=curto",
      "https://evil.com/watch?v=" + ID,
      "evil.com/watch?v=" + ID,
      "não é link",
      "",
    ]) {
      expect(youtubeVideoId(link)).toBeNull();
    }
  });

  it("recusa texto com mais de 300 caracteres", () => {
    const link = `https://youtu.be/${ID}?si=`;
    expect(youtubeVideoId(link.padEnd(300, "a"))).toBe(ID);
    expect(youtubeVideoId(link.padEnd(301, "a"))).toBeNull();
  });
});

describe("duração ISO 8601", () => {
  it("converte para segundos", () => {
    expect(isoDurationSeconds("PT1H2M3S")).toBe(3723);
    expect(isoDurationSeconds("PT45S")).toBe(45);
    expect(isoDurationSeconds("PT10M")).toBe(600);
    expect(isoDurationSeconds("P1DT2H3M4S")).toBe(93784);
    expect(isoDurationSeconds("P0D")).toBe(0);
    expect(isoDurationSeconds("10 minutos")).toBeNull();
  });
});

describe("consulta do vídeo", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("devolve os metadados de um vídeo público que pode ser incorporado", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "chave-de-teste");
    const fetchMock = stubApi(apiVideo());

    await expect(lookupVideo(`https://youtu.be/${ID}`)).resolves.toEqual({
      ok: true,
      video: {
        id: ID,
        title: "How to talk about your daily routine",
        channelName: "Canal de Inglês",
        channelUrl: "https://www.youtube.com/channel/UC1234567890abcdefghijkl",
        durationS: 754,
        thumbnailUrl: `https://i.ytimg.com/vi/${ID}/hqdefault.jpg`,
      },
    });
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(`id=${ID}`);
  });

  it("recusa vídeo inexistente, privado, sem incorporação, ao vivo ou com duração ilegível", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "chave-de-teste");
    const cases: [unknown, string][] = [
      [{ items: [] }, "video_not_found"],
      [apiVideo({ privacyStatus: "private" }), "video_private"],
      [apiVideo({ embeddable: false }), "video_not_embeddable"],
      [apiVideo({ live: "live", duration: "P0D" }), "video_live"],
      [apiVideo({ live: "upcoming" }), "video_live"],
      [apiVideo({ duration: "P0D" }), "video_live"],
      [apiVideo({ duration: "P1W" }), "video_duration_unknown"],
      [apiVideo({ duration: "PT1.5S" }), "video_duration_unknown"],
    ];
    for (const [body, code] of cases) {
      stubApi(body);
      await expect(lookupVideo(ID)).resolves.toEqual({ ok: false, code });
    }
  });

  it("não chama a API com link inválido ou sem a chave, e trata a API fora do ar", async () => {
    const fetchMock = stubApi(apiVideo());
    vi.stubEnv("YOUTUBE_API_KEY", "");
    await expect(lookupVideo(ID)).resolves.toEqual({ ok: false, code: "youtube_not_configured" });
    vi.stubEnv("YOUTUBE_API_KEY", "chave-de-teste");
    await expect(lookupVideo("https://vimeo.com/1")).resolves.toEqual({ ok: false, code: "invalid_link" });
    expect(fetchMock).not.toHaveBeenCalled();

    stubApi({ error: { code: 403 } }, 403);
    await expect(lookupVideo(ID)).resolves.toEqual({ ok: false, code: "youtube_unavailable" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("rede")));
    await expect(lookupVideo(ID)).resolves.toEqual({ ok: false, code: "youtube_unavailable" });
  });

  it("manda a chave no cabeçalho, fora da URL, que pode parar em log", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "chave-de-teste");
    const fetchMock = stubApi(apiVideo());
    await lookupVideo(ID);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).not.toContain("key=");
    expect(String(url)).not.toContain("chave-de-teste");
    expect(new Headers(init?.headers).get("x-goog-api-key")).toBe("chave-de-teste");
  });

  it("desiste da consulta lenta e trata como YouTube fora do ar", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "chave-de-teste");
    const fetchMock = vi.fn().mockRejectedValue(new DOMException("timeout", "TimeoutError"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(lookupVideo(ID)).resolves.toEqual({ ok: false, code: "youtube_unavailable" });
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it("só usa YOUTUBE_API_URL quando ela aponta para a própria máquina", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "chave-de-teste");
    const fetchMock = stubApi(apiVideo());
    for (const api of ["https://evil.example/youtube/v3", "ftp://127.0.0.1:3999/youtube/v3", "http://127.0.0.1:3999/youtube/v3"]) {
      vi.stubEnv("YOUTUBE_API_URL", api);
      await lookupVideo(ID);
    }
    expect(fetchMock.mock.calls.map(([url]) => String(url).split("?")[0])).toEqual([
      "https://www.googleapis.com/youtube/v3/videos",
      "https://www.googleapis.com/youtube/v3/videos",
      "http://127.0.0.1:3999/youtube/v3/videos",
    ]);
  });
});
