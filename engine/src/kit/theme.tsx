import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { continueRender, delayRender, useVideoConfig } from "remotion";
import { bandaSubtitulos, colorFondoEscena, type Escena, type Fuente, type Medio, type Tema, type VideoSpec, type ZonasSeguras } from "../spec";
import { fijarCurva } from "./anim";
import { bestInk, mix, withAlpha } from "./color";
import { pesoTitulos } from "./estilo";

// ------------------------------------------------------------------ lienzo y zonas seguras
export interface Canvas {
  w: number;
  h: number;
  /** Unidad de diseño: lado corto / 1080 (siempre 1 con los 5 ratios; se mantiene por robustez). */
  u: number;
  orient: "vertical" | "horizontal" | "cuadrado";
  safe: ZonasSeguras;
  /** Área de contenido: lienzo menos zonas seguras y márgenes. Todo el layout se hace aquí dentro. */
  area: { x: number; y: number; w: number; h: number };
}

export const makeCanvas = (w: number, h: number, safe: ZonasSeguras): Canvas => {
  const u = Math.min(w, h) / 1080;
  const padX = 60 * u, padY = 40 * u;
  return {
    w, h, u,
    orient: h > w * 1.1 ? "vertical" : w > h * 1.1 ? "horizontal" : "cuadrado",
    safe,
    area: { x: safe.left + padX, y: safe.top + padY, w: w - safe.left - safe.right - 2 * padX, h: h - safe.top - safe.bottom - 2 * padY },
  };
};

// ------------------------------------------------------------------ tema
const FALLBACK = {
  titulos: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  subtitulos: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  texto: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  etiqueta: "ui-monospace, Menlo, Consolas, monospace",
} as const;
const stack = (familia: string, role: keyof typeof FALLBACK) => `"${familia}", ${FALLBACK[role]}`;

export interface ThemeValue {
  tema: Tema;
  transparente: boolean;
  /** Las fuentes del diseño ya se pueden medir. */
  fuentesListas: boolean;
  canvas: Canvas;
  fonts: Record<"titulos" | "subtitulos" | "texto" | "etiqueta", string>;
  /** Multiplicador de duraciones y de desplazamientos según velocidad/intensidad del tema. */
  motion: { dur: number; k: number };
  radius: number;
  shadow: string;
  /** Acento más oscuro (cápsulas/etiquetas con contraste AA). */
  accentDeep: string;
  /** Tamaño de texto con la escala del tema aplicada. */
  ts: (px: number) => number;
  /** Tamaño máximo de un titular: el del diseño o `px`. */
  titulo: (px: number) => number;
  /** Peso de titulares que impone el diseño; sin él, el de cada componente. */
  pesoTitulos: number | undefined;
  /** Alto que ocupa un logo de esquina superior dentro del área de contenido (0 si no lo hay). */
  bandaLogo: number;
  /** Lo mismo para un logo de esquina inferior. */
  bandaLogoAbajo: number;
  /** `y` donde terminan los subtítulos cuando van arriba; null si no. */
  subtitulosBottom: number | null;
  /** `y` donde empiezan los subtítulos cuando van abajo; null si no hay nada que esquivar. */
  subtitulosTop: number | null;
  /** Hay voz con subtítulos en pantalla (en la posición que sea). */
  haySubtitulos: boolean;
  /** Estilo voxel que impone el diseño. */
  voxel: VideoSpec["voxel"];
  /** El logo ocupa la esquina inferior izquierda: el rótulo «Datos de ejemplo» va a la derecha. */
  logoAbajoIzquierda: boolean;
}

const ThemeCtx = createContext<ThemeValue | null>(null);
export const useTheme = () => {
  const v = useContext(ThemeCtx);
  if (!v) throw new Error("useTheme fuera de <ThemeProvider>");
  return v;
};
export const useCanvas = () => useTheme().canvas;

const RADIOS = { cuadrado: 0, suave: 14, redondeado: 32, pildora: 999 } as const;

