import { makeCancelSignal, openBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { dimensionesSalida, opcionesRender, parseSpecOrThrow, VideoSpec } from "../spec";
import { resolveBrowserExecutable } from "./browser";

export const COMPOSITION_ID = "StudioVideo";
export const VIDEO_CRF = 16;
/** Timeout de las esperas de página (fuentes, imágenes) dentro de Chrome. */
const PAGE_TIMEOUT_MS = 60_000;

/** El render se canceló mediante la señal (no es un fallo). */
export class RenderCancelledError extends Error {
  constructor() {
    super("Render cancelado");
    this.name = "RenderCancelledError";
  }
}

export interface RenderVideoOptions {
  spec: VideoSpec;
  bundleDir: string;
  /** `.mp4` (h264) o `.mov` (ProRes 4444 con alfa, si `spec.transparente`). */
  outputPath: string;
  /** Progreso 0–1 (combina fotogramas renderizados y codificados). */
  onProgress?: (progress: number, info: { renderedFrames: number; encodedFrames: number }) => void;
  signal?: AbortSignal;
  concurrency?: number;
  browserExecutable?: string | null;
  graficos?: Graficos;
}

export interface RenderVideoResult {
  outputPath: string;
  frames: number;
  width: number;
  height: number;
  fps: number;
  codec: "h264" | "prores" | "vp9";
  /** pix_fmt solicitado. */
  pixelFormat: string;
  muted: boolean;
  renderMs: number;
}

/** Renderizador WebGL de las escenas voxel. `software` funciona sin tarjeta gráfica. */
export type Graficos = "software" | "gpu" | "swangle" | "swiftshader" | "angle" | "angle-egl" | "egl" | "vulkan";
export const glDe = (graficos: Graficos = "software", plataforma: NodeJS.Platform = process.platform) =>
  graficos === "software" ? ("swangle" as const) : graficos === "gpu" ? (plataforma === "linux" ? ("angle-egl" as const) : ("angle" as const)) : graficos;
/** Solo los specs con 3D cambian las opciones de Chrome. */
export const opcionesChrome = (spec: VideoSpec, graficos?: Graficos) => (spec.escenas.some((e) => e.componente === "escena_voxel" || e.componente === "objeto3d") ? { gl: glDe(graficos) } : {});

const hasAudio = (spec: VideoSpec): boolean => !spec.transparente && !!(spec.audio.voz || spec.audio.musica || spec.audio.efectos.length);

/** Parámetros de renderMedia derivados del spec (único sitio con la selección de codec/píxel/escala). */
export const renderParams = (spec: VideoSpec, outputPath = "") => {
  // Alfa para web: VP9 en .webm; lo reproduce el navegador, a diferencia de ProRes.
  const webm = spec.transparente && path.extname(outputPath).toLowerCase() === ".webm";
  const o = opcionesRender(spec);
  const d = dimensionesSalida(spec);
  return {
    codec: webm ? ("vp9" as const) : o.codec,
    /** Escala ajustada para que ancho y alto de salida sean enteros y pares (Remotion lo exige). */
    scale: d.scale,
    width: d.width,
    height: d.height,
    pixelFormat: webm ? ("yuva420p" as const) : o.pixelFormat,
    imageFormat: o.imageFormat,
    proResProfile: webm ? undefined : o.proResProfile,
    // h264: crf 16 y audio AAC; ProRes 4444: sin crf, sin audio.
    ...(o.codec === "h264" ? { crf: VIDEO_CRF, audioCodec: "aac" as const } : {}),
    muted: o.muted || !hasAudio(spec),
    extension: webm ? ".webm" : o.codec === "prores" ? ".mov" : ".mp4",
  };
};

const link = (signal: AbortSignal | undefined, cancel: () => void) => {
  if (!signal) return () => undefined;
  if (signal.aborted) cancel();
  const h = () => cancel();
  signal.addEventListener("abort", h, { once: true });
  return () => signal.removeEventListener("abort", h);
};

const isCancel = (e: unknown, signal?: AbortSignal) => !!signal?.aborted || /cancel/i.test(String((e as Error)?.message ?? ""));

/**
 * Renderiza el vídeo completo. mp4: h264 crf 16, yuv420p, aac. Transparente: ProRes 4444 `.mov` con alfa
 * (png + yuva444p10le + proResProfile 4444), sin audio. `scale` sale de `spec.formato.escala`. Valida el spec con el
 * esquema estricto antes de abrir Chrome. Cancelable con `signal` (rechaza con RenderCancelledError).
 */
export const renderVideo = async (o: RenderVideoOptions): Promise<RenderVideoResult> => {
  const spec = parseSpecOrThrow(o.spec);
  const p = renderParams(spec, o.outputPath);
  if (path.extname(o.outputPath).toLowerCase() !== p.extension) throw new Error(`La salida debe terminar en ${p.extension}`);
  mkdirSync(path.dirname(o.outputPath), { recursive: true });
  const browserExecutable = resolveBrowserExecutable(o.browserExecutable);
  const { cancelSignal, cancel } = makeCancelSignal();
  const unlink = link(o.signal, cancel);
  const t0 = Date.now();
  const chromiumOptions = opcionesChrome(spec, o.graficos);
  try {
    const composition = await selectComposition({ serveUrl: o.bundleDir, id: COMPOSITION_ID, inputProps: { spec }, browserExecutable, chromiumOptions, timeoutInMilliseconds: PAGE_TIMEOUT_MS, logLevel: "error" });
    await renderMedia({
      serveUrl: o.bundleDir, composition, inputProps: { spec }, outputLocation: o.outputPath, chromiumOptions,
      codec: p.codec, scale: p.scale, pixelFormat: p.pixelFormat, imageFormat: p.imageFormat, proResProfile: p.proResProfile,
      ...(p.codec === "h264" ? { crf: p.crf, audioCodec: p.audioCodec } : {}),
      muted: p.muted, concurrency: o.concurrency ?? 2, browserExecutable, cancelSignal,
      timeoutInMilliseconds: PAGE_TIMEOUT_MS, logLevel: "error",
      onProgress: (pr) => o.onProgress?.(Math.max(0, Math.min(1, pr.progress)), { renderedFrames: pr.renderedFrames, encodedFrames: pr.encodedFrames }),
    });
  } catch (e) {
    if (isCancel(e, o.signal)) throw new RenderCancelledError();
    throw e;
  } finally {
    unlink();
  }
  return {
    outputPath: o.outputPath, frames: spec.formato.duracionFrames, width: p.width, height: p.height,
    fps: spec.formato.fps, codec: p.codec, pixelFormat: p.pixelFormat, muted: p.muted, renderMs: Date.now() - t0,
  };
};

export interface StillRequest { frame: number; outputPath: string }

export interface RenderStillsOptions {
  spec: VideoSpec;
  bundleDir: string;
  stills: StillRequest[];
  /** Escala del PNG (defecto 0.5). */
  scale?: number;
  signal?: AbortSignal;
  browserExecutable?: string | null;
  graficos?: Graficos;
  /** Se llama tras cada still (0-based). */
  onStill?: (index: number) => void;
  /** Verificador de maquetación: `medir` informa por `onLog`; `fondo` pinta sin texto. */
  auditar?: "medir" | "fondo";
  onLog?: (texto: string) => void;
}

/** Varios stills PNG con UN solo navegador (previsualización por escena). Los fotogramas se acotan al rango del spec. */
export const renderStillsAt = async (o: RenderStillsOptions): Promise<void> => {
  const spec = parseSpecOrThrow(o.spec);
  const browserExecutable = resolveBrowserExecutable(o.browserExecutable);
  const browser = await openBrowser("chrome", { browserExecutable, chromiumOptions: opcionesChrome(spec, o.graficos), logLevel: "error" });
  try {
    const composition = await selectComposition({ serveUrl: o.bundleDir, id: COMPOSITION_ID, inputProps: { spec, auditar: o.auditar }, puppeteerInstance: browser, timeoutInMilliseconds: PAGE_TIMEOUT_MS, logLevel: "error" });
    for (let i = 0; i < o.stills.length; i++) {
      if (o.signal?.aborted) throw new RenderCancelledError();
      const s = o.stills[i];
      const frame = Math.max(0, Math.min(composition.durationInFrames - 1, Math.round(s.frame)));
      mkdirSync(path.dirname(s.outputPath), { recursive: true });
      await renderStill({
        serveUrl: o.bundleDir, composition, inputProps: { spec, auditar: o.auditar }, onBrowserLog: (l) => o.onLog?.(l.text), frame, output: s.outputPath, scale: o.scale ?? 0.5, imageFormat: "png",
        puppeteerInstance: browser, timeoutInMilliseconds: PAGE_TIMEOUT_MS, logLevel: "error",
      });
      o.onStill?.(i);
    }
  } finally {
    await browser.close({ silent: true }).catch(() => undefined);
  }
};

export interface RenderStillOptions { spec: VideoSpec; bundleDir: string; frame: number; outputPath: string; scale?: number; browserExecutable?: string | null; signal?: AbortSignal; graficos?: Graficos }

/** Un still PNG de un fotograma. */
export const renderStillAt = (o: RenderStillOptions): Promise<void> =>
  renderStillsAt({ spec: o.spec, bundleDir: o.bundleDir, stills: [{ frame: o.frame, outputPath: o.outputPath }], scale: o.scale, browserExecutable: o.browserExecutable, signal: o.signal, graficos: o.graficos });
