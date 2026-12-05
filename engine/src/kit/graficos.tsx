import React from "react";
import { Easing, interpolate } from "remotion";
import { esFondoOscuro } from "../spec";
import { easeEditorial, prog, useT } from "./anim";
import { mix, withAlpha } from "./color";
import { useScene, useTheme } from "./theme";
import { Reveal } from "./ui";

/**
 * Aspecto y animación de los gráficos de datos (`tema.graficos`), compartidos por cifra, anillo, barras, KPI y tabla.
 *  - estilo: editorial (el de la marca: finos, planos) · solido (grueso, relleno pleno, pista marcada) · contorno (huecos, solo línea) · degradado.
 *  - animación: automática (easing editorial) · sin_animación (valor final desde el primer fotograma) · barrido (velocidad constante + máscara
 *    que descubre el gráfico de izquierda a derecha) · rebote (el valor rebota contra su meta).
 */
export const useGrafico = () => {
  const th = useTheme();
  const sc = useScene();
  const { estilo, animacion } = th.tema.graficos;
  const oscuro = sc.bg ? esFondoOscuro(sc.bg) : false;
  /** Pareja del degradado: de una versión clara del color (fondos claros) o del color a una más clara (fondos oscuros) hasta el color pleno. */
  const par = (color: string): [string, string] => (oscuro ? [color, mix(color, "#ffffff", 0.5)] : [mix(color, "#ffffff", 0.6), color]);
  const gradiente = (color: string, dir = "90deg") => {
    const [a, b] = par(color);
    return `linear-gradient(${dir}, ${a}, ${b})`;
  };
  /** Progreso 0..1 de un valor que se anima entre `start` y `start + dur` (s). */
  const p = (t: number, start: number, dur: number): number => {
    const d = Math.max(dur, 1e-6);
    if (animacion === "sin_animacion") return 1;
    if (animacion === "barrido") return interpolate(t, [start, start + d], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.linear });
    if (animacion === "rebote") return interpolate(t, [start, start + d * 1.15], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.bounce) });
    return prog(t, start, dur);
  };
  /** Interpolación `a`→`b` con la animación elegida. */
  const lerp = (t: number, start: number, dur: number, a: number, b: number) => a + (b - a) * p(t, start, dur);
  /** Aparición (opacidad) de un elemento del gráfico: con «sin animación» ya está desde el primer fotograma. */
  const fade = (t: number, start: number, dur: number) => (animacion === "sin_animacion" ? 1 : prog(t, start, dur));
  return { estilo, animacion, oscuro, par, gradiente, p, lerp, fade, easeEditorial };
};

/** Con animación «barrido» descubre el contenido de izquierda a derecha; con el resto no hace nada. */
export const Barrido: React.FC<{ t: number; start: number; dur: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ t, start, dur, children, style }) => {
  const g = useGrafico();
  if (g.animacion !== "barrido") return <div style={style}>{children}</div>;
  const k = g.p(t, start, dur);
  return <div style={{ clipPath: `inset(-10% ${(1 - k) * 100}% -10% -2%)`, ...style }}>{children}</div>;
};

/** Relleno de una barra según estilo. */
export const rellenoBarra = (g: ReturnType<typeof useGrafico>, color: string): React.CSSProperties => {
  if (g.estilo === "contorno") return { background: withAlpha(color, 0.14), border: `${3}px solid ${color}`, boxSizing: "border-box" };
  if (g.estilo === "degradado") return { background: g.gradiente(color) };
  return { background: color };
};

/** Entrada de una pieza del gráfico (fila de tabla, etiqueta) según la animación: automática = fundido + desplazamiento; sin animación = fija; barrido = descubierta de izquierda a derecha; rebote = cae y rebota. */
export const GReveal: React.FC<{ start: number; dy?: number; style?: React.CSSProperties; children: React.ReactNode }> = ({ start, dy = 16, style, children }) => {
  const g = useGrafico();
  const t = useT();
  const th = useTheme();
  if (g.animacion === "sin_animacion") return <div style={style}>{children}</div>;
  if (g.animacion === "barrido") {
    const k = g.p(t, start, 0.5 * th.motion.dur);
    return <div style={{ clipPath: `inset(-5% ${(1 - k) * 100}% -5% 0)`, ...style }}>{children}</div>;
  }
  if (g.animacion === "rebote") {
    const k = g.p(t, start, 0.6 * th.motion.dur);
    return <div style={{ opacity: t < start ? 0 : 1, transform: `translateY(${(1 - k) * dy * 3 * th.motion.k}px)`, ...style }}>{children}</div>;
  }
  return <Reveal start={start} dy={dy} style={style}>{children}</Reveal>;
};
