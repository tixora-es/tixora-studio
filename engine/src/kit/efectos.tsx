import React from "react";
import { AbsoluteFill, Sequence, random, useCurrentFrame, useVideoConfig } from "remotion";
import type { VideoSpec } from "../spec";
import { oscuridadEn } from "../spec";
import { prog } from "./anim";
import { MarcaLogo } from "./logo";
import { CapaMuda } from "./anotaciones";
import { withAlpha } from "./color";
import { useTheme } from "./theme";

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

// ------------------------------------------------------------------ movimiento de cámara global (uno por vídeo)
/**
 * `zoom_lento` · `paneo` · `parallax`. Se aplican por escena (los tiempos son locales a la escena) sobre fondo + contenido.
 *  - zoom_lento: acercamiento del 4 % durante la escena.
 *  - paneo: la cámara recorre la escena en horizontal (±2,4 % del ancho, con un 6 % de zoom para no enseñar los bordes).
 *  - parallax: el fondo (con formas a dos profundidades) y el contenido se mueven en sentidos opuestos a distinta velocidad.
 */
export type CamaraModo = "zoom_lento" | "paneo" | "parallax" | null;
export const camaraDe = (otros: readonly string[]): CamaraModo => (["zoom_lento", "paneo", "parallax"] as const).find((m) => otros.includes(m)) ?? null;

/** Formas decorativas del parallax: anillos y discos de acento a dos profundidades (lejos / cerca). Posiciones deterministas. */
const FORMAS_PARALLAX = Array.from({ length: 9 }, (_, i) => ({
  x: random(`px${i}`) * 1.1 - 0.05,
  y: random(`py${i}`) * 1.1 - 0.05,
  r: 0.07 + random(`pr${i}`) * 0.16,
  cerca: i % 3 === 0,
  anillo: i % 2 === 0,
  acento2: i % 4 === 1,
}));

export const ParallaxFormas: React.FC<{ k: number }> = ({ k }) => {
  const th = useTheme();
  const { w, h } = th.canvas;
  const lado = Math.min(w, h);
  const c = th.tema.colores;
  return (
    <>
      {FORMAS_PARALLAX.map((f, i) => {
        const prof = f.cerca ? 2.4 : 0.9; // las cercanas se desplazan más
        const d = lado * f.r * 2;
        const col = f.acento2 ? c.acento2 : c.acento;
        return (
          <div
            key={i}
            style={{
              position: "absolute", left: f.x * w - d / 2 + k * prof * w * 0.05, top: f.y * h - d / 2, width: d, height: d, borderRadius: "50%", boxSizing: "border-box",
              ...(f.anillo ? { border: `${Math.max(3, lado * 0.006)}px solid ${withAlpha(col, f.cerca ? 0.42 : 0.28)}` } : { background: withAlpha(col, f.cerca ? 0.2 : 0.13) }),
            }}
          />
        );
      })}
    </>
  );
};

export const Camara: React.FC<{ modo: CamaraModo; durF: number; fondo: React.ReactNode; contenido: React.ReactNode; fondoStyle?: React.CSSProperties; contenidoStyle?: React.CSSProperties }> = ({ modo, durF, fondo, contenido, fondoStyle, contenidoStyle }) => {
  const frame = useCurrentFrame();
  const th = useTheme();
  const k = Math.max(0, Math.min(1, frame / Math.max(1, durF))); // 0..1 a lo largo de la escena
  const abs: React.CSSProperties = { position: "absolute", inset: 0 };
  if (modo === "zoom_lento") {
    return <AbsoluteFill style={{ transform: `scale(${1 + 0.04 * prog(k, 0, 1)})` }}><div style={{ ...abs, ...fondoStyle }}>{fondo}</div><div style={{ ...abs, ...contenidoStyle }}>{contenido}</div></AbsoluteFill>;
  }
  if (modo === "paneo") {
    const x = lerp(0.024, -0.024, k) * th.canvas.w;
    return <AbsoluteFill style={{ transform: `translateX(${x}px) scale(1.06)` }}><div style={{ ...abs, ...fondoStyle }}>{fondo}</div><div style={{ ...abs, ...contenidoStyle }}>{contenido}</div></AbsoluteFill>;
  }
  if (modo === "parallax") {
    const pan = lerp(1, -1, k);
    const w = th.canvas.w;
    return (
      <AbsoluteFill>
        <div style={{ ...abs, transform: `translateX(${-pan * w * 0.012}px) scale(1.08)`, ...fondoStyle }}>
          {fondo}
          {!th.transparente && <ParallaxFormas k={pan} />}
        </div>
        <div style={{ ...abs, transform: `translate(${pan * w * 0.022}px, ${pan * th.canvas.h * 0.004}px) scale(1.05)`, ...contenidoStyle }}>{contenido}</div>
      </AbsoluteFill>
    );
  }
  return <AbsoluteFill><div style={{ ...abs, ...fondoStyle }}>{fondo}</div><div style={{ ...abs, ...contenidoStyle }}>{contenido}</div></AbsoluteFill>;
};

