import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

/** Easing editorial: cubic-bezier(0.22, 1, 0.36, 1). */
export const EASE = [0.22, 1, 0.36, 1] as const;
export const easeEditorial = Easing.bezier(EASE[0], EASE[1], EASE[2], EASE[3]);
export const SCRAMBLE_CHARS = "<>/{}[]+-#10=*";

/** Tiempo local (s) de la escena (dentro de un Sequence el frame ya es local). */
export const useT = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return f / fps;
};

const CURVAS = {
  editorial: easeEditorial,
  power2: Easing.out(Easing.quad),
  power3: Easing.out(Easing.cubic),
  expo: Easing.out(Easing.exp),
  lineal: Easing.linear,
};
let curva: (x: number) => number = easeEditorial;
/** La curva del tema. La fija el ThemeProvider antes de pintar nada; es la misma para todo el vídeo. */
export const fijarCurva = (c: keyof typeof CURVAS | readonly [number, number, number, number]) => {
  curva = typeof c === "string" ? CURVAS[c] : Easing.bezier(...c);
};

/** Progreso 0..1 con la curva del tema (editorial por defecto). */
export const prog = (t: number, start: number, dur = 0.7) =>
  interpolate(t, [start, start + Math.max(dur, 1e-6)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: curva });

export const lerpP = (t: number, start: number, dur: number, a: number, b: number) => a + (b - a) * prog(t, start, dur);

/** Muelle «Bouncy» (stiffness 600 / damping 15), el del acordeón azul. */
export const useBouncy = (start: number, reverse = false) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f - Math.round(start * fps), fps, config: { stiffness: 600, damping: 15, mass: 1 } });
  return reverse ? 1 - s : s;
};
/** Muelle que se puede llamar por palabra/letra (no es un hook). */
export const bouncy = (frame: number, fps: number, startS: number, soft = false) =>
  spring({ frame: frame - Math.round(startS * fps), fps, config: soft ? { stiffness: 200, damping: 18 } : { stiffness: 600, damping: 15, mass: 1 } });

const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** Scramble de la web: se descifra de izquierda a derecha; los caracteres rotan cada ~45 ms. */
export const scrambleText = (text: string, p: number, frame: number, fps: number, seed = 0) => {
  const n = text.length;
  const roll = Math.floor((frame / fps) / 0.045);
  return text
    .split("")
    .map((ch, i) => (ch === " " || i / n < p ? ch : SCRAMBLE_CHARS[Math.floor(hash(roll * 31 + i * 7 + seed) * SCRAMBLE_CHARS.length)]))
    .join("");
};
