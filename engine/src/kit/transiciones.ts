/**
 * Estilos CSS de las transiciones entre escenas (función pura, sin React).
 * Cada escena recibe un estilo de ENTRADA (si solapa con la anterior) y de SALIDA (si solapa con la siguiente).
 * `p` es el progreso lineal 0–1 del solape; el easing se aplica aquí.
 */
import type React from "react";
import { Easing } from "remotion";
import type { Frontera } from "../spec";
import { easeEditorial } from "./anim";

export type TipoTransicion = Frontera["transicion"]["tipo"];
export type EasingTransicion = Frontera["transicion"]["easing"];
export type Direccion = Frontera["transicion"]["direccion"];

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

const EASINGS: Record<EasingTransicion, (x: number) => number> = {
  editorial: easeEditorial,
  lineal: (x) => x,
  suave: Easing.inOut(Easing.sin),
  rebote: Easing.out(Easing.bounce),
};
/** Progreso con easing (0–1). */
export const progresoTransicion = (easing: EasingTransicion, x: number) => clamp01(EASINGS[easing](clamp01(x)));

export interface EstiloTransicion {
  /** Sobre el contenedor completo de la escena (fondo + contenido). */
  wrap: React.CSSProperties;
  /** Solo sobre la capa de fondo (cortina). */
  bg?: React.CSSProperties;
  /** Solo sobre el contenido (por encima del fondo). */
  content?: React.CSSProperties;
}

export interface ContextoTransicion {
  w: number;
  h: number;
  frame: number;
  transparente: boolean;
  direccion: Direccion;
}

const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Desplazamiento inicial (px) de la escena que entra según el lado por el que llega. */
const origen = (d: Direccion, w: number, h: number): [number, number] => (d === "derecha" ? [w, 0] : d === "izquierda" ? [-w, 0] : d === "arriba" ? [0, -h] : [0, h]);

/** Polígono (px) del barrido de reloj: desde las 12 en sentido horario hasta `frac` de vuelta. */
export const poligonoReloj = (frac: number, w: number, h: number): string => {
  const f = clamp01(frac);
  if (f >= 0.999) return "none";
  if (f <= 0) return `polygon(${w / 2}px ${h / 2}px, ${w / 2}px ${h / 2}px, ${w / 2}px ${h / 2}px)`;
  const cx = w / 2, cy = h / 2;
  const pt = (a: number) => {
    const dx = Math.sin(a), dy = -Math.cos(a);
    const t = Math.min(dx === 0 ? Infinity : cx / Math.abs(dx), dy === 0 ? Infinity : cy / Math.abs(dy));
    return `${(cx + dx * t).toFixed(1)}px ${(cy + dy * t).toFixed(1)}px`;
  };
  const total = f * Math.PI * 2;
  const pts = [`${cx}px ${cy}px`, pt(0)];
  const step = Math.PI / 12;
  for (let a = step; a < total; a += step) pts.push(pt(a));
  pts.push(pt(total));
  return `polygon(${pts.join(", ")})`;
};

/** Rectángulos horizontales visibles (path en px) para el glitch. */
const franjasGlitch = (e: number, h: number, w: number, frame: number): string => {
  if (e >= 0.97) return "none";
  const n = 9;
  const bucket = Math.floor(frame / 2);
  const rects: string[] = [];
  for (let j = 0; j < n; j++) {
    if (hash(bucket * 17 + j * 5.3) < e) rects.push(`M0 ${((j * h) / n).toFixed(1)}H${w}V${(((j + 1) * h) / n + 1).toFixed(1)}H0Z`);
  }
  return rects.length ? `path("${rects.join("")}")` : "inset(100% 0 0 0)";
};

