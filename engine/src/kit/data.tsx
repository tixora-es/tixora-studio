import React from "react";
import { withAlpha } from "./color";
import { useGrafico } from "./graficos";
import { useScene, useTheme } from "./theme";

/** Formato numérico es-ES determinista (sin depender del locale del navegador). */
export const fmtNum = (v: number, decimals = 0) => {
  const s = Math.abs(v).toFixed(decimals);
  const [int, dec] = s.split(".");
  const g = int.length > 4 ? int.replace(/\B(?=(\d{3})+(?!\d))/g, ".") : int;
  return `${v < 0 ? "-" : ""}${g}${dec ? "," + dec : ""}`;
};

/** Cifras de ancho fijo por dígito (sin vibración al contar). El aspecto sigue `tema.graficos.estilo` (editorial · sólido · contorno · degradado). */
export const Digits: React.FC<{ text: string; size: number; color?: string; weight?: number; style?: React.CSSProperties }> = ({ text, size, color, weight, style }) => {
  const th = useTheme();
  const sc = useScene();
  const g = useGrafico();
  const col = color ?? sc.ink;
  let est: React.CSSProperties = { color: col, fontWeight: weight ?? 300 };
  if (g.estilo === "solido") est = { color: col, fontWeight: weight ?? 700 };
  else if (g.estilo === "contorno") est = { color: "transparent", fontWeight: weight ?? 500, WebkitTextStroke: `${Math.max(2, size * 0.022)}px ${col}`, paintOrder: "stroke fill" };
  else if (g.estilo === "degradado") est = { color: "transparent", fontWeight: weight ?? 600, backgroundImage: col === sc.ink ? `linear-gradient(135deg, ${sc.ink}, ${sc.accent})` : g.gradiente(col, "135deg"), WebkitBackgroundClip: "text", backgroundClip: "text" };
  return (
    <span style={{ display: "inline-block", fontFamily: th.fonts.titulos, fontSize: size, lineHeight: 0.9, letterSpacing: "-0.04em", whiteSpace: "pre", ...est, ...style }}>
      {Array.from(text).map((ch, i) => (/\d/.test(ch) ? <span key={i} style={{ display: "inline-block", width: "0.56em", textAlign: "center" }}>{ch}</span> : <span key={i}>{ch}</span>))}
    </span>
  );
};
/** Anchura aproximada (en em) de un texto en `Digits`. */
export const digitsEm = (text: string) => text.split("").reduce((n, c) => n + (/\d/.test(c) ? 0.56 : c === " " ? 0.25 : 0.32), 0);

export const useTono = () => {
  const th = useTheme();
  const sc = useScene();
  const c = th.tema.colores;
  return (tono: "acento" | "acento2" | "texto" | "bueno" | "aviso" | "malo") => (tono === "texto" ? sc.ink : tono === "acento" ? sc.accent : c[tono]);
};

/** Anillo de progreso. value 0..1. Estilo: editorial (trazo fino plano) · sólido (grueso con disco) · contorno (doble línea fina con punto) · degradado (trazo con degradado). */
export const Ring: React.FC<{ size: number; stroke: number; value: number; color: string; track: string; children?: React.ReactNode }> = ({ size, stroke: strokeBase, value, color, track, children }) => {
  const g = useGrafico();
  const sc = useScene();
  const stroke = g.estilo === "solido" ? strokeBase * 1.9 : g.estilo === "contorno" ? strokeBase * 0.4 : strokeBase;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  const gid = `ring-grad-${Math.round(size)}`;
  const ang = v * 2 * Math.PI;
  return (
    <div style={{ position: "relative", width: size, height: size, flex: "none" }}>
      <svg width={size} height={size} style={{ display: "block", overflow: "visible" }}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={g.par(color)[0]} />
            <stop offset="100%" stopColor={g.par(color)[1]} />
          </linearGradient>
        </defs>
        {g.estilo === "solido" && <circle cx={size / 2} cy={size / 2} r={r - stroke / 2} fill={withAlpha(color, 0.14)} />}
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={g.estilo === "contorno" ? withAlpha(sc.ink, 0.35) : track} strokeWidth={g.estilo === "contorno" ? Math.max(2, stroke * 0.6) : stroke} strokeDasharray={g.estilo === "contorno" ? `${stroke * 1.4} ${stroke * 1.4}` : undefined} />
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={g.estilo === "degradado" ? `url(#${gid})` : color} strokeWidth={stroke} strokeLinecap={g.estilo === "degradado" || g.estilo === "solido" ? "round" : "butt"} strokeDasharray={circ} strokeDashoffset={circ * (1 - v)} />
        </g>
        {g.estilo === "contorno" && v > 0.01 && <circle cx={size / 2 + r * Math.sin(ang)} cy={size / 2 - r * Math.cos(ang)} r={strokeBase * 0.75} fill="none" stroke={color} strokeWidth={Math.max(3, strokeBase * 0.28)} />}
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>{children}</div>
    </div>
  );
};

