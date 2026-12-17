"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Thumbnail } from "@/components/thumbnail";
import { formatDuration } from "@/lib/format";
import {
  clipPosition,
  keepPendingAfter,
  parsePending,
  pendingKey,
  resumePoint,
  SAVE_EVERY_MS,
  shouldSendPending,
  watchedPct,
  type PendingProgress,
} from "@/lib/player-rules";

// Só o que o player usa da IFrame API do YouTube, declarado à mão (sem dependência nova).
interface YouTubePlayer {
  getCurrentTime(): number;
  destroy(): void;
}

interface YouTubeEvent {
  data: number;
  target: YouTubePlayer;
}

interface YouTubeApi {
  Player: new (
    element: HTMLElement,
    options: {
      host: string;
      videoId: string;
      width: string;
      height: string;
      playerVars: Record<string, number | string>;
      events: Record<"onReady" | "onStateChange" | "onError", (event: YouTubeEvent) => void>;
    },
  ) => YouTubePlayer;
}

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const ENDED = 0;
const PLAYING = 1;
const PAUSED = 2;

const SAVED = "Progresso salvo.";
const OFFLINE = "Sem conexão. O progresso fica guardado neste aparelho e sobe quando a rede voltar.";
const LOAD_ERROR = "O player do YouTube não carregou. Confira sua conexão e tente de novo.";
const VIDEO_ERROR = "O YouTube não conseguiu abrir este vídeo. Se continuar assim, avise a gente aqui embaixo.";
const SAVE_ERROR = "Não deu para salvar o progresso. Tente de novo em instantes.";

// Respostas da rota do progresso.
const savedSchema = z.object({ watched_pct: z.number(), completed: z.boolean() });
const errorSchema = z.object({ message: z.string() });

let api: Promise<YouTubeApi> | undefined;

/** Carrega a IFrame API uma vez por página; se o script falhar, a próxima tentativa carrega de novo. */
function loadYouTube(): Promise<YouTubeApi> {
  api ??= new Promise<YouTubeApi>((resolve, reject) => {
    if (window.YT?.Player) {
      resolve(window.YT);
      return;
    }
    window.onYouTubeIframeAPIReady = () => {
      if (window.YT) resolve(window.YT);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      script.remove();
      api = undefined;
      reject(new Error("iframe_api"));
    };
    document.head.append(script);
  });
  return api;
}

// A fila do aparelho. Sem localStorage (aba anônima do Safari, cota cheia), o progresso segue só pela rede.
function readPending(key: string): PendingProgress | null {
  try {
    return parsePending(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function writePending(key: string, pending: PendingProgress): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(pending));
    return true;
  } catch {
    return false;
  }
}

