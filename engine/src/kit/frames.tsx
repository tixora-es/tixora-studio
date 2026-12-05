import React, { useEffect, useState } from "react";
import { continueRender, delayRender, useVideoConfig } from "remotion";
import { parseMedia } from "@remotion/media-parser";
import type { Medio } from "../spec";
import { AnotacionView, MediaEl, Redaccion } from "./anotaciones";
import { bouncy, prog, useT } from "./anim";
import { withAlpha } from "./color";
import { Dim, layoutMedio, parsePos, zoomAZona } from "./media-geom";
import { useScene, useTheme } from "./theme";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Tiempo (s) que dura en pantalla el medio actual (ventana `desdeS/hastaS`); por defecto la escena. */
export const MedioDuracion = React.createContext<number | null>(null);

// ------------------------------------------------------------------ medidas del medio (para colocar zonas en la IMAGEN)
const medidas = new Map<string, Dim>();
/** Dimensiones naturales del medio. Mantiene el render en espera (`delayRender`) hasta conocerlas; si falla, usa la caja. */
export const useMedioSize = (src: string, tipo: "imagen" | "video"): Dim | null => {
  const [size, setSize] = useState<Dim | null>(medidas.get(src) ?? null);
  const [handle] = useState(() => (medidas.has(src) ? null : delayRender(`Medidas de ${src}`, { timeoutInMilliseconds: 30_000 })));
  useEffect(() => {
    if (handle === null) return;
    let vivo = true;
    const fin = (d: Dim | null) => {
      if (d) medidas.set(src, d);
      if (vivo) setSize(d);
      continueRender(handle);
    };
    if (tipo === "video") {
      parseMedia({ src, fields: { dimensions: true }, acknowledgeRemotionLicense: true })
        .then((m) => fin(m.dimensions ? { w: m.dimensions.width, h: m.dimensions.height } : null))
        .catch(() => fin(null));
    } else {
      const img = new window.Image();
      img.onload = () => fin({ w: img.naturalWidth || 1, h: img.naturalHeight || 1 });
      img.onerror = () => fin(null);
      img.src = src;
    }
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handle]);
  return size;
};

/** Parámetros efectivos de movimiento: la zona de interés en modo zoom equivale a `zoom_zona`. */
const movimientoEfectivo = (m: Medio) => {
  if (m.movimiento === "ninguno" && m.zonaInteres?.modo === "zoom") return { mov: "zoom_zona" as const, zona: m.zonaInteres };
  return { mov: m.movimiento, zona: m.zona };
};

/**
 * Imagen o vídeo con movimiento (zoom_lento, ken_burns, paneo, zoom_zona, scroll de captura larga, parallax), entrada animada,
 * zona de interés, anotaciones, zonas difuminadas/pixeladas (aplicadas sobre los píxeles) y pie de foto.
 * `w`/`h` = tamaño en px de la caja. Las zonas 0–1 se miden sobre la imagen. `durS` = tiempo (s) que dura el medio en pantalla.
 */