/** Línea de tendencia que se dibuja. p 0..1. Estilo: editorial (línea) · sólido (línea gruesa + área) · contorno (línea fina + puntos huecos) · degradado (línea y área con degradado). */
export const Spark: React.FC<{ w: number; h: number; data: number[]; p: number; color: string; sw?: number }> = ({ w, h, data, p, color, sw: swBase = 5 }) => {
  const g = useGrafico();
  const sw = g.estilo === "solido" ? swBase * 1.5 : g.estilo === "contorno" ? swBase * 0.5 : swBase;
  const mn = Math.min(...data), mx = Math.max(...data);
  const pts = data.map((v, i) => [(i / (data.length - 1)) * w, h - 8 - ((v - mn) / (mx - mn || 1)) * (h - 16)]);
  const d = pts.map((q, i) => `${i ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(" ");
  const area = `${d} L${w} ${h} L0 ${h} Z`;
  const last = pts[pts.length - 1];
  const gid = `spark-grad-${Math.round(w)}`;
  return (
    <svg width={w} height={h} style={{ overflow: "visible", display: "block" }}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={g.par(color)[1]} />
          <stop offset="100%" stopColor={color} />
        </linearGradient>
        <linearGradient id={`${gid}-a`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.4" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
        <clipPath id={`${gid}-c`}><rect x="-4" y="-20" width={Math.max(0, (w + 8) * p)} height={h + 40} /></clipPath>
      </defs>
      {(g.estilo === "solido" || g.estilo === "degradado") && <path d={area} clipPath={`url(#${gid}-c)`} fill={g.estilo === "solido" ? withAlpha(color, 0.2) : `url(#${gid}-a)`} />}
      <path d={d} fill="none" stroke={g.estilo === "degradado" ? `url(#${gid})` : color} strokeWidth={sw} strokeLinejoin={g.estilo === "editorial" ? "miter" : "round"} strokeLinecap={g.estilo === "editorial" ? "butt" : "round"} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
      {g.estilo === "contorno" && pts.map((q, i) => (i / (pts.length - 1) <= p + 1e-6 ? <circle key={i} cx={q[0]} cy={q[1]} r={sw * 2.2} fill="none" stroke={color} strokeWidth={sw} /> : null))}
      {g.estilo !== "contorno" && p >= 0.98 && (g.estilo === "editorial" ? <rect x={last[0] - sw * 1.4} y={last[1] - sw * 1.4} width={sw * 2.8} height={sw * 2.8} fill={color} /> : <circle cx={last[0]} cy={last[1]} r={sw * 1.6} fill={color} />)}
    </svg>
  );
};

/** Delta ▲▼ con color semántico. */
export const Delta: React.FC<{ up: boolean; color: string; size?: number; label?: string }> = ({ up, color, size = 40, label }) => {
  const th = useTheme();
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: size * 0.3, fontFamily: th.fonts.etiqueta, fontSize: size, color, lineHeight: 1 }}>
      <svg width={size * 0.8} height={size * 0.7} viewBox="0 0 16 14"><path d={up ? "M8 0L16 14H0Z" : "M0 0H16L8 14Z"} fill={color} /></svg>
      {label}
    </span>
  );
};