/** Tira da fila só o que foi enviado: um progresso mais novo, gravado enquanto o pedido ia, fica. */
function clearPending(key: string, at: number): boolean {
  try {
    if (readPending(key)?.at === at) localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

interface Progress {
  position: number;
  watched: boolean;
  completed: boolean;
}

function progressMark({ position, watched, completed }: Progress): string | null {
  if (completed) return "Concluído";
  if (watched) return "Vídeo assistido";
  return position > 0 ? `Parou em ${formatDuration(position)}` : null;
}

/**
 * Player oficial do YouTube (modo sem cookies), atrás de uma capa: a IFrame API só carrega no toque. Salva onde o
 * aluno parou a cada 10 s tocando, ao pausar, ao terminar, ao sair do episódio e ao esconder ou fechar a página.
 * Cada envio fica antes no aparelho, para subir quando a rede voltar. A posição é contada no trecho do episódio.
 */
export function EpisodePlayer({
  episodeId,
  videoId,
  thumbnail,
  startS,
  endS,
  clipS,
  positionS,
  serverUpdatedAt,
  minWatchedPct,
  watched,
  completed,
}: {
  episodeId: string;
  videoId: string;
  thumbnail: string | null;
  startS: number;
  endS: number | null;
  clipS: number;
  positionS: number;
  serverUpdatedAt: string | null;
  minWatchedPct: number;
  watched: boolean;
  completed: boolean;
}) {
  const [progress, setProgress] = useState<Progress>({ position: positionS, watched, completed });
  const [started, setStarted] = useState(false);
  const [status, setStatus] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const player = useRef<YouTubePlayer | null>(null);
  // Só salva depois que o vídeo tocou: abrir e sair sem assistir não apaga a posição guardada.
  const played = useRef(false);
  const furthest = useRef(0);
  const startAt = useRef(0);
  // O último vídeo assistido e conclusão conhecidos: quando mudam, a página relê a lista do que falta para concluir.
  const known = useRef({ watched, completed });
  // refresh é estável (o roteador do app é um só): pode entrar nas dependências sem recriar o player.
  const { refresh } = useRouter();

  const key = pendingKey(episodeId);
  const url = `/episodios/${episodeId}/progresso`;

  const send = useCallback(
    (pending: PendingProgress, beacon: boolean) => {
      const body = JSON.stringify({ position_s: pending.position_s, watched_pct: pending.watched_pct });
      // Ao fechar a página, só o beacon sai com certeza; a resposta não volta, e a fila confere na próxima visita.
      if (beacon && navigator.sendBeacon?.(url, body)) return;
      fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true })
        .then(async (response) => {
          const data: unknown = await response.json().catch(() => null);
          if (response.ok) {
            clearPending(key, pending.at);
            const saved = savedSchema.safeParse(data);
            if (saved.success) {
              const next = { watched: saved.data.watched_pct >= minWatchedPct, completed: saved.data.completed };
              setProgress({ position: pending.position_s, ...next });
              if (next.watched !== known.current.watched || next.completed !== known.current.completed) {
                known.current = next;
                refresh();
              }
            }
            setStatus(SAVED);
            return;
          }
          if (!keepPendingAfter(response.status)) clearPending(key, pending.at);
          setStatus(errorSchema.safeParse(data).data?.message ?? SAVE_ERROR);
        })
        .catch(() => setStatus(OFFLINE));
    },
    [key, url, minWatchedPct, refresh],
  );

  const save = useCallback(
    (beacon: boolean, ended = false) => {
      const current = player.current;
      if (!current || !played.current) return;
      const position = ended ? clipS : clipPosition(current.getCurrentTime(), { startS, clipS });
      furthest.current = Math.max(furthest.current, position);
      const pending = { position_s: position, watched_pct: watchedPct(furthest.current, clipS), at: Date.now() };
      writePending(key, pending);
      send(pending, beacon);
    },
    [clipS, startS, key, send],
  );

  // O que ficou no aparelho de uma visita anterior: sobe se for mais novo que o banco; senão, sai da fila.
  useEffect(() => {
    const pending = readPending(key);
    if (pending && shouldSendPending(pending, serverUpdatedAt)) send(pending, false);
    else if (pending) clearPending(key, pending.at);
    const online = () => {
      const queued = readPending(key);
      if (queued) send(queued, false);
    };
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, [key, serverUpdatedAt, send]);

  useEffect(() => {
    const element = box.current;
    if (!started || !element) return;
    let cancelled = false;
    let timer: number | undefined;
    const stopTimer = () => window.clearInterval(timer);
    // O YouTube troca o elemento por um iframe: ele é criado aqui, fora do que o React controla.
    const target = document.createElement("div");
    element.replaceChildren(target);
    loadYouTube().then(
      (YT) => {
        if (cancelled) return;
        player.current = new YT.Player(target, {
          host: "https://www.youtube-nocookie.com",
          videoId,
          width: "100%",
          height: "100%",
          playerVars: {
            start: startS + startAt.current,
            ...(endS === null ? {} : { end: endS }),
            autoplay: 1,
            playsinline: 1,
            rel: 0,
            origin: window.location.origin,
          },
          events: {
            // O foco sai da capa, que sumiu, e vai para o player: dá para seguir pelo teclado.
            onReady: () => element.querySelector("iframe")?.focus(),
            onStateChange: ({ data }) => {
              if (data === PLAYING) {
                played.current = true;
                stopTimer();
                timer = window.setInterval(() => save(false), SAVE_EVERY_MS);
              }
              // Com fim de trecho, o YouTube para e pode avisar pausa em vez de fim: os dois salvam.
              if (data === PAUSED || data === ENDED) {
                stopTimer();
                save(false, data === ENDED);
              }
            },
            onError: () => setStatus(VIDEO_ERROR),
          },
        });
      },
      () => {
        if (cancelled) return;
        setStatus(LOAD_ERROR);
        setStarted(false);
      },
    );
    const hidden = () => {
      if (document.visibilityState === "hidden") save(true);
    };
    const leaving = () => save(true);
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", leaving);
    return () => {
      cancelled = true;
      stopTimer();
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", leaving);
      // Saída do episódio sem fechar a aba (o link do próximo, por exemplo).
      save(false);
      player.current?.destroy();
      player.current = null;
      element.replaceChildren();
    };
  }, [started, videoId, startS, endS, save]);

  const resume = resumePoint(progress.position, clipS);
  // A conclusão também chega pela página (o quiz conclui o episódio): vale a mais nova das duas.
  const mark = progressMark({ position: progress.position, watched: watched || progress.watched, completed: completed || progress.completed });
  return (
    <div className="grid gap-3">
      <div className="aspect-video w-full overflow-hidden rounded-md bg-black">
        {started ? (
          <div ref={box} className="size-full [&>iframe]:size-full" />
        ) : (
          <button
            type="button"
            onClick={() => {
              startAt.current = resume;
              setStatus("");
              setStarted(true);
            }}
            // Contorno para dentro: o quadro do vídeo (overflow-hidden) corta o que passa da borda.
            className="relative block size-full rounded-md focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          >
            <Thumbnail src={thumbnail} eager />
            <span className="absolute inset-0 grid place-items-center">
              <span className="min-h-11 rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground">
                {resume > 0 ? `Continuar de ${formatDuration(resume)}` : "Assistir"}
              </span>
            </span>
          </button>
        )}
      </div>
      {mark && <p className="text-sm">{mark}</p>}
      {/* Sempre no lugar: o leitor de tela só anuncia mudança numa região que já existia, e a tela não pula. */}
      <p role="status" className="min-h-5 text-sm">
        {status}
      </p>
    </div>
  );
}
