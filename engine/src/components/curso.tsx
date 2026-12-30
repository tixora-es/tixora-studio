// Clips de curso: cortinilla, cartel de pausa y diagramas. Pensados para 16:9 y válidos en cualquier lienzo.
import React from "react";
import type { z } from "zod";
import { ajustar, sinPartir } from "../propio/base";
import type { CartelPausaProps, CortinillaProps, DiagramaProps } from "../spec";
import { prog, useT } from "../kit/anim";
import { bestInk, mix, withAlpha } from "../kit/color";
import { fitText } from "../kit/fit";
import { useScene, useTheme } from "../kit/theme";

/** Entrada escalonada: aparece desde abajo. */
const Entra: React.FC<{ en: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ en, children, style }) => {
  const p = prog(useT(), en, 0.5);
  return <div style={{ ...style, opacity: p, translate: `0 ${(1 - p) * 24}px` }}>{children}</div>;
};

const useEstilo = () => {
  const th = useTheme();
  const sc = useScene();
  const { u } = th.canvas;
  // Un logo de esquina superior reserva su franja.
  const area = th.canvas.area;
  const azul = mix(th.tema.colores.acento, "#000000", bestInk(sc.bg ?? th.tema.colores.fondo, ["#ffffff", "#111111"]) === "#ffffff" ? 0 : 0.22);
  return { th, sc, u, area, azul };
};

const Etiqueta: React.FC<{ texto: string }> = ({ texto }) => {
  const { th, sc, u, azul } = useEstilo();
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 24 * u }}>
      <span style={{ fontFamily: th.fonts.etiqueta, fontSize: th.ts(32), color: azul, textTransform: "uppercase", whiteSpace: "nowrap" }}>{th.tema.formas.corchetes ? `[ ${texto} ]` : texto}</span>
      <span style={{ flex: 1, height: 2 * u, background: sc.line }} />
    </div>
  );
};

export const Cortinilla: React.FC<z.infer<typeof CortinillaProps>> = ({ variante, numero, etiqueta, titulo, subtitulo }) => {
  const { th, sc, u, area } = useEstilo();
  const modulo = variante === "modulo" && !!numero;
  const ancho = area.w * (modulo ? 0.66 : 1);
  const size = sinPartir(titulo, th.fonts.titulos, ancho, fitText(titulo, ancho, area.h * 0.4, { max: th.titulo(modulo ? 92 : 108), min: 40 * u, lineHeight: 1.08 }), th.pesoTitulos ?? 300);
  return (
    <div style={{ position: "absolute", left: area.x, top: area.y, width: area.w, height: area.h }}>
      {modulo && (
        <Entra en={0.2} style={{ position: "absolute", right: 0, bottom: area.h * 0.04, fontFamily: th.fonts.titulos, fontWeight: 300, fontSize: Math.min(area.h * 0.55, area.w * 0.28), lineHeight: 0.8, color: withAlpha(th.tema.colores.acento, 0.16) }}>{numero}</Entra>
      )}
      {(etiqueta || numero) && <div style={{ position: "absolute", left: 0, right: 0, top: area.h * 0.08 }}><Etiqueta texto={etiqueta ?? numero!} /></div>}
      <div style={{ position: "absolute", left: 0, top: area.h * 0.24, width: ancho, display: "flex", flexDirection: "column", gap: 36 * u }}>
        <Entra en={0.15} style={{ fontFamily: th.fonts.titulos, fontWeight: th.pesoTitulos ?? 300, fontSize: size, lineHeight: 1.08, letterSpacing: "-0.02em", color: sc.ink }}>{titulo}</Entra>
        {subtitulo && <Entra en={0.45} style={{ fontFamily: th.fonts.texto, fontSize: th.ts(38), lineHeight: 1.25, color: sc.inkSec }}>{subtitulo}</Entra>}
      </div>
    </div>
  );
};

