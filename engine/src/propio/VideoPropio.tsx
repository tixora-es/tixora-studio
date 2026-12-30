// Vídeo del usuario a cámara con gráficos sincronizados: el vídeo es la base y cada momento dibuja encima.
import React, { useMemo } from "react";
import { AbsoluteFill, OffthreadVideo } from "remotion";
import {
  LIENZO,
  ZONA_PERSONA,
  bloquesPropio,
  cajaCara,
  encuadre,
  momentoEn,
  ySubtitulo,
  type MomentoPropio,
  type Propio,
  type VideoSpec,
  type ZonaPropia,
} from "../spec";
import { prog } from "../kit/anim";
import { bestInk, withAlpha } from "../kit/color";
import { MarcaLogo } from "../kit/logo";
import { useTheme } from "../kit/theme";
import { aparicion, caja, useSeg } from "./base";
import { Cierre, Dividida, Etiquetas, FondoPanel, Pantalla, Tarjeta, Titular } from "./capas";

const mezcla = (a: number, b: number, k: number) => a + (b - a) * k;

/** 0 = vídeo a pantalla completa · 1 = persona en tarjeta. */
function partida(momentos: MomentoPropio[], t: number): number {
  return momentos.reduce((k, m) => (m.tipo === "dividida" ? Math.max(k, Math.min(prog(t, m.desdeS, 0.35), 1 - prog(t, m.hastaS - 0.3, 0.3))) : k), 0);
}

/** Acercamientos alternos, con un paso suave al empezar cada momento. */
function zoomEn(propio: Propio, t: number): number {
  if (!propio.estilo.zoom) return 1;
  const i = propio.momentos.filter((m) => m.desdeS <= t).length - 1;
  if (i < 0) return 1;
  const nivel = (n: number) => (n >= 0 && n % 2 === 1 ? 1.08 : 1);
  return mezcla(nivel(i - 1), nivel(i), prog(t, propio.momentos[i]!.desdeS, 0.45));
}

const Persona: React.FC<{ propio: Propio }> = ({ propio }) => {
  const t = useSeg();
  const k = partida(propio.momentos, t);
  const lleno: ZonaPropia = { x: 0, y: 0, w: LIENZO.w, h: LIENZO.h };
  const marco: ZonaPropia = { x: mezcla(0, ZONA_PERSONA.x, k), y: mezcla(0, ZONA_PERSONA.y, k), w: mezcla(lleno.w, ZONA_PERSONA.w, k), h: mezcla(lleno.h, ZONA_PERSONA.h, k) };
  const cy = (propio.cara.arriba + propio.cara.abajo) / 2;
  const e = encuadre(marco, propio.cara, zoomEn(propio, t), mezcla(cy, 0.42, k));
  return (
    <div style={{ ...caja(marco), overflow: "hidden", borderRadius: 56 * k, boxShadow: k > 0 ? "0 24px 60px rgba(0,0,0,0.35)" : undefined }}>
      <OffthreadVideo src={propio.video.src} muted style={{ position: "absolute", left: e.x, top: e.y, width: e.w, height: e.h, maxWidth: "none" }} />
    </div>
  );
};

const norma = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

