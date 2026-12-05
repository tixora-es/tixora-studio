import React from "react";
import { OffthreadVideo, Img } from "remotion";
import type { Medio } from "../spec";
import { prog, useT } from "./anim";
import { Tag } from "./ui";
import { useTheme } from "./theme";
import { Layout, Zona, ladoPixel, radioDesenfoque } from "./media-geom";

type Anotacion = NonNullable<Medio["anotaciones"]>[number];

/** `true` en las capas secundarias del desenfoque de movimiento: no repiten el audio de los vídeos. */
export const CapaMuda = React.createContext(false);

/** El medio dibujado (imagen o vídeo) a tamaño completo del rectángulo de la imagen. `copia` = no reproduce audio. */
export const MediaEl: React.FC<{ medio: Medio; style?: React.CSSProperties; copia?: boolean; fps: number }> = ({ medio, style, copia, fps }) => {
  const st: React.CSSProperties = { width: "100%", height: "100%", display: "block", objectFit: "fill", ...style };
  const capaMuda = React.useContext(CapaMuda);
  if (medio.tipo === "video") {
    const ini = medio.inicioS !== undefined ? Math.round(medio.inicioS * fps) : undefined;
    return <OffthreadVideo src={medio.src} muted={copia || capaMuda || medio.silenciado} trimBefore={ini} style={st} />;
  }
  return <Img src={medio.src} style={st} />;
};

/** Zona tapada en el render: copia de la imagen/vídeo con desenfoque fuerte o pixelado, recortada a la zona. No hay forma de recuperar el original del fotograma. */
export const Redaccion: React.FC<{ zona: Zona; modo: "difuminar" | "pixelar"; medio: Medio; lay: Layout; id: string; fps: number }> = ({ zona, modo, medio, lay, id, fps }) => {
  const left = zona.x * lay.dw, top = zona.y * lay.dh;
  const w = zona.w * lay.dw, h = zona.h * lay.dh;
  const filter = modo === "difuminar" ? `blur(${radioDesenfoque({ w, h })}px)` : `url(#px-${id})`;
  const B = ladoPixel({ w, h });
  return (
    <div data-redaccion={modo} style={{ position: "absolute", left, top, width: w, height: h, overflow: "hidden" }}>
      {modo === "pixelar" && (
        <svg width="0" height="0" style={{ position: "absolute" }}>
          <filter id={`px-${id}`} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
            <feFlood x={B / 2} y={B / 2} width="1" height="1" />
            <feComposite width={B} height={B} />
            <feTile result="tiles" />
            <feComposite in="SourceGraphic" in2="tiles" operator="in" />
            <feMorphology operator="dilate" radius={B / 2} />
          </filter>
        </svg>
      )}
      <div style={{ position: "absolute", left: -left, top: -top, width: lay.dw, height: lay.dh, filter }}>
        <MediaEl medio={medio} copia fps={fps} />
      </div>
    </div>
  );
};

const px = (n: number) => `${n.toFixed(1)}px`;