export const CartelPausa: React.FC<z.infer<typeof CartelPausaProps>> = ({ etiqueta, titulo, pasos }) => {
  const { th, sc, u, area, azul } = useEstilo();
  const w = Math.min(area.w, 1400 * u), h = Math.min(area.h * 0.92, 760 * u);
  const lado = 56 * u;
  const size = fitText(titulo, w - 200 * u, h * 0.24, { max: th.titulo(76), min: 32 * u, lineHeight: 1.1 });
  const esquina = (vertical: "top" | "bottom", horizontal: "left" | "right") => (
    <span style={{ position: "absolute", [vertical]: 0, [horizontal]: 0, width: lado, height: lado, [`border${vertical === "top" ? "Top" : "Bottom"}`]: `${4 * u}px solid ${azul}`, [`border${horizontal === "left" ? "Left" : "Right"}`]: `${4 * u}px solid ${azul}` }} />
  );
  return (
    <div style={{ position: "absolute", left: area.x + (area.w - w) / 2, top: area.y + (area.h - h) / 2, width: w, height: h, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 34 * u, textAlign: "center" }}>
      {esquina("top", "left")}{esquina("top", "right")}{esquina("bottom", "left")}{esquina("bottom", "right")}
      <Entra en={0.1} style={{ display: "flex", gap: 18 * u }}>
        {[0, 1].map((i) => <span key={i} style={{ width: 24 * u, height: 84 * u, background: azul }} />)}
      </Entra>
      <div style={{ fontFamily: th.fonts.etiqueta, fontSize: th.ts(30), color: azul, textTransform: "uppercase" }}>[ {etiqueta} ]</div>
      <Entra en={0.25} style={{ width: w - 200 * u, fontFamily: th.fonts.titulos, fontWeight: th.pesoTitulos ?? 300, fontSize: size, lineHeight: 1.1, color: sc.ink }}>{titulo}</Entra>
      {pasos.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 * u, alignItems: "flex-start" }}>
          {pasos.map((paso, i) => (
            <Entra key={i} en={0.45 + i * 0.2} style={{ fontFamily: th.fonts.texto, fontSize: th.ts(34), color: sc.inkSec, textAlign: "left" }}>
              <span style={{ fontFamily: th.fonts.etiqueta, color: azul, marginRight: 18 * u }}>[{i + 1}]</span>{paso}
            </Entra>
          ))}
        </div>
      )}
    </div>
  );
};

type Nodo = z.infer<typeof DiagramaProps>["nodos"][number];

