import React from "react";
import { useEncaje } from "../kit/encaje";
import type { PropsDe } from "../spec";
import { fitText } from "../kit/fit";
import { AnimText, useAnim } from "../kit/text";
import { useScene, useTheme } from "../kit/theme";
import { Area, Box, Chip, Reveal } from "../kit/ui";
import { ASPECT, BrowserFrame, DeviceFrame, MedioView, fitBox } from "../kit/frames";

export const ImagenPantallaCompleta: React.FC<PropsDe["imagen_pantalla_completa"]> = (p) => {
  const th = useTheme();
  const sc = useScene();
  const { canvas: c } = th;
  const medio = sc.medios[p.medio];
  const anim = useAnim(0);
  const size = p.titulo ? fitText(p.titulo, c.area.w * (c.orient === "horizontal" ? 0.75 : 1), c.area.h * 0.28, { max: th.ts(c.orient === "horizontal" ? 120 : 130), min: 34, lineHeight: 0.98 }) : 0;
  const just = p.posicionTexto === "abajo" ? "flex-end" : p.posicionTexto === "arriba" ? "flex-start" : "center";
  const grad = p.posicionTexto === "abajo" ? "to top" : p.posicionTexto === "arriba" ? "to bottom" : "to top";
  return (
    <>
      <div style={{ position: "absolute", inset: 0 }}>
        <MedioView medio={medio} w={c.w} h={c.h} />
        {p.oscurecer > 0 && (
          <div style={{ position: "absolute", inset: 0, background: p.posicionTexto === "centro" ? `rgba(0,0,0,${p.oscurecer})` : `linear-gradient(${grad}, rgba(0,0,0,${Math.min(0.92, p.oscurecer + 0.35)}) 0%, rgba(0,0,0,${p.oscurecer * 0.4}) 55%, rgba(0,0,0,${p.oscurecer * 0.25}) 100%)` }} />
        )}
      </div>
      {(p.titulo || p.subtitulo) && (
        <Area style={{ justifyContent: just, gap: size * 0.25 }}>
          {p.titulo && <AnimText text={p.titulo} start={0.3} size={size} weight={300} color="#ffffff" anim={anim} lineHeight={0.97} style={{ textShadow: "0 2px 24px rgba(0,0,0,0.35)" }} />}
          {p.subtitulo && (
            <Reveal start={0.9} dy={16}>
              <div style={{ fontFamily: th.fonts.subtitulos, fontWeight: 400, fontSize: th.ts(46), lineHeight: 1.12, letterSpacing: "-0.02em", color: "rgba(255,255,255,0.9)", maxWidth: c.area.w * 0.85 }}>{p.subtitulo}</div>
            </Reveal>
          )}
        </Area>
      )}
    </>
  );
};

const Texto: React.FC<{ etiqueta?: string; titulo?: string; texto?: string; puntos?: string[]; w: number; h: number }> = ({ etiqueta, titulo, texto, puntos = [], w, h }) => {
  const th = useTheme();
  const sc = useScene();
  const anim = useAnim(0);
  const extras = (texto ? 1 : 0) + puntos.length;
  const size = titulo ? fitText(titulo, w, h * (extras ? 0.36 : 0.62) - (etiqueta ? th.ts(50) : 0), { max: th.ts(96), min: 28, lineHeight: 0.98 }) : 0;
  const body = Math.max(th.ts(30), Math.min(th.ts(40), h / (4 + extras * 1.6), size * 0.55 || 40));
  const ref = useEncaje<HTMLDivElement>();
  return (
    <div ref={ref} style={{ width: w, height: h, display: "flex", flexDirection: "column", justifyContent: "center", gap: Math.max(14, size * 0.25) }}>
      {etiqueta && <Reveal start={0.2} dy={14} style={{ alignSelf: "flex-start" }}><Chip size={th.ts(30)}>{etiqueta}</Chip></Reveal>}
      {titulo && <AnimText text={titulo} start={0.3} size={size} anim={anim} lineHeight={0.98} />}
      {texto && <AnimText text={texto} start={0.9} size={body} role="texto" weight={400} color={sc.inkSec} lineHeight={1.15} tracking="-0.01em" anim={anim === "sin_animacion" ? anim : "reveal"} efectos={false} />}
      {puntos.map((pt, i) => (
        <Reveal key={i} start={1.2 + i * 0.4} dy={12} style={{ display: "flex", gap: body * 0.5, alignItems: "baseline", fontFamily: th.fonts.texto, fontSize: body, color: sc.ink, lineHeight: 1.15 }}>
          <span style={{ fontFamily: th.fonts.etiqueta, color: sc.accent }}>{`[${String(i + 1).padStart(2, "0")}]`}</span>
          <span>{pt}</span>
        </Reveal>
      ))}
    </div>
  );
};

