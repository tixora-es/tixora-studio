import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { oscuridadEn, type VideoSpec } from "../spec";
import { mix } from "./color";
import { useTheme } from "./theme";

export const BANDA_SERIE = 48;

/** Numeración n/N, puntos de progreso y «DESLIZA →». Fija: se lee igual en un PNG que en un clip. */
export const SerieLayer: React.FC<{ spec: VideoSpec }> = ({ spec }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const th = useTheme();
  const serie = spec.serie;
  if (!serie) return null;
  const dark = oscuridadEn(spec, frame / fps);
  const color = mix(th.tema.colores.texto, "#ffffff", dark);
  const fila: React.CSSProperties = {
    position: "absolute", left: serie.margenX, right: serie.margenX, height: BANDA_SERIE, display: "flex", alignItems: "center",
    fontFamily: th.fonts.etiqueta, fontSize: 30, lineHeight: 1, color, pointerEvents: "none",
  };
  const ultima = serie.n === serie.total;
  return (
    <>
      {serie.etiqueta && (
        <div style={{ ...fila, top: serie.topY, right: serie.margenX + 120, color: th.tema.colores.acento, textTransform: "uppercase", whiteSpace: "nowrap", overflow: "hidden" }}>{serie.etiqueta}</div>
      )}
      {serie.pestana && !ultima && (
        <div style={{ position: "absolute", right: 0, top: "62%", width: 44, height: 180, background: th.tema.colores.acento2, border: `3px solid ${th.tema.colores.texto}`, borderRight: "none", boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg width={22} height={34} viewBox="0 0 12 18" fill="none" stroke={th.tema.colores.texto} strokeWidth={2.6}><path d="M3 2l7 7-7 7" /></svg>
        </div>
      )}
      {serie.numeracion && (
        <div style={{ ...fila, top: serie.topY, justifyContent: "flex-end" }}>
          {serie.n}/{serie.total}
        </div>
      )}
      {serie.desliza && (
        <div style={{ ...fila, top: serie.bottomY, justifyContent: "space-between" }}>
          <span style={{ display: "flex", gap: 12 }}>
            {Array.from({ length: serie.total }, (_, i) => (
              <span key={i} style={{ width: i + 1 === serie.n ? 40 : 14, height: 14, borderRadius: serie.puntos === "cuadrados" ? 0 : 7, background: color, opacity: i + 1 === serie.n ? 1 : 0.35 }} />
            ))}
          </span>
          {!ultima && <span>DESLIZA →</span>}
        </div>
      )}
    </>
  );
};