export const MedioView: React.FC<{ medio: Medio; w: number; h: number; objectPosition?: string; durS?: number; style?: React.CSSProperties }> = ({ medio, w, h, objectPosition = "50% 50%", durS, style }) => {
  const t = useT();
  const th = useTheme();
  const sc = useScene();
  const { fps } = useVideoConfig();
  const nat = useMedioSize(medio.src, medio.tipo);
  const ventana = React.useContext(MedioDuracion);
  const dur = Math.max(0.1, durS ?? ventana ?? sc.duracionS);
  const pr = clamp(t / dur, 0, 1);
  const { mov, zona } = movimientoEfectivo(medio);
  const pos = parsePos(objectPosition);
  const box = { w, h };
  const lay = layoutMedio(nat, box, mov === "scroll" ? "ancho" : "cover", mov === "scroll" ? [0.5, 0] : pos);

  let transform = "none";
  let origin = "50% 50%";
  switch (mov) {
    case "zoom_lento":
      transform = `scale(${1 + 0.08 * pr})`;
      break;
    case "ken_burns":
      transform = `translate(${-3 * pr}%, ${-2 * pr}%) scale(${1.04 + 0.14 * pr})`;
      break;
    case "paneo":
      transform = `translateX(${3 - 6 * pr}%) scale(1.12)`;
      break;
    case "parallax":
      transform = `translate(${(0.5 - pr) * 0.06 * w}px, ${(0.5 - pr) * 0.02 * h}px) scale(1.1)`;
      break;
    case "scroll": {
      const recorrido = Math.max(0, lay.dh - h);
      transform = `translateY(${-recorrido * prog(t, 0.5, Math.max(1, dur - 1))}px)`;
      break;
    }
    case "zoom_zona":
      if (zona) {
        const z = zoomAZona(zona, lay, box, prog(t, 0.5, Math.max(0.8, dur * 0.5)));
        origin = "0 0";
        transform = `translate(${z.tx}px, ${z.ty}px) scale(${z.s})`;
      }
      break;
  }

  // entrada animada del propio medio
  const pe = prog(t, 0, 0.6 * th.motion.dur);
  let entrada: React.CSSProperties = {};
  if (medio.entrada === "fundido") entrada = { opacity: pe };
  else if (medio.entrada === "abajo") entrada = { opacity: pe, transform: `translateY(${(1 - pe) * h * 0.14}px)` };
  else if (medio.entrada === "deslizar") entrada = { opacity: pe, transform: `translateX(${(1 - pe) * -w * 0.16}px)` };
  else if (medio.entrada === "pop") {
    const s = bouncy(Math.round(t * fps), fps, 0, true);
    entrada = { opacity: Math.min(1, s * 3), transform: `scale(${0.7 + 0.3 * s})` };
  }

  const ocultar = [...(medio.ocultar ?? []), ...(medio.anotaciones ?? []).filter((a) => a.tipo === "difuminar" || a.tipo === "pixelar").map((a) => ({ zona: a.zona, modo: a.tipo as "difuminar" | "pixelar" }))];
  const interes = medio.zonaInteres?.modo === "resaltado" ? medio.zonaInteres : null;
  const id = medio.src.replace(/[^A-Za-z0-9]/g, "").slice(-12);
  const common: React.CSSProperties = { position: "absolute", left: lay.left, top: lay.top, width: lay.dw, height: lay.dh, transform, transformOrigin: origin, ...style };

  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
      {nat !== null && (
        <div style={{ position: "absolute", inset: 0, ...entrada }}>
          {mov === "parallax" && (
            <div style={{ position: "absolute", inset: -40, filter: "blur(26px) brightness(0.85)", transform: `translate(${(pr - 0.5) * 0.03 * w}px, 0) scale(1.12)` }}>
              <MediaEl medio={medio} copia fps={fps} style={{ objectFit: "cover" }} />
            </div>
          )}
          <div style={common}>
            <MediaEl medio={medio} fps={fps} />
            {interes && (
              <div style={{ position: "absolute", left: `${interes.x * 100}%`, top: `${interes.y * 100}%`, width: `${interes.w * 100}%`, height: `${interes.h * 100}%`, boxShadow: `0 0 0 6000px rgba(0,0,0,${0.58 * prog(t, 0.3, 0.6)})`, border: `${Math.max(3, 5 * th.canvas.u)}px solid ${th.tema.colores.acento}`, boxSizing: "border-box", borderRadius: th.radius * 0.3, opacity: prog(t, 0.3, 0.6) }} />
            )}
            {ocultar.map((o, i) => <Redaccion key={`o${i}`} zona={o.zona} modo={o.modo} medio={medio} lay={lay} id={`${id}${i}`} fps={fps} />)}
            {(medio.anotaciones ?? []).map((a, i) => <AnotacionView key={`a${i}`} a={a} index={i} lay={lay} />)}
          </div>
        </div>
      )}
      {medio.pie && (
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: `${th.ts(36)}px ${th.ts(24)}px ${th.ts(18)}px`, background: "linear-gradient(to top, rgba(0,0,0,0.7), rgba(0,0,0,0))", color: "#ffffff", fontFamily: th.fonts.texto, fontSize: th.ts(26), lineHeight: 1.15, opacity: prog(t, 0.4, 0.5) }}>{medio.pie}</div>
      )}
    </div>
  );
};

/** Varias capturas con fundido a la siguiente en `cambiosS`. */
export const Capturas: React.FC<{ medios: Medio[]; cambiosS: number[]; w: number; h: number; objectPosition?: string }> = ({ medios, cambiosS, w, h, objectPosition }) => {
  const t = useT();
  return (
    <>
      {medios.map((m, i) => (
        <div key={i} style={{ position: "absolute", inset: 0, opacity: i === 0 ? 1 : prog(t, cambiosS[i - 1] ?? 9999, 0.5) }}>
          <MedioView medio={m} w={w} h={h} objectPosition={objectPosition} />
        </div>
      ))}
    </>
  );
};