export const Diagrama: React.FC<z.infer<typeof DiagramaProps>> = ({ tipo, titulo, etiqueta, centro, nodos }) => {
  const { th, sc, u, area, azul } = useEstilo();
  const cabeza = (etiqueta ? 66 * u : 0) + (titulo ? 100 * u : 0);
  const W = area.w, H = area.h - cabeza - 24 * u;
  const horizontal = th.canvas.orient === "horizontal";
  const n = nodos.length;
  const caja = (nodo: Nodo, i: number, x: number, y: number, w: number, h: number) => (
    <Entra key={i} en={0.3 + i * 0.35} style={{ position: "absolute", left: x, top: y, width: w, height: h, boxSizing: "border-box", border: `${2 * u}px solid ${azul}`, background: sc.bg ?? "transparent", display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", gap: 10 * u, padding: 12 * u, textAlign: "center", overflow: "hidden" }}>
      <span style={{ fontFamily: th.fonts.etiqueta, fontSize: Math.min(30 * u, (w - 24 * u) / (nodo.nombre.length * 0.64)), color: bestInk(th.tema.colores.acento2, ["#111111", "#ffffff"]), background: th.tema.colores.acento2, padding: `${4 * u}px ${12 * u}px`, whiteSpace: "nowrap" }}>{nodo.nombre}</span>
      {nodo.detalle && <span style={{ fontFamily: th.fonts.texto, fontSize: Math.min(25 * u, fitText(nodo.detalle, w - 28 * u, h * 0.5, { max: 25 * u, min: 14 * u, lineHeight: 1.2 })), lineHeight: 1.2, color: sc.inkSec }}>{nodo.detalle}</span>}
    </Entra>
  );
  const flecha = (key: string, x1: number, y1: number, x2: number, y2: number, en: number, t: number) => {
    const p = prog(t, en, 0.35);
    const a = Math.atan2(y2 - y1, x2 - x1);
    const x = x1 + (x2 - x1) * p, y = y1 + (y2 - y1) * p;
    return (
      <g key={key} opacity={p > 0 ? 1 : 0} stroke={azul} strokeWidth={3 * u} fill="none">
        <path d={`M${x1} ${y1}L${x} ${y}`} />
        <path d={`M${x - 16 * u * Math.cos(a - 0.5)} ${y - 16 * u * Math.sin(a - 0.5)}L${x} ${y}L${x - 16 * u * Math.cos(a + 0.5)} ${y - 16 * u * Math.sin(a + 0.5)}`} />
      </g>
    );
  };
  const t = useT();
  let cuerpo: React.ReactNode;
  if (tipo === "flujo") {
    const hueco = 64 * u;
    const w = horizontal ? (W - hueco * (n - 1)) / n : Math.min(W, 720 * u);
    const h = horizontal ? Math.min(240 * u, H) : Math.min(180 * u, (H - hueco * (n - 1)) / n);
    const x = (i: number) => (horizontal ? i * (w + hueco) : (W - w) / 2);
    const y = (i: number) => (horizontal ? (H - h) / 2 : i * (h + hueco));
    cuerpo = (
      <>
        <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
          {nodos.slice(1).map((_, i) => (horizontal
            ? flecha(`f${i}`, x(i) + w, H / 2, x(i + 1) - 4 * u, H / 2, 0.55 + i * 0.35, t)
            : flecha(`f${i}`, W / 2, y(i) + h, W / 2, y(i + 1) - 4 * u, 0.55 + i * 0.35, t)))}
        </svg>
        {nodos.map((nodo, i) => caja(nodo, i, x(i), y(i), w, h))}
      </>
    );
  } else if (tipo === "bucle") {
    const w = Math.min(380 * u, W * (horizontal ? 0.26 : 0.34));
    const h = Math.min(150 * u, H * (n > 3 ? 0.23 : 0.3));
    const rx = Math.min((W - w) / 2, 560 * u), ry = (H - h) / 2;
    const ang = (i: number) => -Math.PI / 2 + (i / n) * Math.PI * 2;
    const punto = (a: number) => [W / 2 + rx * Math.cos(a), H / 2 + ry * Math.sin(a)] as const;
    cuerpo = (
      <>
        <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
          <ellipse cx={W / 2} cy={H / 2} rx={rx} ry={ry} fill="none" stroke={sc.line} strokeWidth={3 * u} strokeDasharray={`${8 * u} ${10 * u}`} strokeDashoffset={-t * 40} />
          {nodos.map((_, i) => {
            const a = ang(i + 0.5);
            const [x, y] = punto(a);
            const [x2, y2] = punto(a + 0.04);
            return flecha(`f${i}`, x - (x2 - x), y - (y2 - y), x2, y2, 0.5 + i * 0.35, t);
          })}
        </svg>
        {nodos.map((nodo, i) => { const [x, y] = punto(ang(i)); return caja(nodo, i, x - w / 2, y - h / 2, w, h); })}
        {centro && <div style={{ position: "absolute", left: W / 2 - 150 * u, width: 300 * u, top: H / 2 - 24 * u, textAlign: "center", fontFamily: th.fonts.etiqueta, fontSize: 34 * u, color: sc.ink }}>{centro}</div>}
      </>
    );
  } else {
    // Capas: anillos concéntricos (de dentro afuera) y leyenda al lado o debajo.
    const d = horizontal ? Math.min(H, W * 0.48) : Math.min(W, H * 0.52);
    const cx = horizontal ? d / 2 : W / 2;
    const nucleo = d * 0.12;
    const radio = (i: number) => nucleo + ((d / 2 - nucleo) / n) * (i + 1);
    cuerpo = (
      <>
        <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
          {nodos.map((_, i) => n - 1 - i).map((i) => (
            <g key={i} opacity={prog(t, 0.2 + i * 0.35, 0.4)}>
              <circle cx={cx} cy={d / 2} r={radio(i)} fill={mix(sc.bg ?? th.tema.colores.fondo, th.tema.colores.acento, 0.5 - (i / n) * 0.42)} stroke={azul} strokeWidth={2 * u} />
              <text x={cx} y={d / 2 - radio(i) + (d / 2 - nucleo) / n / 2 + 9 * u} textAnchor="middle" fontFamily={th.fonts.etiqueta} fontSize={26 * u} fill="#0d2233">[{i + 1}]</text>
            </g>
          ))}
          <circle cx={cx} cy={d / 2} r={nucleo} fill={th.tema.colores.acento2} />
          {centro && <text x={cx} y={d / 2 + 8 * u} textAnchor="middle" fontFamily={th.fonts.etiqueta} fontSize={Math.min(28 * u, (nucleo * 1.8) / (centro.length * 0.62))} fill="#111111">{centro}</text>}
        </svg>
        <div style={{ position: "absolute", left: horizontal ? d + 70 * u : 0, top: horizontal ? 0 : d + 30 * u, width: horizontal ? W - d - 70 * u : W, height: horizontal ? d : H - d - 30 * u, display: "flex", flexDirection: "column", justifyContent: "center", gap: 20 * u }}>
          {nodos.map((nodo, i) => (
            <Entra key={i} en={0.3 + i * 0.35}>
              <div style={{ fontFamily: th.fonts.etiqueta, fontSize: 32 * u, color: azul }}>[{i + 1}] {nodo.nombre}</div>
              {nodo.detalle && <div style={{ fontFamily: th.fonts.texto, fontSize: 28 * u, color: sc.inkSec }}>{nodo.detalle}</div>}
            </Entra>
          ))}
        </div>
      </>
    );
  }
  return (
    <div style={{ position: "absolute", left: area.x, top: area.y, width: area.w, height: area.h }}>
      <div style={{ height: cabeza }}>
        {etiqueta && <Etiqueta texto={etiqueta} />}
        {titulo && <div style={{ marginTop: 14 * u, fontFamily: th.fonts.titulos, fontWeight: th.pesoTitulos ?? 300, fontSize: ajustar(titulo, th.fonts.titulos, W, Math.min(th.ts(60), W / (titulo.length * 0.5)), { peso: th.pesoTitulos ?? 300 }), lineHeight: 1.1, whiteSpace: "nowrap", color: sc.ink }}>{titulo}</div>}
      </div>
      <div style={{ position: "relative", marginTop: 24 * u, width: W, height: H }}>{cuerpo}</div>
    </div>
  );
};