/** Estilo de la escena que ENTRA. `x` = progreso lineal del solape. */
export const estiloEntrada = (tipo: TipoTransicion, easing: EasingTransicion, x: number, c: ContextoTransicion): EstiloTransicion => {
  const e = progresoTransicion(easing, x);
  const { w, h, direccion: d } = c;
  switch (tipo) {
    case "corte":
      return { wrap: {} };
    case "fundido":
      return { wrap: { opacity: e } };
    case "cortina": {
      const up = clamp01(e / 0.72);
      const ct = clamp01((e - 0.4) / 0.5);
      return { wrap: {}, bg: { transform: `translateY(${(1 - up) * 100}%)` }, content: { opacity: ct, transform: `translateY(${(1 - ct) * 24}px)` } };
    }
    case "deslizar":
    case "empujar": {
      const [ox, oy] = origen(d, w, h);
      return { wrap: { transform: `translate(${ox * (1 - e)}px, ${oy * (1 - e)}px)` } };
    }
    case "cortina_lateral": {
      const r = (1 - e) * 100;
      const inset = d === "derecha" ? `0 0 0 ${r}%` : d === "izquierda" ? `0 ${r}% 0 0` : d === "arriba" ? `0 0 ${r}% 0` : `${r}% 0 0 0`;
      return { wrap: { clipPath: `inset(${inset})` } };
    }
    case "cortina_circular":
      return { wrap: { clipPath: `circle(${(e * 72).toFixed(2)}% at 50% 50%)` } };
    case "giro": {
      const eje = d === "arriba" || d === "abajo" ? "X" : "Y";
      const s = d === "derecha" || d === "abajo" ? -1 : 1;
      if (e < 0.5) return { wrap: { opacity: 0, visibility: "hidden" } };
      return { wrap: { transform: `perspective(${Math.max(w, h) * 1.4}px) rotate${eje}(${s * (1 - (e - 0.5) * 2) * 90}deg)` } };
    }
    case "zoom":
      return { wrap: { opacity: e, transform: `scale(${0.82 + 0.18 * e})` } };
    case "desenfoque":
      return { wrap: { opacity: e, filter: `blur(${((1 - e) * 28).toFixed(2)}px)`, transform: `scale(${(1 + (1 - e) * 0.07).toFixed(3)})` } }; // la ampliación esconde el borde translúcido del desenfoque
    case "glitch": {
      const amp = Math.sin(Math.PI * clamp01(x)) * w * 0.05;
      const j = (hash(Math.floor(c.frame / 2) * 3.1) - 0.5) * 2 * amp;
      const hue = Math.sin(Math.PI * clamp01(x)) * (hash(Math.floor(c.frame / 2) + 7) * 120 - 60);
      return { wrap: { clipPath: franjasGlitch(e, h, w, c.frame), transform: `translateX(${j.toFixed(1)}px)`, filter: `hue-rotate(${hue.toFixed(0)}deg) saturate(${(1 + 0.8 * Math.sin(Math.PI * clamp01(x))).toFixed(2)})` } };
    }
    case "reloj":
      return { wrap: { clipPath: poligonoReloj(e, w, h) } };
  }
};

/** Estilo de la escena que SALE. */
export const estiloSalida = (tipo: TipoTransicion, easing: EasingTransicion, x: number, c: ContextoTransicion): EstiloTransicion => {
  const e = progresoTransicion(easing, x);
  const { w, h, direccion: d } = c;
  switch (tipo) {
    case "corte":
      return { wrap: { opacity: 0 } };
    case "fundido":
      return { wrap: c.transparente ? { opacity: 1 - e } : {} };
    case "empujar": {
      const [ox, oy] = origen(d, w, h);
      return { wrap: { transform: `translate(${-ox * e}px, ${-oy * e}px)` } };
    }
    case "giro": {
      const eje = d === "arriba" || d === "abajo" ? "X" : "Y";
      const s = d === "derecha" || d === "abajo" ? -1 : 1;
      if (e >= 0.5) return { wrap: { opacity: 0, visibility: "hidden" } };
      return { wrap: { transform: `perspective(${Math.max(w, h) * 1.4}px) rotate${eje}(${-s * e * 2 * 90}deg)` } };
    }
    case "zoom":
      return { wrap: { transform: `scale(${1 + 0.3 * e})`, ...(c.transparente ? { opacity: 1 - e } : {}) } };
    case "desenfoque":
      return { wrap: { filter: `blur(${(e * 28).toFixed(2)}px)`, transform: `scale(${(1 + e * 0.07).toFixed(3)})`, ...(c.transparente ? { opacity: 1 - e } : {}) } };
    case "glitch": {
      const amp = Math.sin(Math.PI * clamp01(x)) * w * 0.04;
      const j = (hash(Math.floor(c.frame / 2) * 5.7 + 2) - 0.5) * 2 * amp;
      return { wrap: { transform: `translateX(${j.toFixed(1)}px)`, filter: `saturate(${(1 + 0.6 * Math.sin(Math.PI * clamp01(x))).toFixed(2)})` } };
    }
    default:
      return { wrap: {} }; // deslizar, cortinas y reloj: la escena anterior queda debajo, cubierta por la que entra
  }
};
