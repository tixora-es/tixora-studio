import React from "react";
import { useEncaje } from "./encaje";
import { bestInk } from "./color";
import { prog, useT } from "./anim";
import { AnimText } from "./text";
import { useScene, useTheme } from "./theme";

/** Fade + desplazamiento (reveal de la web). Respeta velocidad/intensidad del tema y «sin animación». */
export const Reveal: React.FC<{ start: number; children: React.ReactNode; style?: React.CSSProperties; dy?: number; dx?: number; dur?: number }> = ({ start, children, style, dy = 36, dx = 0, dur = 0.7 }) => {
  const t = useT();
  const { motion, tema } = useTheme();
  if (tema.animacionTexto.includes("sin_animacion")) return <div style={style}>{children}</div>;
  const p = prog(t, start, dur * motion.dur);
  return <div style={{ opacity: p, transform: `translate(${(1 - p) * dx * motion.k}px, ${(1 - p) * dy * motion.k}px)`, ...style }}>{children}</div>;
};

/** Zona de contenido (respeta zonas seguras). Todo el layout de las escenas vive aquí dentro. */
export const Area: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => {
  const { canvas } = useTheme();
  const a = canvas.area;
  const ref = useEncaje<HTMLDivElement>();
  return <div ref={ref} style={{ position: "absolute", left: a.x, top: a.y, width: a.w, height: a.h, display: "flex", flexDirection: "column", justifyContent: "center", ...style }}>{children}</div>;
};

export const Box: React.FC<{ x: number; y: number; w: number; h: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ x, y, w, h, children, style }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: h, ...style }}>{children}</div>
);

export const bracketed = (text: string, on: boolean) => (on ? `[ ${text} ]` : text);

/** Etiqueta [01] (fuente de etiqueta, caja de acento oscuro). */
export const Tag: React.FC<{ children: React.ReactNode; bg?: string; fg?: string; size?: number; style?: React.CSSProperties }> = ({ children, bg, fg, size = 30, style }) => {
  const th = useTheme();
  const b = bg ?? th.accentDeep;
  return (
    <span style={{ display: "inline-flex", fontFamily: th.fonts.etiqueta, fontSize: size, lineHeight: 1, padding: `${size * 0.27}px ${size * 0.5}px ${size * 0.3}px`, background: b, color: fg ?? bestInk(b, ["#ffffff", "#111111"]), borderRadius: Math.min(th.radius, size * 0.4), whiteSpace: "pre", ...style }}>
      {children}
    </span>
  );
};

/**
 * Chip: MAYÚSCULAS, tracking -0.04em, con corchetes si el tema los pide. Forma según `formas.chip`:
 * sólido (esquinas del tema) · contorno (sin relleno, borde de `bordePx`, mín. 2 px) · píldora · cuadrado · sin fondo (solo texto de acento).
 */
export const Chip: React.FC<{ children: React.ReactNode; bg?: string; fg?: string; size?: number; bracket?: boolean; style?: React.CSSProperties }> = ({ children, bg, fg, size = 32, bracket, style }) => {
  const th = useTheme();
  const sc = useScene();
  const forma = th.tema.formas.chip;
  const b = bg ?? th.tema.colores.acento2;
  const br = bracket ?? th.tema.formas.corchetes;
  const relleno = forma === "solido" || forma === "pildora" || forma === "cuadrado";
  const radio = forma === "pildora" ? 999 : forma === "cuadrado" ? 0 : Math.min(th.radius, size * 0.5);
  const color = fg ?? (relleno ? bestInk(b, [th.tema.colores.texto, "#111111", "#ffffff"]) : forma === "contorno" ? sc.ink : sc.accent);
  const borde = forma === "contorno" ? `${Math.max(2, th.tema.formas.bordePx)}px solid ${fg ?? sc.ink}` : undefined;
  return (
    <span style={{ display: "inline-block", fontFamily: th.fonts.texto, fontWeight: 400, fontSize: size, lineHeight: 0.9, letterSpacing: "-0.04em", textTransform: "uppercase", padding: forma === "pildora" ? "0.27em 0.7em" : forma === "sin_fondo" ? "0.27em 0" : "0.27em 0.385em", background: relleno ? b : "transparent", border: borde, color, borderRadius: radio, whiteSpace: "pre", ...style }}>
      {br ? <>[&nbsp;{children}&nbsp;]</> : children}
    </span>
  );
};