/** Anotación dibujada sobre la imagen (coordenadas de la imagen). */
export const AnotacionView: React.FC<{ a: Anotacion; index: number; lay: Layout }> = ({ a, index, lay }) => {
  const t = useT();
  const th = useTheme();
  const color = a.color ?? th.tema.colores.acento;
  const at = a.desdeS ?? 0.4 + index * 0.35;
  const p = prog(t, at, 0.5 * th.motion.dur);
  if (t < at) return null;
  const u = th.canvas.u;
  const sw = Math.max(4, 6 * u);
  const x = a.zona.x * lay.dw, y = a.zona.y * lay.dh, w = a.zona.w * lay.dw, h = a.zona.h * lay.dh;
  const halo = "drop-shadow(0 0 2px rgba(255,255,255,0.9)) drop-shadow(0 2px 6px rgba(0,0,0,0.35))";
  const abs: React.CSSProperties = { position: "absolute", left: x, top: y, width: w, height: h, boxSizing: "border-box" };

  switch (a.tipo) {
    case "recuadro":
      return <div style={{ ...abs, border: `${sw}px solid ${color}`, borderRadius: th.radius * 0.3, opacity: p, transform: `scale(${1.06 - 0.06 * p})`, filter: halo }} />;
    case "circulo": {
      const rx = (w / 2) * 1.18, ry = (h / 2) * 1.18;
      return (
        <svg style={{ position: "absolute", left: x + w / 2 - rx - sw, top: y + h / 2 - ry - sw, overflow: "visible", filter: halo }} width={rx * 2 + sw * 2} height={ry * 2 + sw * 2}>
          <ellipse cx={rx + sw} cy={ry + sw} rx={rx} ry={ry} fill="none" stroke={color} strokeWidth={sw} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} strokeLinecap="round" transform={`rotate(-90 ${rx + sw} ${ry + sw})`} />
        </svg>
      );
    }
    case "subrayado":
      return <div style={{ position: "absolute", left: x, top: y + h + sw * 0.5, width: w, height: sw * 1.4, background: color, transformOrigin: "left", transform: `scaleX(${p})`, filter: halo }} />;
    case "resaltado":
      return <div style={{ ...abs, background: color, opacity: 0.38, mixBlendMode: "multiply", transformOrigin: "left", transform: `scaleX(${p})` }} />;
    case "flecha": {
      const cx = x + w / 2, cy = y + h / 2;
      let vx = lay.dw / 2 - cx, vy = lay.dh / 2 - cy;
      const len = Math.hypot(vx, vy);
      if (len < 1) { vx = -1; vy = -1; } else { vx /= len; vy /= len; }
      const tEdge = Math.min(vx === 0 ? Infinity : w / 2 / Math.abs(vx), vy === 0 ? Infinity : h / 2 / Math.abs(vy));
      const gap = sw * 2;
      const ex = cx + vx * (tEdge + gap), ey = cy + vy * (tEdge + gap);
      const L = Math.min(lay.dw, lay.dh) * 0.2;
      const sx = ex + vx * L, sy = ey + vy * L;
      const head = sw * 4;
      const ang = Math.atan2(ey - sy, ex - sx);
      const hx = (k: number) => ex - Math.cos(ang + k) * head, hy = (k: number) => ey - Math.sin(ang + k) * head;
      const ox = sx + (ex - sx) * p, oy = sy + (ey - sy) * p; // la línea se dibuja hacia la zona
      return (
        <svg style={{ position: "absolute", left: 0, top: 0, overflow: "visible", filter: halo }} width={lay.dw} height={lay.dh}>
          <line x1={sx} y1={sy} x2={ox} y2={oy} stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <polygon points={`${ex},${ey} ${hx(0.5)},${hy(0.5)} ${hx(-0.5)},${hy(-0.5)}`} fill={color} opacity={p > 0.9 ? 1 : 0} />
        </svg>
      );
    }
    case "numero": {
      const n = a.texto ?? String(index + 1).padStart(2, "0");
      const fs = th.ts(30);
      return (
        <div style={{ position: "absolute", left: x, top: y, transform: `translate(-30%, -60%) scale(${0.6 + 0.4 * p})`, opacity: p, filter: halo }}>
          <Tag size={fs} bg={color} fg="#ffffff">{th.tema.formas.corchetes ? `[${n}]` : n}</Tag>
        </div>
      );
    }
    case "etiqueta":
    case "texto": {
      if (!a.texto) return null;
      const fs = th.ts(30);
      const abajo = a.zona.y + a.zona.h < 0.82;
      const left = Math.max(0, Math.min(lay.dw * 0.62, x));
      return (
        <div style={{ position: "absolute", left, top: abajo ? y + h + fs * 0.5 : y - fs * 2.1, opacity: p, transform: `translateY(${(1 - p) * 12}px)`, filter: halo, maxWidth: lay.dw * 0.8 }}>
          <span style={{ display: "inline-block", fontFamily: th.fonts.texto, fontSize: fs, lineHeight: 1.1, padding: `${fs * 0.3}px ${fs * 0.55}px`, background: color, color: "#ffffff", borderRadius: Math.min(th.radius, fs * 0.5), letterSpacing: "-0.02em", whiteSpace: "nowrap" }}>{a.texto}</span>
          <span style={{ position: "absolute", left: fs * 0.7, [abajo ? "top" : "bottom"]: -fs * 0.5, width: sw * 0.6, height: fs * 0.5, background: color }} />
        </div>
      );
    }
    default:
      return null; // difuminar/pixelar los pinta <Redaccion>
  }
};
