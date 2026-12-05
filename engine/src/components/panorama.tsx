// Panorama: un lienzo único de N diapositivas. Cada pieza pinta ese mismo lienzo desplazado, así que las costuras casan solas.
// Colocación fija (px sobre 1080 de ancho): texto arriba (a ±90 de las costuras), aviso y dibujo en el centro de la
// diapositiva, los objetos que cruzan solo en las costuras y el hilo en una franja inferior propia.
import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import type { z } from "zod";
import type { Momento, PanoramaProps } from "../spec";
import { bestInk, mix } from "../kit/color";
import { fitText } from "../kit/fit";
import { useTheme } from "../kit/theme";
import { Cruzado, Dibujo, type Pinturas } from "./ilustraciones";

const ANCHO = 1080;
const CIELOS: Record<Momento, string> = { amanecer: "#ffe1c4", mediodia: "#bfe6f5", tarde: "#a9d3ea", atardecer: "#f2b48f", noche: "#1d2c4a" };
const NOMBRES: Record<Momento, string> = { amanecer: "Amanece", mediodia: "Mediodía", tarde: "Tarde", atardecer: "Atardece", noche: "Noche" };

export const Panorama: React.FC<z.infer<typeof PanoramaProps>> = (props) => {
  const th = useTheme();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { w, h } = th.canvas;
  const { colores } = th.tema;
  const pano = props.panorama ?? { indice: 0, vecinos: [{ momento: props.momento, cruza: props.cruza }], periodoS: 5, quieto: false };
  const total = pano.vecinos.length;
  const largo = total * ANCHO;
  const indice = Math.min(pano.indice, total - 1);
  const periodo = Math.max(1, Math.round(pano.periodoS * fps));
  const t = pano.quieto ? 0 : (frame % periodo) / periodo;
  const escala = w / ANCHO;
  const alto = h / escala;

  const tinta = bestInk("#ffffff", [colores.texto, "#111111"]);
  const p: Pinturas = { tinta, papel: "#ffffff", acento: colores.acento, claro: colores.acento2, bueno: colores.bueno, aviso: colores.aviso, malo: colores.malo, mono: th.fonts.etiqueta };
  // Momentos: el que falte hereda el anterior.
  const dia = pano.vecinos.some((v) => v.momento);
  let ultimo: Momento = pano.vecinos.find((v) => v.momento)?.momento ?? "mediodia";
  const momentos = pano.vecinos.map((v) => (ultimo = v.momento ?? ultimo));
  const claro = bestInk(colores.fondo, ["#ffffff", "#111111"]) === "#111111" ? colores.fondo : "#f4f8fb";

  const hiloY = alto - 200;
  const amplitud = 42;
  // El hilo sube en el centro de cada diapositiva y baja en las costuras.
  const camino = dia
    ? `M -40 ${hiloY} L ${largo + 40} ${hiloY}`
    : `M 0 ${hiloY + amplitud} ` + Array.from({ length: total }, (_, i) => {
        const x = i * ANCHO;
        return `C ${x + 250} ${hiloY + amplitud} ${x + 290} ${hiloY - amplitud} ${x + 540} ${hiloY - amplitud} C ${x + 790} ${hiloY - amplitud} ${x + 830} ${hiloY + amplitud} ${x + 1080} ${hiloY + amplitud}`;
      }).join(" ");

  const x0 = indice * ANCHO;
  const ultima = indice === total - 1;
  const nocheAqui = dia && momentos[indice] === "noche";
  const tarjeta: React.CSSProperties = { background: "#ffffff", border: `3px solid ${tinta}`, boxShadow: `8px 8px 0 ${tinta}`, boxSizing: "border-box", color: tinta };
  const mono: React.CSSProperties = { fontFamily: th.fonts.etiqueta, textTransform: "uppercase", letterSpacing: "0.04em", whiteSpace: "nowrap" };
  const anchoTexto = 880;
  // Un titular largo ocupa dos líneas: más pequeño para que el bloque no llegue a la franja del aviso.
  const size = fitText(props.titulo, anchoTexto - 60, 160, { max: props.titulo.length > 18 ? 68 : 108, min: 44, lineHeight: 1.1, charW: 0.56 });
  const marca = props.destacada?.toLowerCase().split(/\s+/) ?? [];
  const boton = ultima ? props.boton : undefined;

  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: ANCHO, height: alto, overflow: "hidden", transform: `scale(${escala})`, transformOrigin: "top left" }}>
      <div style={{ position: "absolute", left: -x0, top: 0, width: largo, height: alto }}>
        <svg width={largo} height={alto} style={{ position: "absolute", left: 0, top: 0 }}>
          <defs>
            <linearGradient id="pano-cielo" x1="0" y1="0" x2={largo} y2="0" gradientUnits="userSpaceOnUse">
              {/* Color propio en casi toda la diapositiva (contraste estable) y mezcla alrededor de cada costura. */}
              {momentos.flatMap((m, i) => [0.14, 0.86].map((en) => <stop key={`${i}-${en}`} offset={(i + en) / total} stopColor={dia ? CIELOS[m] : i % 2 ? mix(claro, colores.acento2, 0.18) : claro} />))}
            </linearGradient>
            <pattern id="pano-puntos" width={60} height={60} patternUnits="userSpaceOnUse">
              <circle cx={30} cy={30} r={3} fill={dia ? "#ffffff" : colores.acento} opacity={dia ? 0.35 : 0.2} />
            </pattern>
          </defs>
          <rect width={largo} height={alto} fill="url(#pano-cielo)" />
          <rect width={largo} height={alto} fill="url(#pano-puntos)" />
          <path d={camino} transform="translate(7 9)" fill="none" stroke={tinta} strokeWidth={34} opacity={0.3} />
          <path d={camino} fill="none" stroke={tinta} strokeWidth={34} />
          <path d={camino} fill="none" stroke={colores.acento2} strokeWidth={22} />
          <path d={camino} fill="none" stroke="#ffffff" strokeWidth={5} strokeDasharray="14 22" strokeDashoffset={-t * 36 * 4} />
        </svg>
        {momentos.map((m, i) => (
          <React.Fragment key={i}>
            <div style={{ position: "absolute", left: i * ANCHO + 540 - 40, top: (dia ? hiloY : hiloY - amplitud) - 40, width: 80, height: 80, borderRadius: 40, background: i === total - 1 ? colores.bueno : "#ffffff", border: `4px solid ${tinta}`, boxShadow: `5px 5px 0 ${tinta}`, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: th.fonts.titulos, fontWeight: 700, fontSize: 40, color: i === total - 1 ? "#ffffff" : tinta }}>
              {i + 1}
            </div>
            {dia && (
              <div style={{ position: "absolute", left: i * ANCHO + 390, width: 300, top: hiloY + 46, display: "flex", justifyContent: "center" }}>
                <span style={{ ...tarjeta, ...mono, fontSize: 24, padding: "6px 14px", boxShadow: `4px 4px 0 ${tinta}` }}>{NOMBRES[m]}</span>
              </div>
            )}
          </React.Fragment>
        ))}
        {pano.vecinos.slice(0, -1).map((v, i) =>
          v.cruza ? (
            <div key={i} style={{ position: "absolute", left: (i + 1) * ANCHO - 140, top: 690 }}>
              <Cruzado tipo={v.cruza} p={p} t={t} />
            </div>
          ) : null,
        )}

        {/* Contenido propio de esta diapositiva. */}
        <div style={{ position: "absolute", left: x0 + 90, top: 104, width: anchoTexto, height: 380, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 20 }}>
          {props.etiqueta && <div style={{ ...mono, ...tarjeta, fontSize: 28, padding: "8px 16px", boxShadow: `5px 5px 0 ${tinta}` }}>{props.etiqueta}</div>}
          <div style={{ ...(dia ? { ...tarjeta, padding: "20px 28px", maxWidth: anchoTexto } : { color: tinta }), display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ fontFamily: th.fonts.titulos, fontWeight: th.pesoTitulos ?? 600, fontSize: size, lineHeight: 1.1, letterSpacing: "-0.035em" }}>
              {props.titulo.split(/\s+/).map((palabra, i) => {
                const en = marca.includes(palabra.toLowerCase().replace(/[.,;:!?¡¿«»]/g, ""));
                return (
                  <React.Fragment key={i}>
                    {i > 0 && " "}
                    <span style={en ? { background: colores.acento2, color: bestInk(colores.acento2, [tinta, "#ffffff"]), padding: "0 0.08em" } : undefined}>{palabra}</span>
                  </React.Fragment>
                );
              })}
            </div>
            {props.texto && <div style={{ fontFamily: th.fonts.texto, fontSize: 38, lineHeight: 1.22 }}>{props.texto}</div>}
          </div>
        </div>
        {props.aviso && (
          <div style={{ position: "absolute", left: x0 + 200, width: 680, top: 520, height: 120, display: "flex", justifyContent: "center", alignItems: "center" }}>
            <div style={{ ...tarjeta, padding: "16px 28px", fontFamily: th.fonts.texto, fontWeight: 600, fontSize: 36, lineHeight: 1.18, textAlign: "center" }}>{props.aviso}</div>
          </div>
        )}
        {boton ? (
          <div style={{ position: "absolute", left: x0 + 200, width: 680, top: 645, display: "flex", flexDirection: "column", alignItems: "center", gap: 20 }}>
            <div style={{ ...tarjeta, background: colores.acento2, color: bestInk(colores.acento2, [tinta, "#ffffff"]), padding: "28px 44px", fontFamily: th.fonts.titulos, fontWeight: 600, fontSize: 48, whiteSpace: "nowrap", transform: `scale(${1 + 0.025 * Math.max(0, Math.sin(t * Math.PI * 4))})` }}>{boton} →</div>
            {props.guarda && <div style={{ fontFamily: th.fonts.texto, fontWeight: 600, fontSize: 36, color: nocheAqui ? "#ffffff" : tinta }}>{props.guarda}</div>}
            {props.ilustracion && (
              <div style={{ width: 340, height: 200 }}>
                <div style={{ transform: "scale(0.5)", transformOrigin: "top left" }}><Dibujo tipo={props.ilustracion} p={p} t={t} rotulo={props.rotulo} /></div>
              </div>
            )}
          </div>
        ) : (
          props.ilustracion && (
            <div style={{ position: "absolute", left: x0 + 200, top: 662 }}>
              <Dibujo tipo={props.ilustracion} p={p} t={t} rotulo={props.rotulo} />
            </div>
          )
        )}
      </div>
    </div>
  );
};