export const fitBox = (aspect: number, maxW: number, maxH: number) => {
  const w = Math.min(maxW, maxH * aspect);
  return { w, h: w / aspect };
};

const Appear: React.FC<{ at: number; children: React.ReactNode; w: number; h: number }> = ({ at, children, w, h }) => {
  const t = useT();
  const th = useTheme();
  const p = prog(t, at, 0.9 * th.motion.dur);
  const k = clamp((t - at) / 5, 0, 1);
  return <div style={{ width: w, height: h, opacity: p, transform: `translateY(${(1 - p) * 90 * th.motion.k}px) scale(${1 + 0.03 * k})`, transformOrigin: "50% 0%", flex: "none" }}>{children}</div>;
};

export const ASPECT = { movil: 0.45, tablet: 0.75, navegador: 1.55 } as const;

/** Marco de móvil o tablet. `w`×`h` es el tamaño exterior. */
export const DeviceFrame: React.FC<{ kind: "movil" | "tablet"; w: number; h: number; medios: Medio[]; cambiosS: number[]; at?: number }> = ({ kind, w, h, medios, cambiosS, at = 0.1 }) => {
  const th = useTheme();
  const sc = useScene();
  const bp = th.tema.formas.bordePx;
  const bw = bp <= 0 ? 0 : Math.max(4, w * 0.018 + bp); // «Sin borde»: el dispositivo se queda sin carcasa (solo esquinas y sombra)
  const r = w * (kind === "movil" ? 0.12 : 0.06);
  const frameColor = sc.ink;
  return (
    <Appear at={at} w={w} h={h}>
      <div style={{ position: "relative", width: "100%", height: "100%", border: bw > 0 ? `${bw}px solid ${frameColor}` : undefined, borderRadius: r, boxSizing: "border-box", overflow: "hidden", background: sc.bg ?? th.tema.colores.fondo, boxShadow: th.shadow }}>
        <Capturas medios={medios} cambiosS={cambiosS} w={w - bw * 2} h={h - bw * 2} objectPosition="50% 0%" />
        {kind === "movil" && bw > 0 && <div style={{ position: "absolute", left: "50%", top: w * 0.025, width: w * 0.26, height: w * 0.05, marginLeft: -w * 0.13, borderRadius: 999, background: frameColor, opacity: 0.9 }} />}
      </div>
    </Appear>
  );
};

/** Marco de navegador con barra de direcciones. */
export const BrowserFrame: React.FC<{ w: number; h: number; medios: Medio[]; cambiosS: number[]; url?: string; at?: number }> = ({ w, h, medios, cambiosS, url, at = 0.1 }) => {
  const th = useTheme();
  const sc = useScene();
  const bw = th.tema.formas.bordePx * 1.5;
  const bar = Math.max(44, h * 0.085);
  const r = Math.min(th.radius, 28) || 6;
  const dot = bar * 0.22;
  return (
    <Appear at={at} w={w} h={h}>
      <div style={{ width: "100%", height: "100%", border: bw > 0 ? `${bw}px solid ${sc.ink}` : undefined, borderRadius: r, boxSizing: "border-box", overflow: "hidden", background: sc.bg ?? th.tema.colores.fondo, display: "flex", flexDirection: "column", boxShadow: th.shadow }}>
        <div style={{ height: bar, flex: "none", display: "flex", alignItems: "center", gap: dot * 0.7, padding: `0 ${bar * 0.3}px`, borderBottom: bw > 0 ? `${bw}px solid ${sc.ink}` : undefined, background: withAlpha(sc.ink, 0.06) }}>
          {[0, 1, 2].map((i) => <span key={i} style={{ width: dot, height: dot, borderRadius: 999, background: withAlpha(sc.ink, 0.35) }} />)}
          <span style={{ marginLeft: bar * 0.3, flex: 1, height: bar * 0.56, borderRadius: Math.min(th.radius, bar * 0.28), background: withAlpha(sc.ink, 0.09), display: "flex", alignItems: "center", padding: `0 ${bar * 0.3}px`, fontFamily: th.fonts.etiqueta, fontSize: bar * 0.34, color: sc.inkSec, overflow: "hidden", whiteSpace: "nowrap" }}>{url ?? ""}</span>
        </div>
        <div style={{ position: "relative", flex: 1 }}>
          <Capturas medios={medios} cambiosS={cambiosS} w={w - bw * 2} h={h - bar - bw * 2} objectPosition="50% 0%" />
        </div>
      </div>
    </Appear>
  );
};
