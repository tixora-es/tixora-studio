// Remates en la franja libre (pista con flecha, botón con cursor), pegatina inclinada y cursor con clics.
import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import type { Escena, VideoSpec } from "../spec";
import { useT } from "./anim";
import { bestInk, mix, withAlpha } from "./color";
import { useSalida } from "./ciclo";
import { degradadoCss, esSuave } from "./estilo";
import { useScene, useTheme } from "./theme";

export const ALTO_REMATE = 130;

/** Cursor en `x,y`; en cada instante de `clics` se encoge y suelta una onda. */
export const Cursor: React.FC<{ x: number; y: number; clics?: number[]; size?: number }> = ({ x, y, clics = [], size = 48 }) => {
  const t = useT();
  const th = useTheme();
  const c = clics.map((a) => (t >= a && t < a + 0.45 ? (t - a) / 0.45 : 0)).find((v) => v > 0) ?? 0;
  return (
    <div style={{ position: "absolute", left: x, top: y, zIndex: 20, transform: `scale(${1 - 0.14 * Math.sin(Math.PI * c)})`, transformOrigin: "0 0" }}>
      {c > 0 && <div style={{ position: "absolute", left: -size * 0.6, top: -size * 0.6, width: size * 1.2, height: size * 1.2, border: `3px solid ${th.tema.colores.acento}`, borderRadius: esSuave(th.tema) ? 999 : 0, opacity: 1 - c, transform: `scale(${0.4 + c * 1.2})` }} />}
      <svg width={size * 0.82} height={size} viewBox="0 0 23 28"><path d="M2 2l18 13-8 1.5 4.5 8.5-3.5 2-4.5-8.6L2 24z" fill="#111111" stroke="#ffffff" strokeWidth={1.6} strokeLinejoin="round" /></svg>
    </div>
  );
};

/** Franja de los remates: la del diseño o, sin ella, el pie del área segura. */
export const franjaDe = (spec: Pick<VideoSpec, "franjaLibre">, areaBottom: number, u: number) =>
  spec.franjaLibre ? { y: spec.franjaLibre.desde * u, h: Math.min(ALTO_REMATE * u, (spec.franjaLibre.hasta - spec.franjaLibre.desde) * u) } : { y: areaBottom - ALTO_REMATE * u, h: ALTO_REMATE * u };

export const Adornos: React.FC<{ spec: VideoSpec; adornos: NonNullable<Escena["adornos"]>; durS: number; desdeS: number; fija: boolean }> = ({ spec, adornos, durS, desdeS, fija }) => {
  const th = useTheme();
  const sc = useScene();
  const t = useT();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const salida = useSalida(desdeS);
  const { canvas: c, tema } = th;
  const u = c.u;
  const suave = esSuave(tema);
  const franja = franjaDe(spec, c.safe ? c.h - c.safe.bottom - 40 * u : c.h, u);
  const entra = (at: number) => Math.max(0, Math.min(1, (t - at) / 0.4));
  const at = fija ? 0 : Math.min(durS * 0.45, 2.4);
  const vaiven = Math.sin((frame / fps) * Math.PI * 2) * 7 * u;
  const boton = tema.colores.boton ?? tema.colores.acento2;
  const fondoBoton = suave ? degradadoCss(tema, mix(tema.colores.acento, "#000000", 0.45), tema.colores.acento) : boton;
  const tinta = suave ? "#ffffff" : bestInk(boton, [tema.colores.texto, "#111111", "#ffffff"]);
  const sombra = tema.formas.sombra === "bloque" ? `${8 * u}px ${8 * u}px 0 ${tema.colores.texto}` : th.shadow;
  const press = 1 - 0.04 * Math.sin(Math.PI * Math.max(0, Math.min(1, (t - at - 1.1) / 0.45)));
  const pop = fija ? 1 : Math.max(0, 1 - Math.exp(-9 * Math.max(0, t - at - 0.3)) * Math.cos(18 * Math.max(0, t - at - 0.3)));
  const fila: React.CSSProperties = { position: "absolute", left: 0, right: 0, top: franja.y, height: franja.h, display: "flex", justifyContent: "center", alignItems: "center", opacity: entra(at) * salida };
  return (
    <>
      {adornos.boton ? (
        <div style={fila}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 28 * u, height: 100 * u, padding: `0 ${20 * u}px 0 ${44 * u}px`, background: fondoBoton, color: tinta, borderRadius: suave ? 999 : th.radius, border: !suave && tema.formas.bordePx ? `${tema.formas.bordePx * u}px solid ${tema.colores.texto}` : undefined, boxShadow: sombra, fontFamily: th.fonts.subtitulos, fontWeight: suave ? 700 : 500, fontSize: 40 * u, whiteSpace: "nowrap", transform: `scale(${press})` }}>
            {adornos.boton}
            <span style={{ width: 62 * u, height: 62 * u, borderRadius: suave ? 999 : 0, background: "#ffffff", color: "#111111", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 36 * u }}>→</span>
          </span>
          {!fija && <Cursor x={c.w / 2 + 150 * u + (1 - entra(at + 0.5)) * 220 * u} y={franja.h * 0.55 + (1 - entra(at + 0.5)) * 140 * u} clics={[at + 1.1]} size={52 * u} />}
        </div>
      ) : adornos.pista ? (
        <div style={fila}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 18 * u, padding: suave ? `${18 * u}px ${34 * u}px` : 0, borderRadius: 999, background: suave ? withAlpha(sc.ink, 0.1) : "transparent", color: suave ? sc.ink : sc.accent, fontFamily: th.fonts.etiqueta, fontWeight: suave ? 700 : 400, fontSize: 30 * u, textTransform: "uppercase", letterSpacing: suave ? "0.06em" : 0, whiteSpace: "pre" }}>
            {tema.formas.corchetes ? `[ ${adornos.pista} ]` : adornos.pista}
            <span style={{ display: "inline-block", transform: `translateY(${vaiven}px)` }}>↓</span>
          </span>
        </div>
      ) : null}
      {adornos.pegatina && (
        <div style={{ position: "absolute", right: c.safe.right + 24 * u, top: franja.y - 120 * u, zIndex: 15, opacity: Math.min(1, pop * 2) * salida, transform: `rotate(-7deg) scale(${pop})` }}>
          <span style={{ display: "inline-block", padding: `${16 * u}px ${30 * u}px`, background: tema.colores.aviso, color: bestInk(tema.colores.aviso, ["#ffffff", "#111111"], 3), border: `${3 * u}px solid ${tema.colores.texto}`, boxShadow: `${8 * u}px ${8 * u}px 0 ${tema.colores.texto}`, borderRadius: suave ? 20 * u : 0, fontFamily: th.fonts.titulos, fontWeight: 600, fontSize: 40 * u, whiteSpace: "nowrap" }}>
            {adornos.pegatina}
          </span>
        </div>
      )}
    </>
  );
};