const Subtitulo: React.FC<{ spec: VideoSpec; propio: Propio }> = ({ spec, propio }) => {
  const t = useSeg();
  const th = useTheme();
  const { estilo } = propio;
  const palabras = spec.audio.voz?.palabras;
  const bloques = useMemo(() => bloquesPropio(palabras ?? [], estilo.subtitulos), [palabras, estilo.subtitulos]);
  const claves = useMemo(() => new Set(propio.claves.map(norma)), [propio.claves]);
  if (!propio.subtitulos) return null;
  if (propio.cierre && t >= propio.cierre.desdeS) return null;
  const b = bloques.find((x) => t >= x.inicio - 0.03 && t < x.fin);
  if (!b) return null;
  const momento = momentoEn(propio.momentos, t);
  // El titular ya es texto grande en pantalla: dos textos a la vez se pisan y no se leen.
  if (momento?.tipo === "titular") return null;
  const y = ySubtitulo(propio.cara, momento?.tipo ?? null);
  // En el fundido de entrada o salida el fondo aún es el vídeo: ahí la tinta oscura no se lee.
  const enPanel = momento?.tipo === "pantalla" && t > momento.desdeS + 0.25 && t < momento.hastaS - 0.3;
  const act = b.palabras.filter((w) => t >= w.inicio - 0.03).length - 1;
  const entra = prog(t, b.inicio - 0.03, 0.14);
  const fam = th.fonts.subtitulos;
  const limpia = (w: string) => w.replace(/[.,;:]+$/, "");
  const sombra = `0 4px 18px ${withAlpha("#000000", 0.65)}, 0 2px 3px ${withAlpha("#000000", 0.8)}`;

  let cuerpo: React.ReactNode;
  if (estilo.subtitulos === "lineas") {
    const fondo = th.tema.colores.fondo;
    const tinta = enPanel ? th.tema.colores.texto : "#ffffff";
    const resalte = enPanel ? bestInk(fondo, [th.tema.colores.acento, th.tema.colores.texto], 3) : estilo.resalte;
    cuerpo = (
      <div style={{ maxWidth: 900, margin: "0 auto", textWrap: "balance" }}>
        {b.palabras.map((w, i) => {
          const marcada = i === act || claves.has(norma(w.palabra));
          return (
            <span key={i} style={{ fontFamily: fam, fontWeight: 800, fontSize: 58, lineHeight: 1.22, color: marcada ? resalte : tinta, ...(enPanel ? {} : { WebkitTextStroke: "9px rgba(10,10,12,0.85)", paintOrder: "stroke fill", textShadow: sombra }) }}>
              {w.palabra}{" "}
            </span>
          );
        })}
      </div>
    );
  } else {
    const clave = b.palabras.some((w) => claves.has(norma(w.palabra)));
    const pildora = estilo.subtitulos === "pildora";
    const texto = b.palabras.map((w) => limpia(w.palabra)).join(" ");
    cuerpo = (
      <span
        style={{
          display: "inline-block",
          fontFamily: fam,
          fontWeight: 700,
          fontSize: texto.length > 12 ? 58 : 76,
          lineHeight: 1.1,
          textTransform: pildora ? "uppercase" : undefined,
          transform: `scale(${0.86 + 0.14 * entra})`,
          ...(pildora
            ? { padding: "10px 34px 14px", borderRadius: 24, background: clave ? estilo.resalte : "rgba(14,14,16,0.86)", color: clave ? bestInk(estilo.resalte, ["#111111", "#ffffff"]) : "#ffffff" }
            : { color: clave ? estilo.resalte : "#ffffff", textShadow: sombra }),
        }}
      >
        {texto}
      </span>
    );
  }
  // Con etiquetas a los lados, el subtítulo se estrecha para pasar entre las dos columnas.
  const estrecho = momento?.tipo === "etiquetas";
  return <div style={{ position: "absolute", left: estrecho ? 280 : 40, width: estrecho ? 520 : 1000, top: y, transform: "translateY(-50%)", textAlign: "center", pointerEvents: "none" }}>{cuerpo}</div>;
};