/** Reparto texto + dispositivo según ratio: vertical/cuadrado en columna, horizontal en fila. */
const useSplit = (aspect: number, wide: boolean) => {
  const { canvas: c } = useTheme();
  const a = c.area;
  const gap = 40 * c.u;
  if (c.orient === "horizontal" || (c.orient === "cuadrado" && !wide)) {
    const dev = fitBox(aspect, a.w * (wide ? 0.62 : 0.4), a.h);
    return { dev: { x: a.x, y: a.y + (a.h - dev.h) / 2, ...dev }, text: { x: a.x + dev.w + gap * 1.5, y: a.y, w: a.w - dev.w - gap * 1.5, h: a.h } };
  }
  const textH = a.h * (c.orient === "vertical" ? 0.36 : 0.34);
  const dev = fitBox(aspect, a.w, a.h - textH - gap);
  return { dev: { x: a.x + (a.w - dev.w) / 2, y: a.y + textH + gap, ...dev }, text: { x: a.x, y: a.y, w: a.w, h: textH } };
};

export const CapturaMovil: React.FC<PropsDe["captura_movil"]> = (p) => {
  const th = useTheme();
  const sc = useScene();
  const marco = th.tema.formas.marcoDispositivo;
  // «Marco de dispositivo = navegador» convierte la captura en una ventana de navegador (si la escena no fija su propio dispositivo)
  const navegador = marco === "navegador" && !p.dispositivo;
  const kind = p.dispositivo ?? (marco === "tablet" ? "tablet" : "movil");
  const sp = useSplit(navegador ? ASPECT.navegador : ASPECT[kind], navegador);
  return (
    <>
      <Box {...sp.text}><Texto etiqueta={p.etiqueta} titulo={p.titulo} texto={p.texto} puntos={p.puntos} w={sp.text.w} h={sp.text.h} /></Box>
      <Box x={sp.dev.x} y={sp.dev.y} w={sp.dev.w} h={sp.dev.h}>
        {marco === "ninguno" ? (
          <div style={{ position: "relative", width: sp.dev.w, height: sp.dev.h, borderRadius: th.radius, overflow: "hidden", boxShadow: th.shadow }}>
            <MedioView medio={sc.medios[0]} w={sp.dev.w} h={sp.dev.h} objectPosition="50% 0%" />
          </div>
        ) : navegador ? (
          <BrowserFrame w={sp.dev.w} h={sp.dev.h} medios={sc.medios} cambiosS={p.cambiosS} />
        ) : (
          <DeviceFrame kind={kind} w={sp.dev.w} h={sp.dev.h} medios={sc.medios} cambiosS={p.cambiosS} />
        )}
      </Box>
    </>
  );
};

export const CapturaNavegador: React.FC<PropsDe["captura_navegador"]> = (p) => {
  const th = useTheme();
  const sc = useScene();
  const sp = useSplit(ASPECT.navegador, true);
  return (
    <>
      <Box {...sp.text}><Texto etiqueta={p.etiqueta} titulo={p.titulo} texto={p.texto} w={sp.text.w} h={sp.text.h} /></Box>
      <Box x={sp.dev.x} y={sp.dev.y} w={sp.dev.w} h={sp.dev.h}>
        {th.tema.formas.marcoDispositivo === "ninguno" ? (
          <div style={{ position: "relative", width: sp.dev.w, height: sp.dev.h, borderRadius: th.radius, overflow: "hidden", boxShadow: th.shadow }}>
            <MedioView medio={sc.medios[0]} w={sp.dev.w} h={sp.dev.h} objectPosition="50% 0%" />
          </div>
        ) : (
          <BrowserFrame w={sp.dev.w} h={sp.dev.h} medios={sc.medios} cambiosS={p.cambiosS} url={p.url} />
        )}
      </Box>
    </>
  );
};
