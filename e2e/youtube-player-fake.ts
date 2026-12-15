import type { BrowserContext, Page } from "@playwright/test";

// Player do YouTube imitado: o teste não sai para a internet e controla o tempo e o estado do vídeo.

interface FakeOptions {
  videoId: string;
  host?: string;
  playerVars?: Record<string, string | number>;
  events?: {
    onReady?: (event: { data: number; target: FakePlayer }) => void;
    onStateChange?: (event: { data: number; target: FakePlayer }) => void;
    onError?: (event: { data: number; target: FakePlayer }) => void;
  };
}

interface FakePlayer {
  getCurrentTime(): number;
  destroy(): void;
}

interface FakeWindow {
  YT?: { Player: unknown };
  onYouTubeIframeAPIReady?: () => void;
  __youtube?: { options: FakeOptions; time: number; setState(state: number): void; error(code: number): void };
}

/**
 * Roda no navegador no lugar de https://www.youtube.com/iframe_api: define YT.Player, troca o elemento por um
 * iframe do host pedido e guarda em window.__youtube as opções, o tempo do vídeo e como mudar o estado.
 * Vai como texto para o navegador: nada de fora da função pode ser usado aqui dentro.
 */
export function fakeYouTubeIframeApi() {
  const page = window as unknown as FakeWindow;
  // Chamada com `new`: devolver um objeto faz dele o player.
  function Player(element: HTMLElement, options: FakeOptions): FakePlayer {
    const iframe = document.createElement("iframe");
    iframe.src = `${options.host ?? "https://www.youtube.com"}/embed/${options.videoId}`;
    iframe.title = "YouTube video player";
    element.replaceWith(iframe);
    const player = { getCurrentTime: () => page.__youtube?.time ?? 0, destroy: () => iframe.remove() };
    page.__youtube = {
      options,
      time: 0,
      setState: (data) => options.events?.onStateChange?.({ data, target: player }),
      error: (data) => options.events?.onError?.({ data, target: player }),
    };
    setTimeout(() => options.events?.onReady?.({ data: -1, target: player }));
    return player;
  }
  page.YT = { Player };
  page.onYouTubeIframeAPIReady?.();
}

const SVG = '<svg xmlns="http://www.w3.org/2000/svg"/>';

/** Responde pelo YouTube: a IFrame API imitada, o iframe vazio e as miniaturas. A CSP é conferida antes dos pedidos. */
export async function routeYouTube(target: Page | BrowserContext) {
  await target.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({ contentType: "text/javascript", body: `(${fakeYouTubeIframeApi.toString()})();` }),
  );
  await target.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>YouTube</title>" }));
  await target.route("https://i.ytimg.com/**", (route) => route.fulfill({ contentType: "image/svg+xml", body: SVG }));
}

const STATES = { playing: 1, paused: 2, ended: 0 } as const;

/** O que o teste lê e controla do player imitado na página. */
export function fakePlayer(page: Page) {
  return {
    options: () => page.evaluate(() => (window as unknown as FakeWindow).__youtube?.options ?? null),
    /** Põe o vídeo no segundo `videoTime` (do vídeo inteiro) e muda o estado, como o YouTube avisa. */
    at: (videoTime: number, state: keyof typeof STATES) =>
      page.evaluate(
        ([time, data]) => {
          const youtube = (window as unknown as FakeWindow).__youtube;
          if (!youtube) throw new Error("o player ainda não foi criado");
          youtube.time = time;
          youtube.setState(data);
        },
        [videoTime, STATES[state]] as const,
      ),
    /** O YouTube avisa que não conseguiu tocar o vídeo (150: o dono não deixa incorporar). */
    error: (code: number) => page.evaluate((data) => (window as unknown as FakeWindow).__youtube?.error(data), code),
  };
}