// ------------------------------------------------------------------ desenfoque de movimiento
export const MUESTRAS_DESENFOQUE = 6;
/** Fracción de fotograma que «está abierto el obturador» (1 = 360°). */
export const OBTURADOR_FRAMES = 1;

/**
 * Desenfoque de movimiento REAL por acumulación de subfotogramas: el contenido se dibuja `MUESTRAS_DESENFOQUE` veces en instantes
 * consecutivos dentro de un fotograma (Sequence con `from` fraccionario) y se promedian con opacidades 1/(k+1). Todo lo que se
 * mueve (transiciones, entradas de texto, cifras, cámara) se estira en su dirección de avance; lo estático no cambia.
 */
export const DesenfoqueMovimiento: React.FC<{ on: boolean; children: React.ReactNode }> = ({ on, children }) => {
  if (!on) return <>{children}</>;
  return (
    <AbsoluteFill>
      {Array.from({ length: MUESTRAS_DESENFOQUE }, (_, k) => (
        <Sequence key={k} from={(k * OBTURADOR_FRAMES) / MUESTRAS_DESENFOQUE} name={`subfotograma ${k}`}>
          <CapaMuda.Provider value={k > 0}>
            <AbsoluteFill style={{ opacity: 1 / (k + 1) }}>{children}</AbsoluteFill>
          </CapaMuda.Provider>
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ partículas
const N_PARTICULAS = 44;
const PARTICULAS = Array.from({ length: N_PARTICULAS }, (_, i) => ({
  x: random(`ppx${i}`),
  y0: random(`ppy${i}`),
  v: 0.025 + random(`ppv${i}`) * 0.05, // fracción de alto por segundo
  r: 0.003 + random(`ppr${i}`) * 0.008, // fracción del lado corto
  sway: 0.01 + random(`pps${i}`) * 0.02,
  fase: random(`ppf${i}`) * Math.PI * 2,
  forma: i % 5 === 0 ? "cuadrado" : "disco",
  color: i % 3,
  alfa: 0.35 + random(`ppa${i}`) * 0.4,
}));

/** Partículas de acento que ascienden despacio (polvo / confeti suave), deterministas. */
export const Particulas: React.FC = () => {
  const th = useTheme();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const { w, h } = th.canvas;
  const lado = Math.min(w, h);
  const c = th.tema.colores;
  const cols = [c.acento, c.acento2, c.acento];
  return (
    <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden" }}>
      {PARTICULAS.map((p, i) => {
        const y = (((p.y0 - t * p.v) % 1) + 1) % 1; // sube y reaparece por abajo
        const x = p.x + Math.sin(t * 0.9 + p.fase) * p.sway;
        const d = Math.max(4, p.r * lado * 2);
        const borde = Math.min(y, 1 - y) < 0.06 ? Math.min(y, 1 - y) / 0.06 : 1;
        return <div key={i} style={{ position: "absolute", left: x * w - d / 2, top: y * h - d / 2, width: d, height: d, borderRadius: p.forma === "disco" ? "50%" : d * 0.15, background: cols[p.color], opacity: p.alfa * borde, transform: p.forma === "cuadrado" ? `rotate(${(t * 40 + p.fase * 57) % 360}deg)` : undefined, boxShadow: `0 0 ${d * 1.2}px ${withAlpha(cols[p.color], 0.5)}` }} />;
      })}
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ símbolo giratorio
/** Símbolo de marca grande, semitransparente, girando despacio en la esquina contraria al logo (el icono del kit o un anillo neutro). */
export const SimboloGiratorio: React.FC<{ spec: VideoSpec }> = ({ spec }) => {
  const th = useTheme();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const { w, h } = th.canvas;
  const lado = Math.min(w, h);
  const d = lado * 0.62;
  const pos = spec.logo.posicion;
  const izq = pos.endsWith("derecha") || pos === "centro";
  const abajo = pos.startsWith("arriba") || pos === "centro";
  const dark = oscuridadEn(spec, t);
  const entra = prog(t, 0, 1.2);
  return (
    <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden" }}>
      <div style={{ position: "absolute", width: d, height: d, [izq ? "left" : "right"]: -d * 0.28, [abajo ? "bottom" : "top"]: -d * 0.28, display: "flex", alignItems: "center", justifyContent: "center", opacity: 0.2 * entra, transform: `rotate(${t * 14}deg)` }}>
        <MarcaLogo logo={{ ...spec.logo, variante: "simbolo" }} h={d * 0.8} dark={dark} />
      </div>
    </AbsoluteFill>
  );
};