// ------------------------------------------------------------------ fuentes dinámicas
/** Carga cada fuente de `tema.fuentes` (URL loopback) con FontFace. Un fallo no aborta el render: se avisa y se usa el fallback. */
export const useDynamicFonts = (fuentes: Fuente[]) => {
  const [listas, setListas] = useState(fuentes.length === 0);
  const [handle] = useState(() => (fuentes.length ? delayRender("Cargando fuentes del tema", { timeoutInMilliseconds: 30_000 }) : null));
  useEffect(() => {
    if (handle === null) return;
    let alive = true;
    Promise.allSettled(
      fuentes.map(async (f) => {
        const face = new FontFace(f.familia, `url("${f.src}")`, { weight: String(f.peso), style: f.estilo });
        await face.load();
        document.fonts.add(face);
      }),
    ).then((rs) => {
      rs.forEach((r, i) => {
        if (r.status === "rejected") console.warn(`[studio-engine] no se pudo cargar la fuente «${fuentes[i].familia}» ${fuentes[i].peso}: ${String(r.reason)}`);
      });
      if (alive) {
        setListas(true);
        continueRender(handle);
      }
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handle]);
  return listas;
};

export const ThemeProvider: React.FC<{ spec: VideoSpec; children: React.ReactNode }> = ({ spec, children }) => {
  const { width, height } = useVideoConfig();
  const fuentesListas = useDynamicFonts(spec.tema.fuentes);
  const value = useMemo<ThemeValue>(() => {
    const t = spec.tema;
    fijarCurva(t.curva);
    const canvas = makeCanvas(width, height, spec.zonasSeguras);
    const u = canvas.u;
    const sombra = t.formas.sombra;
    const banda = spec.subtitulos.activos && spec.audio.voz?.palabras.length ? bandaSubtitulos(spec.subtitulos, canvas, t.escalaTexto) : null;
    return {
      tema: t,
      fuentesListas,
      transparente: spec.transparente,
      canvas,
      fonts: {
        titulos: stack(t.tipografias.titulos, "titulos"),
        subtitulos: stack(t.tipografias.subtitulos, "subtitulos"),
        texto: stack(t.tipografias.texto, "texto"),
        etiqueta: stack(t.tipografias.etiqueta, "etiqueta"),
      },
      motion: { dur: { lenta: 1.5, normal: 1, rapida: 0.65 }[t.velocidadAnimacion], k: { sutil: 1, marcada: 1.8 }[t.intensidadAnimacion] },
      radius: RADIOS[t.formas.radio] * u,
      shadow:
        sombra === "suave" ? `0 ${8 * u}px ${24 * u}px ${withAlpha("#000000", 0.14)}`
        : sombra === "elevada" ? `0 ${24 * u}px ${60 * u}px ${withAlpha("#000000", 0.28)}`
        : sombra === "bloque" ? `${10 * u}px ${10 * u}px 0 ${t.colores.texto}`
        : "none",
      accentDeep: mix(t.colores.acento, "#000000", 0.22),
      ts: (px: number) => px * t.escalaTexto * u,
      titulo: (px: number) => (t.tipografia.titulos?.tamanoPx ?? px) * t.escalaTexto * u,
      pesoTitulos: pesoTitulos(t),
      bandaLogo: spec.logo.modo !== "nunca" && spec.logo.posicion.startsWith("arriba") ? Math.min(width, height) * { S: 0.04, M: 0.058, L: 0.085 }[spec.logo.tamano] * 1.12 + 36 * u : 0,
      subtitulosTop: banda?.abajo ? banda.top : null,
      subtitulosBottom: banda && spec.subtitulos.posicion === "superior" ? banda.top + banda.H + 24 * u : null,
      bandaLogoAbajo: spec.logo.modo !== "nunca" && spec.logo.posicion.startsWith("abajo") ? Math.min(width, height) * { S: 0.04, M: 0.058, L: 0.085 }[spec.logo.tamano] * 1.12 + 36 * u : 0,
      haySubtitulos: banda !== null,
      voxel: spec.voxel,
      logoAbajoIzquierda: spec.logo.modo !== "nunca" && spec.logo.posicion === "abajo_izquierda",
    };
  }, [spec, width, height, fuentesListas]);
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
};

// ------------------------------------------------------------------ contexto de escena
export interface SceneValue {
  id: string;
  /** Color de fondo opaco de la escena o null si es transparente. */
  bg: string | null;
  ink: string;
  inkSec: string;
  line: string;
  /** Color legible para acentos sobre el fondo de la escena. */
  accent: string;
  medios: Medio[];
  duracionS: number;
}
const SceneCtx = createContext<SceneValue | null>(null);
export const SceneProvider = SceneCtx.Provider;
export const useScene = () => {
  const v = useContext(SceneCtx);
  if (!v) throw new Error("useScene fuera de una escena");
  return v;
};

/** Sustituye el área de contenido (p. ej. media pantalla cuando hay un medio «lado a lado»): los componentes de escena se maquetan en ella. */
export const AreaOverride: React.FC<{ area: Canvas["area"]; children: React.ReactNode }> = ({ area, children }) => {
  const th = useTheme();
  const v = useMemo<ThemeValue>(() => ({ ...th, canvas: { ...th.canvas, area } }), [th, area]);
  return <ThemeCtx.Provider value={v}>{children}</ThemeCtx.Provider>;
};

/** `sobreFoto`: la escena pinta una foto/vídeo a sangre con velo oscuro → tinta blanca. */
export const sceneValue = (e: Escena, tema: Tema, transparente: boolean, duracionS: number, sobreFoto = false): SceneValue => {
  const c = tema.colores;
  const fondo = colorFondoEscena(e, tema, transparente);
  const ref = fondo ?? c.fondo;
  if (sobreFoto) {
    const ink = "#ffffff";
    return { id: e.id, bg: fondo, ink, inkSec: withAlpha(ink, 0.85), line: withAlpha(ink, 0.45), accent: bestInk("#0b0d10", [c.acento2, c.acento, ink], 3), medios: e.medios, duracionS };
  }
  const light = fondo === null || fondo === c.fondo;
  // En transparente se asume el tema base (el overlay irá sobre otra imagen): se usa el texto del tema.
  const ink = fondo === null || light ? c.texto : bestInk(ref, [c.texto, c.fondo, "#ffffff", "#111111"]);
  const inkSec = light ? c.textoSec : withAlpha(ink, 0.78);
  const accent = bestInk(ref, [c.acento, c.acento2, ink], 3);
  return { id: e.id, bg: fondo, ink, inkSec, line: light ? c.linea : withAlpha(ink, 0.4), accent, medios: e.medios, duracionS };
};
