import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { esFondoOscuro, type AnimacionTexto, type Tema } from "../spec";
import { bouncy, prog, scrambleText } from "./anim";
import { degradadoCss, esSuave, usaOla } from "./estilo";
import { bestInk, mix, withAlpha } from "./color";
import { useScene, useTheme } from "./theme";

// ------------------------------------------------------------------ efectos de texto
export const hasEffect = (tema: Tema, e: Tema["efectosTexto"][number]) => tema.efectosTexto.includes(e);

/** Efectos de bloque (sombra, contorno, glow) como estilo CSS. Los de palabra clave (caja, subrayado, tachado) van en AnimText. */
export const textEffectStyle = (tema: Tema, size: number, accent: string, ink: string): React.CSSProperties => {
  const s: React.CSSProperties = {};
  const shadows: string[] = [];
  const em = (v: number) => `${(v * size).toFixed(2)}px`;
  if (hasEffect(tema, "sombra_bloque")) shadows.push(`${em(0.05)} ${em(0.05)} 0 ${accent}`, `${em(0.09)} ${em(0.09)} 0 ${withAlpha(accent, 0.5)}`);
  else if (hasEffect(tema, "sombra_dura")) shadows.push(`${em(0.04)} ${em(0.04)} 0 ${withAlpha("#000000", 0.55)}`);
  else if (hasEffect(tema, "sombra_suave")) shadows.push(`0 ${em(0.04)} ${em(0.14)} ${withAlpha("#000000", 0.3)}`);
  if (hasEffect(tema, "glow_neon")) shadows.push(`0 0 ${em(0.06)} ${withAlpha("#ffffff", 0.9)}`, `0 0 ${em(0.3)} ${accent}`, `0 0 ${em(0.7)} ${accent}`);
  else if (hasEffect(tema, "glow")) shadows.push(`0 0 ${em(0.35)} ${withAlpha(accent, 0.7)}`);
  if (shadows.length) s.textShadow = shadows.join(", ");
  if (hasEffect(tema, "contorno_grueso") || hasEffect(tema, "contorno")) {
    const w = hasEffect(tema, "contorno_grueso") ? 0.055 : 0.025;
    s.WebkitTextStroke = `${(w * size).toFixed(2)}px ${accent}`; // contorno en el color de acento (visible sobre el fondo)
    s.paintOrder = "stroke fill";
  }
  return s;
};

// ------------------------------------------------------------------ AnimText
const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const CHAR_MODES: AnimacionTexto[] = ["letra_a_letra", "maquina_escribir"];

export interface AnimTextProps {
  text: string;
  /** Segundos (locales a la escena) en que empieza la animación. */
  start?: number;
  /** Tamaño en px de diseño (ya con escala de texto aplicada por quien llama). */
  size: number;
  role?: "titulos" | "subtitulos" | "texto" | "etiqueta";
  weight?: number;
  color?: string;
  lineHeight?: number;
  tracking?: string;
  align?: "left" | "center";
  anim?: AnimacionTexto;
  destacadas?: string[];
  /** Aplica sombra/contorno/glow/degradado/fondo del tema. Por defecto solo en `titulos`. */
  efectos?: boolean;
  uppercase?: boolean;
  style?: React.CSSProperties;
}

export const useAnim = (index = 0, override?: AnimacionTexto): AnimacionTexto => {
  const { tema } = useTheme();
  if (override) return override;
  if (tema.animacionTexto.includes("sin_animacion")) return "sin_animacion";
  if (index === 0 && usaOla(tema)) return "ola";
  return tema.animacionTexto[index % Math.max(1, tema.animacionTexto.length)] ?? "reveal";
};