const Cabecera: React.FC<{ propio: Propio; enPanel: number }> = ({ propio, enPanel }) => {
  const th = useTheme();
  const t = useSeg();
  const { cabecera, estilo } = propio;
  if (!cabecera) return null;
  const c = th.tema.colores;
  const panel = enPanel > 0.5;
  return (
    <div style={{ position: "absolute", left: 60, top: 100, maxWidth: LIENZO.w - 250, overflow: "hidden", display: "flex", alignItems: "center", gap: 18, opacity: prog(t, 0.1, 0.3), fontFamily: th.fonts.etiqueta, fontSize: 30, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase" }}>
      {cabecera.chip && (
        <span style={{ background: estilo.resalte, color: bestInk(estilo.resalte, ["#111111", "#ffffff"]), padding: "8px 16px", borderRadius: 10 }}>{cabecera.chip}</span>
      )}
      <span style={{ color: panel ? c.texto : "#ffffff", textShadow: panel ? undefined : "0 2px 10px rgba(0,0,0,0.75)", whiteSpace: "nowrap", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{cabecera.nombre}</span>
    </div>
  );
};

/** «01 / 05» con el nombre del apartado, bajo la cabecera (fuera de los botones de las redes). */
const Contador: React.FC<{ propio: Propio; enPanel: number }> = ({ propio, enPanel }) => {
  const th = useTheme();
  const t = useSeg();
  const actual = propio.momentos.filter((m) => m.apartado && m.desdeS <= t).at(-1);
  // El titular ocupa esa franja.
  if (!actual?.apartado || momentoEn(propio.momentos, t)?.tipo === "titular" || (propio.cierre && t >= propio.cierre.desdeS)) return null;
  const { n, total, nombre } = actual.apartado;
  const panel = enPanel > 0.5;
  const dos = (v: number) => String(v).padStart(2, "0");
  return (
    <div style={{ position: "absolute", left: 60, top: 166, maxWidth: LIENZO.w - 120, display: "flex", alignItems: "center", gap: 18, whiteSpace: "nowrap", color: panel ? th.tema.colores.texto : "#ffffff", background: panel ? "transparent" : "rgba(12,12,14,0.72)", padding: "6px 18px", borderRadius: 14, fontFamily: th.fonts.texto, fontSize: 32, fontWeight: 700, opacity: prog(t, actual.desdeS, 0.3) }}>
      <span style={{ fontFamily: th.fonts.etiqueta }}>{dos(n)} / {dos(total)}</span>
      {!/^\d+\.?$/.test(nombre.trim()) && <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{nombre}</span>}
    </div>
  );
};

export const VideoPropio: React.FC<{ spec: VideoSpec; propio: Propio }> = ({ spec, propio }) => {
  const t = useSeg();
  const th = useTheme();
  const { momentos, cara, estilo } = propio;
  const visibles = momentos.filter((m) => t >= m.desdeS && t < m.hastaS);
  const completa = momentos.reduce((k, m) => (m.tipo === "pantalla" ? Math.max(k, aparicion(t, m.desdeS, m.hastaS, 0.25)) : k), 0);
  const k = partida(momentos, t);
  const comun = { cara, estilo, adjuntos: propio.adjuntos, conCabecera: Boolean(propio.cabecera) };
  const cerrando = propio.cierre !== undefined && t >= propio.cierre.desdeS;
  // Sin fuentes cargadas no se puede medir el texto; el render espera a que lo estén.
  if (!th.fuentesListas) return null;

  return (
    <AbsoluteFill style={{ background: "#000000" }} data-cara={JSON.stringify(cajaCara(cara))}>
      {k > 0 && <FondoPanel estilo={estilo} />}
      <Persona propio={propio} />
      {!cerrando &&
        visibles.map((m, i) => {
          const clave = `${m.tipo}-${m.desdeS}-${i}`;
          switch (m.tipo) {
            case "titular":
              return <Titular key={clave} m={m} {...comun} />;
            case "tarjeta":
              return <Tarjeta key={clave} m={m} {...comun} />;
            case "etiquetas":
              return <Etiquetas key={clave} m={m} {...comun} />;
            case "dividida":
              return (
                <div key={clave} style={{ position: "absolute", inset: 0, opacity: k }}>
                  <Dividida m={m} {...comun} />
                </div>
              );
            case "pantalla":
              return (
                <div key={clave} style={{ position: "absolute", inset: 0, opacity: completa, transform: `translateY(${(1 - prog(t, m.desdeS, 0.3)) * 160}px)` }}>
                  <FondoPanel estilo={estilo} />
                  <Pantalla m={m} {...comun} />
                </div>
              );
          }
        })}
      {cerrando && <Cierre {...propio.cierre!} cara={cara} estilo={estilo} />}
      <Subtitulo spec={spec} propio={propio} />
      <Cabecera propio={propio} enPanel={Math.max(completa, k)} />
      <Contador propio={propio} enPanel={completa} />
      {spec.logo.modo !== "nunca" && (
        <div style={{ position: "absolute", top: 100, right: 56, opacity: spec.logo.opacidad }}>
          <MarcaLogo logo={spec.logo} h={{ S: 46, M: 62, L: 90 }[spec.logo.tamano]} dark={completa > 0.5 ? 0 : 1} />
        </div>
      )}
    </AbsoluteFill>
  );
};