/** Símbolo decorativo suelto (+ < > ]) con parpadeo de entrada. */
export const Sym: React.FC<{ ch: string; x: number | string; y: number | string; size: number; start: number; color?: string }> = ({ ch, x, y, size, start, color }) => {
  const t = useT();
  const th = useTheme();
  const sc = useScene();
  if (t < start) return null;
  const p = prog(t, start, 0.5);
  const fl = t - start < 0.26 ? 0.55 + 0.45 * Math.abs(Math.sin((t - start) * 40)) : 1;
  return <div style={{ position: "absolute", left: x, top: y, fontFamily: th.fonts.titulos, fontWeight: 300, fontSize: size, lineHeight: 1, color: color ?? sc.accent, opacity: p * fl * 0.9 }}>{ch}</div>;
};

/** Eyebrow: [0N] + [ ETIQUETA ] + línea fina que se dibuja hasta el borde. */
export const Eyebrow: React.FC<{ n?: string; label?: string; start?: number; size?: number }> = ({ n, label, start = 0, size }) => {
  const t = useT();
  const th = useTheme();
  const sc = useScene();
  const fs = size ?? th.ts(30);
  const p = prog(t, start, 0.9 * th.motion.dur);
  const br = th.tema.formas.corchetes;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: fs * 0.7, width: "100%", opacity: Math.min(1, p * 2) }}>
      {n && <Tag size={fs}>{br ? `[${n}]` : n}</Tag>}
      {label && <AnimText text={bracketed(label.toUpperCase(), br)} start={start} size={fs} role="etiqueta" weight={400} color={sc.accent} tracking="0" anim={th.tema.animacionTexto.includes("sin_animacion") ? "sin_animacion" : "scramble"} efectos={false} lineHeight={1} style={{ whiteSpace: "pre-wrap", minWidth: 0 }} />}
      {th.tema.formas.bordePx > 0 && <div style={{ flex: 1, height: th.tema.formas.bordePx, background: sc.line, transformOrigin: "left", transform: `scaleX(${p})` }} />}
    </div>
  );
};

export const Arrow: React.FC<{ size?: number; color: string; sw?: number }> = ({ size = 40, color, sw = 1.8 }) => (
  <svg width={size} height={size * (16 / 17)} viewBox="0 0 17 16" fill="none" stroke={color} strokeWidth={sw}>
    <path d="M15.75 12.9V0.9H2.75" />
    <path d="M0.75 14.9L15.75 0.9" />
  </svg>
);