export const AnimText: React.FC<AnimTextProps> = ({ text, start = 0, size, role = "titulos", weight = 300, color, lineHeight = 0.95, tracking = "-0.04em", align = "left", anim, destacadas = [], efectos, uppercase, style }) => {
  const th = useTheme();
  const sc = useScene();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { tema, motion } = th;
  const t = frame / fps;
  const ink = color ?? sc.ink;
  const mode = anim ?? "reveal";
  const useFx = efectos ?? role === "titulos";
  // El diseño manda sobre los valores del componente.
  const rol = tema.tipografia[role];
  const peso = role === "titulos" ? (th.pesoTitulos ?? weight) : (rol?.peso ?? weight);
  const interlineado = rol?.interlineado ?? lineHeight;
  const interletraje = rol?.tracking === undefined ? tracking : `${rol.tracking}em`;
  // Con degradado y caja a la vez, el degradado va en la caja y el resto del titular queda liso.
  const cajaDegradada = useFx && hasEffect(tema, "degradado") && hasEffect(tema, "caja_resalte");
  const ola = mode === "ola";
  const D = (x: number) => x * motion.dur;
  const K = motion.k;

  const hlSet = new Set(destacadas.flatMap((d) => d.split(/\s+/).map(norm)).filter(Boolean));
  const lines = text.split("\n");
  const wordsAll = lines.flatMap((l, li) => l.split(/\s+/).filter(Boolean).map((w, wi) => ({ w, li, wi })));
  const total = wordsAll.length;
  const charsAll = wordsAll.reduce((n, x) => n + x.w.length, 0);

  // Estilo de la palabra destacada según efectos del tema.
  const boxBg = sc.bg && sc.bg.toLowerCase() === tema.colores.acento2.toLowerCase() ? tema.colores.acento : tema.colores.acento2;
  const boxFg = cajaDegradada ? "#ffffff" : bestInk(boxBg, [tema.colores.texto, "#111111", "#ffffff"]);
  const hlMode = hasEffect(tema, "caja_resalte") ? "caja" : hasEffect(tema, "subrayado") ? "subrayado" : hasEffect(tema, "tachado") ? "tachado" : "color";

  const gradA = ink, gradB = sc.accent;
  const colorAt = (frac: number) => (useFx && hasEffect(tema, "degradado") && !cajaDegradada ? mix(gradA, gradB, frac) : ink);

  const fx = useFx ? textEffectStyle(tema, size, sc.accent, ink) : {};
  const fondoTxt = useFx && (hasEffect(tema, "fondo_texto") || hasEffect(tema, "fondo_cristal"));
  const cristal = useFx && hasEffect(tema, "fondo_cristal");

  // progreso del bloque (modos no segmentados)
  const dur = mode === "maquina_escribir" ? Math.max(0.6, charsAll * 0.045) * motion.dur : D(mode === "mascara" ? 0.9 : 0.7);
  const pBlock = prog(t, start, D(0.7));

  const blockStyle: React.CSSProperties = {};
  if (mode === "sin_animacion") {
    /* estático */
  } else if (mode === "reveal") {
    blockStyle.opacity = pBlock;
    blockStyle.transform = `translateY(${(1 - pBlock) * 36 * K}px)`;
  } else if (mode === "desenfoque") {
    blockStyle.opacity = Math.min(1, pBlock * 1.6);
    blockStyle.filter = `blur(${(1 - pBlock) * 14 * K}px)`;
    blockStyle.transform = `scale(${1 + (1 - pBlock) * 0.03 * K})`;
  } else if (mode === "deslizar") {
    blockStyle.opacity = Math.min(1, pBlock * 2);
    blockStyle.transform = `translateX(${(1 - pBlock) * -140 * K}px)`;
  } else if (mode === "mascara") {
    const p = prog(t, start, dur);
    blockStyle.clipPath = `inset(-0.2em ${(1 - p) * 100}% -0.2em -0.1em)`;
    blockStyle.transform = `translateX(${(1 - p) * -24 * K}px)`;
  }
  const blockHidden = (mode === "reveal" || mode === "desenfoque" || mode === "deslizar") && t < start;

  let ci = 0; // índice global de carácter
  // Ola: cada letra salta una vez, 0,028 s después de la anterior.
  const salto = (g: number) => {
    const x = (t - 0.05 - g * 0.028) / 0.5;
    return x > 0 && x < 1 ? -Math.sin(Math.PI * x) * 0.16 * size : 0;
  };
  const renderWord = (item: { w: string; li: number; wi: number }, i: number) => {
    const hl = hlSet.has(norm(item.w));
    const frac = total > 1 ? i / (total - 1) : 0;
    const wordStyle: React.CSSProperties = { display: "inline-block", position: "relative" };
    let inner: React.ReactNode;

    const wStart = start + i * D(mode === "palabra_a_palabra" ? 0.13 : 0.1);
    if (mode === "palabra_a_palabra") {
      const p = prog(t, wStart, D(0.6));
      wordStyle.opacity = t < wStart ? 0 : Math.min(1, p * 2);
      wordStyle.transform = `translateY(${(1 - p) * 30 * K}px)`;
    } else if (mode === "escala_muelle") {
      const s = bouncy(frame, fps, wStart);
      wordStyle.opacity = t < wStart ? 0 : 1;
      const from = Math.max(0, 1 - 0.5 * K);
      wordStyle.transform = `scale(${from + (1 - from) * s})`;
    } else if (mode === "rebote") {
      const s = bouncy(frame, fps, wStart);
      wordStyle.opacity = t < wStart ? 0 : 1;
      wordStyle.transform = `translateY(${(1 - s) * 70 * K}px)`;
    }

    const letters = Array.from(item.w);
    const baseCi = ci;
    ci += letters.length;
    const wordColor = colorAt(frac);
    const hlFg = hlMode === "caja" ? boxFg : hlMode === "color" ? sc.accent : undefined;
    const textColor = hl && hlFg ? hlFg : wordColor;

    if (ola) {
      inner = letters.map((ch, k) => (
        <span key={k} style={{ display: "inline-block", transform: `translateY(${salto(baseCi + k)}px)`, color: textColor }}>{ch}</span>
      ));
    } else if (CHAR_MODES.includes(mode)) {
      const typing = mode === "maquina_escribir";
      const per = typing ? dur / Math.max(1, charsAll) : D(0.035);
      const shown = typing ? Math.floor(Math.max(0, t - start) / per) : 0;
      inner = letters.map((ch, k) => {
        const g = baseCi + k;
        const col = hl && hlFg ? hlFg : colorAt(charsAll > 1 ? g / (charsAll - 1) : 0);
        if (typing) {
          const visible = g < shown;
          const caret = g === shown - 1 && (Math.floor(t * 2) % 2 === 0 || g < charsAll - 1);
          return <span key={k} style={{ opacity: visible ? 1 : 0, color: col, boxShadow: caret ? `${(0.07 * size).toFixed(1)}px 0 0 0 ${col}` : undefined }}>{ch}</span>;
        }
        const p = prog(t, start + g * per, D(0.4));
        return <span key={k} style={{ display: "inline-block", opacity: p, transform: `translateY(${(1 - p) * 22 * K}px)`, color: col }}>{ch}</span>;
      });
    } else if (mode === "scramble") {
      const p = Math.max(0, Math.min(1, (t - (start + i * D(0.06))) / D(0.9)));
      const shownTxt = t < start ? item.w : p >= 1 ? item.w : scrambleText(item.w, p, frame, fps, i);
      inner = (
        <span style={{ position: "relative", display: "inline-block", opacity: t < start ? 0 : p >= 1 ? 1 : 0.4 + 0.6 * p, color: textColor }}>
          <span style={{ visibility: "hidden" }}>{item.w}</span>
          <span style={{ position: "absolute", left: 0, top: 0, whiteSpace: "nowrap" }}>{shownTxt}</span>
        </span>
      );
    } else {
      inner = <span style={{ color: textColor }}>{item.w}</span>;
    }

    // decoraciones de palabra destacada
    let deco: React.ReactNode = null;
    if (hl) {
      const dStart = mode === "palabra_a_palabra" || mode === "escala_muelle" || mode === "rebote" ? wStart + 0.1 : start + D(0.35);
      const wipe = ola ? 1 : prog(t, dStart, D(0.5));
      if (hlMode === "caja") {
        deco = <span style={{ position: "absolute", left: cajaDegradada ? "-0.06em" : "-0.12em", right: cajaDegradada ? "-0.06em" : "-0.12em", top: "0.02em", bottom: "-0.06em", background: cajaDegradada ? degradadoCss(tema, mix(tema.colores.acento, "#000000", 0.5), tema.colores.acento2 === tema.colores.acento ? tema.colores.acento : mix(tema.colores.acento, "#ffffff", 0.12)) : boxBg, transformOrigin: "left", transform: `${cajaDegradada && esSuave(tema) ? "rotate(-1.5deg) " : ""}scaleX(${wipe})`, zIndex: 0, borderRadius: th.radius > 0 ? Math.min(th.radius, size * (cajaDegradada ? 0.08 : 0.25)) : 0 }} />;
      } else if (hlMode === "subrayado") {
        deco = <span style={{ position: "absolute", left: 0, right: 0, bottom: "0.0em", height: Math.max(3, size * 0.07), background: sc.accent, transformOrigin: "left", transform: `scaleX(${wipe})`, zIndex: 0 }} />;
      } else if (hlMode === "tachado") {
        deco = <span style={{ position: "absolute", left: "-0.04em", right: "-0.04em", top: "52%", height: Math.max(3, size * 0.06), background: tema.colores.malo, transformOrigin: "left", transform: `scaleX(${wipe})`, zIndex: 2 }} />;
      }
    }

    const cursiva = hl && hasEffect(tema, "cursiva_clave");
    const wrapped = hl ? (
      <span style={{ position: "relative", zIndex: 1, display: "inline-block", fontStyle: cursiva ? "italic" : undefined }}>{inner}</span>
    ) : inner;

    return (
      <React.Fragment key={`${item.li}-${item.wi}`}>
        {item.wi === 0 && item.li > 0 && <br />}
        <span style={wordStyle}>
          {deco}
          {wrapped}
        </span>{" "}
      </React.Fragment>
    );
  };

  const words = wordsAll.map(renderWord);
  const content = fondoTxt ? (
    <span
      style={{
        // «fondo»: banda de acento muy suave sobre el fondo de la escena (se lee también sobre fondos lisos y sobre fotos);
        // «cristal»: vidrio translúcido con desenfoque del fondo y borde fino.
        background: cristal ? withAlpha(sc.bg && esFondoOscuro(sc.bg) ? "#ffffff" : tema.colores.acento, sc.bg && esFondoOscuro(sc.bg) ? 0.14 : 0.1) : withAlpha(mix(sc.bg ?? tema.colores.fondo, tema.colores.acento, 0.2), 0.92),
        backdropFilter: cristal ? "blur(14px) saturate(1.2)" : undefined,
        border: cristal ? `${Math.max(1.5, size * 0.012)}px solid ${withAlpha(sc.ink, 0.16)}` : undefined,
        padding: `${0.06 * size}px ${0.22 * size}px ${0.1 * size}px`,
        boxDecorationBreak: "clone",
        WebkitBoxDecorationBreak: "clone",
        borderRadius: th.radius > 0 ? Math.min(th.radius, size * 0.4) : 0,
        lineHeight: 1,
      }}
    >
      {words}
    </span>
  ) : (
    words
  );

  return (
    <div
      style={{
        fontFamily: th.fonts[role],
        fontWeight: peso,
        fontSize: size,
        lineHeight: fondoTxt ? interlineado + 0.2 : interlineado,
        letterSpacing: interletraje,
        textAlign: align,
        wordSpacing: cajaDegradada ? "0.08em" : undefined,
        color: ink,
        textTransform: uppercase ? "uppercase" : undefined,
        ...fx,
        ...blockStyle,
        visibility: blockHidden ? "hidden" : undefined,
        ...style,
      }}
    >
      {content}
    </div>
  );
};
