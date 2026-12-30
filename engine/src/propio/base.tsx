import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import type { EstiloPropio, Icono, ZonaPropia } from "../spec";
import { prog } from "../kit/anim";
import { useTheme } from "../kit/theme";

export const useSeg = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return f / fps;
};

/** Entrada y salida de un momento: opacidad y desplazamiento. */
export const aparicion = (t: number, desdeS: number, hastaS: number, dur = 0.28) =>
  Math.min(prog(t, desdeS, dur), 1 - prog(t, hastaS - 0.18, 0.18));

export const caja = (z: ZonaPropia): React.CSSProperties => ({ position: "absolute", left: z.x, top: z.y, width: z.w, height: z.h });

let lienzo: CanvasRenderingContext2D | null = null;
/** Tamaño de letra con el que `texto` cabe en `ancho` (una línea), sin pasar de `max`. */
export function ajustar(texto: string, familia: string, ancho: number, max: number, o: { peso?: number; estilo?: "normal" | "italic"; tracking?: number } = {}): number {
  const { peso = 400, estilo = "normal", tracking = 0 } = o;
  lienzo ??= document.createElement("canvas").getContext("2d");
  if (!lienzo || !texto) return max;
  lienzo.font = `${estilo} ${peso} 100px ${familia}`;
  // La cursiva sobresale por la derecha.
  const w = lienzo.measureText(texto).width + tracking * 100 * texto.length + (estilo === "italic" ? 8 : 0);
  return w > 0 ? Math.min(max, (ancho / w) * 100) : max;
}

/** Tamaño de letra para que la palabra más larga de `texto` no se parta. */
export const sinPartir = (texto: string, familia: string, ancho: number, max: number, peso = 700) =>
  Math.min(max, ...texto.split(/\s+/).map((p) => ajustar(p, familia, ancho, max, { peso })));

/** Pesos y familias de los titulares de cada estilo. */
export function useTitulos(estilo: EstiloPropio) {
  const th = useTheme();
  const peso = th.tema.tipografia.titulos?.peso ?? (estilo.titular === "limpio" || estilo.titular === "revista" ? 800 : 400);
  const tracking = th.tema.tipografia.titulos?.tracking ?? 0;
  const pesoCursiva = th.tema.fuentes.find((f) => f.familia === th.tema.tipografias.titulos && f.estilo === "italic")?.peso ?? 400;
  return { familia: th.fonts.titulos, peso, tracking, pesoCursiva };
}

const D: Record<Icono, string> = {
  ok: "M4 12.5l5 5L20 6.5",
  no: "M6 6l12 12M18 6L6 18",
  estrella: "M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8z",
  rayo: "M13 2L5 14h6l-1 8 9-13h-6z",
  reloj: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l4 2",
  chat: "M4 5h16v11H10l-5 4v-4H4zM8 9h8M8 12h5",
  calendario: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  dinero: "M12 3a9 9 0 100 18 9 9 0 000-18zM15 9a4 4 0 100 6M7 11h6M7 13.5h5",
  idea: "M9 18h6M10 21h4M8 14a6 6 0 118 0l-1 2H9z",
  herramienta: "M15 4a5 5 0 00-5 6.5L4 17l3 3 6.5-6A5 5 0 0020 9l-3 3-4-1-1-4z",
  enlace: "M10 14l4-4M9 11l-3 3a3.5 3.5 0 005 5l3-3M15 13l3-3a3.5 3.5 0 00-5-5l-3 3",
  persona: "M12 4a4 4 0 100 8 4 4 0 000-8zM4 21a8 8 0 0116 0",
  documento: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6",
  grafico: "M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6",
  candado: "M6 11h12v9H6zM9 11V8a3 3 0 016 0v3",
  corazon: "M12 20C5 15 3 12 3 8.5A4.5 4.5 0 0112 6a4.5 4.5 0 019 2.5C21 12 19 15 12 20z",
  campana: "M6 17V11a6 6 0 0112 0v6l2 1H4zM10 21h4",
  lupa: "M10 4a6 6 0 100 12 6 6 0 000-12zM15 15l5 5",
  cohete: "M12 3c4 2 6 6 5 11l-2 2H9l-2-2C6 9 8 5 12 3zM12 8v2M7 14l-3 4 4-1M17 14l3 4-4-1M11 19l1 3 1-3",
  chispa: "M12 3c1 6 3 8 9 9-6 1-8 3-9 9-1-6-3-8-9-9 6-1 8-3 9-9z",
};

export const Icon: React.FC<{ id: Icono; size: number; color: string; grosor?: number }> = ({ id, size, color, grosor = 1.8 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={grosor} strokeLinecap="round" strokeLinejoin="round">
    <path d={D[id]} />
  </svg>
);