/** Botón CTA según `formas.boton`: flecha · sólido · contorno · texto. */
export const CtaButton: React.FC<{ text: string; start: number; height?: number; style?: React.CSSProperties }> = ({ text, start, height = 112, style }) => {
  const t = useT();
  const th = useTheme();
  const sc = useScene();
  const { tema } = th;
  if (t < start && !tema.animacionTexto.includes("sin_animacion")) return null;
  const p = prog(t, start, 0.7 * th.motion.dur);
  const nudge = Math.max(0, Math.sin((t - start - 0.7) * 3)) * 5;
  const kind = tema.formas.boton;
  const label = bracketed(text, tema.formas.corchetes);
  const fs = height * 0.43;
  const bw = tema.formas.bordePx;
  const boton = tema.colores.boton; // color de botón del kit de marca (sin él: acento / acento2 / tinta de la escena)
  const bg = kind === "flecha" ? boton ?? tema.colores.acento2 : kind === "solido" ? boton ?? tema.colores.acento : "transparent";
  const tinta = boton ?? sc.ink;
  const fg = kind === "contorno" || kind === "texto" ? tinta : bestInk(bg, [tema.colores.texto, "#111111", "#ffffff"]);
  return (
    <div style={{ width: "100%", height, background: bg, border: kind === "contorno" ? `${Math.max(2, bw * 1.5)}px solid ${tinta}` : undefined, borderRadius: th.radius, boxShadow: kind === "texto" ? "none" : th.shadow, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "space-between", padding: kind === "flecha" ? `0 ${height * 0.09}px 0 ${height * 0.32}px` : `0 ${height * 0.32}px`, opacity: p, transform: `translateY(${(1 - p) * 36 * th.motion.k}px)`, ...style }}>
      <span style={{ fontFamily: th.fonts.subtitulos, fontWeight: 400, fontSize: fs, letterSpacing: "-0.04em", color: fg, whiteSpace: "pre", textDecoration: kind === "texto" ? "underline" : undefined, textUnderlineOffset: "0.15em" }}>{label}</span>
      {kind === "flecha" ? (
        <span style={{ width: height * 0.82, height: height * 0.82, background: "#ffffff", border: bw > 0 ? `${bw}px solid ${tema.colores.texto}` : undefined, borderRadius: Math.min(th.radius, height * 0.2), display: "flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box" }}>
          <span style={{ transform: `translate(${nudge}px, ${-nudge}px)`, display: "flex" }}><Arrow size={height * 0.39} color={bestInk("#ffffff", [tema.colores.texto, "#111111"])} /></span>
        </span>
      ) : (
        <Arrow size={height * 0.36} color={fg} />
      )}
    </div>
  );
};

/** Esquinas en «L» (formas.esquinasL). */
export const Corner: React.FC<{ pos: "tl" | "br"; size?: number; w?: number; style?: React.CSSProperties; color?: string }> = ({ pos, size = 44, w = 8, style, color }) => {
  const th = useTheme();
  if (!th.tema.formas.esquinasL) return null;
  return <div style={{ position: "absolute", width: size, height: size, borderColor: color ?? th.tema.colores.acento2, borderStyle: "solid", borderWidth: 0, ...(pos === "tl" ? { left: 0, top: 0, borderLeftWidth: w, borderTopWidth: w } : { right: 0, bottom: 0, borderRightWidth: w, borderBottomWidth: w }), ...style }} />;
};

/** Línea fina que se dibuja. */
export const Hair: React.FC<{ start: number; color?: string; dur?: number; style?: React.CSSProperties }> = ({ start, color, dur = 0.9, style }) => {
  const t = useT();
  const th = useTheme();
  const sc = useScene();
  if (th.tema.formas.bordePx <= 0) return null; // «Sin borde»: sin líneas separadoras
  return <div style={{ width: "100%", height: th.tema.formas.bordePx, background: color ?? sc.line, transformOrigin: "left", transform: `scaleX(${prog(t, start, dur * th.motion.dur)})`, ...style }} />;
};

/** Rótulo de cifras ilustrativas, siempre dentro del área segura. */
export const Disclaimer: React.FC<{ show?: boolean; text?: string }> = ({ show = true, text = "Datos de ejemplo" }) => {
  const t = useT();
  const th = useTheme();
  const sc = useScene();
  if (!show) return null;
  const a = th.canvas.area;
  const fs = th.ts(24);
  return <div style={{ position: "absolute", ...(th.logoAbajoIzquierda ? { right: th.canvas.w - (a.x + a.w) } : { left: a.x }), top: a.y + a.h + fs * 0.4, fontFamily: th.fonts.etiqueta, fontSize: fs, color: sc.inkSec, opacity: 0.85 * prog(t, 0.4, 0.4), letterSpacing: 0 }}>{bracketed(text.toUpperCase(), true)}</div>;
};
