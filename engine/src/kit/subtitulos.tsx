import React, { useMemo } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { agruparPalabras, bandaSubtitulos, maxCaracteresBloque, bloqueEn, normalizarNumeros, oscuridadEn, palabraActiva, progresoPalabra, type VideoSpec } from "../spec";
import { bouncy, prog } from "./anim";
import { bestInk, mix, withAlpha } from "./color";
import { fitText } from "./fit";
import { useTheme } from "./theme";

/**
 * Subtítulos quemados desde `audio.voz.palabras`. 6 estilos; sin palabras (sin voz) no se pinta nada.
 * El color de la tinta se decide por contraste con el fondo de la escena actual (con fundido en los cambios).
 */
export const Subtitulos: React.FC<{ spec: VideoSpec }> = ({ spec }) => {
  const st = spec.subtitulos;
  const voz = spec.audio.voz?.palabras ?? [];
  // texto a mostrar: dictado de números (normal = letra, cifras = «20»); la voz y sus tiempos no cambian
  const palabras = useMemo(() => normalizarNumeros(voz, st.dictadoNumeros, st.idioma), [voz, st.dictadoNumeros, st.idioma]);
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const th = useTheme();
  const totalS = voz.length ? voz[voz.length - 1].fin : 0;
  const bloques = useMemo(
    () => agruparPalabras(palabras, { palabrasPorBloque: st.estilo === "palabra_grande" ? 1 : st.palabrasPorBloque, maxCaracteres: maxCaracteresBloque(st.estilo, st.palabrasPorBloque), totalS }),
    [palabras, st.estilo, st.palabrasPorBloque, totalS],
  );
  if (!st.activos || palabras.length === 0) return null; // sinVoz: nada que subtitular

  const t = frame / fps;
  const b = bloqueEn(bloques, t);
  const { canvas: c, tema } = th;
  const dark = oscuridadEn(spec, t);
  const inkAuto = mix(tema.colores.texto, "#ffffff", dark);
  const ink = st.colores.texto ?? inkAuto;
  const darkBg = dark >= 0.5;
  const resalte = st.colores.resalte ?? (darkBg ? tema.colores.acento2 : th.accentDeep);
  // caja de la palabra activa: color propio > color de botón del kit > resalte > acento2
  const caja = st.colores.caja ?? tema.colores.boton ?? st.colores.resalte ?? tema.colores.acento2;
  const cajaInk = bestInk(caja, [tema.colores.texto, "#111111", "#ffffff"]);
  const { base, x, top, ancho, H } = bandaSubtitulos(st, c, tema.escalaTexto);

  const justify: React.CSSProperties["justifyContent"] = st.posicion === "centro" ? "center" : st.posicion === "superior" ? "flex-start" : "flex-end";

  // Línea fina de progreso: visible durante TODA la voz (no solo mientras hay un bloque), se rellena de 0 a 100 %
  // y se desvanece en los últimos 0,3 s.
  const barraSale = 1 - prog(t, totalS - 0.3, 0.3);
  const barra = st.barraProgreso && (
    <div data-barra-progreso="" style={{ width: "100%", height: Math.max(2, 3 * c.u), background: withAlpha(ink, 0.28), opacity: barraSale, marginBottom: st.posicion === "superior" ? 0 : base * 0.35, marginTop: st.posicion === "superior" ? base * 0.35 : 0, order: st.posicion === "superior" ? 2 : 0 }}>
      <div style={{ height: "100%", width: `${Math.min(1, t / Math.max(0.1, totalS)) * 100}%`, background: darkBg ? "#ffffff" : tema.colores.acento }} />
    </div>
  );

  const textoBloque = b ? (st.mayusculas ? b.texto.toUpperCase() : b.texto) : "";
  const gancho = b && b === bloques[0] ? st.escalaGancho : 1;
  const size = b ? gancho * Math.min(base, fitText(textoBloque, ancho * (st.estilo === "palabra_grande" ? 1 : 0.96), base * 2.6 * 0.92, { max: base, min: base * 0.55, lineHeight: 1.0, charW: st.estilo === "palabra_grande" ? 0.58 : 0.52 })) : base;

  const entra = b ? prog(t, b.inicio - 0.03, 0.3) : 0;
  const sale = b ? 1 - prog(t, b.fin - 0.12, 0.12) : 0;
  const contorno: React.CSSProperties = st.contorno ? { WebkitTextStroke: `${(size * 0.07).toFixed(1)}px ${bestInk(ink, ["#000000", "#ffffff"], 7)}`, paintOrder: "stroke fill" } : {};
  const fam = th.fonts.subtitulos;
  const palabraBase: React.CSSProperties = { display: "inline-block", marginRight: size * 0.22, fontFamily: fam, fontWeight: 500, fontSize: size, lineHeight: 0.95, letterSpacing: "-0.04em", ...contorno };
  const norma = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const claves = new Set(st.claves.map(norma));
  const pesoDe = (w: string) => (st.pesoClave && claves.has(norma(w)) ? { fontWeight: st.pesoClave } : {});
  const tx = (w: string) => (st.mayusculas ? w.toUpperCase() : w);

  let cuerpo: React.ReactNode = null;
  if (b) {
    const act = palabraActiva(b, t);
    if (st.estilo === "palabra_activa_caja" || st.estilo === "palabra_activa_color") {
      cuerpo = b.palabras.map((w, i) => {
        const activa = i === act;
        const dicha = i < act;
        const esCaja = st.estilo === "palabra_activa_caja";
        return (
          <span key={i} style={{ ...palabraBase, ...pesoDe(w.palabra), padding: "0.08em 0.18em 0.16em", background: esCaja && activa ? caja : "transparent", color: activa ? (esCaja ? cajaInk : resalte) : ink, opacity: activa || dicha ? 1 : 0.42 }}>
            {tx(w.palabra)}
          </span>
        );
      });
    } else if (st.estilo === "karaoke") {
      cuerpo = b.palabras.map((w, i) => {
        const p = i < act ? 1 : i === act ? progresoPalabra(b, i, t) : 0;
        const pct = (p * 100).toFixed(1);
        return (
          <span key={i} style={{ ...palabraBase, backgroundImage: `linear-gradient(90deg, ${resalte} ${pct}%, ${withAlpha(ink, 0.5)} ${pct}%)`, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>
            {tx(w.palabra)}
          </span>
        );
      });
    } else if (st.estilo === "palabra_grande") {
      const s = bouncy(frame, fps, b.inicio, true);
      cuerpo = <span style={{ ...palabraBase, marginRight: 0, color: ink, transform: `scale(${0.78 + 0.22 * Math.min(1, s)})`, fontWeight: 600, letterSpacing: "-0.05em" }}>{tx(b.palabras[0].palabra)}</span>;
    } else if (st.estilo === "frase") {
      cuerpo = <span style={{ ...palabraBase, marginRight: 0, color: ink, fontWeight: 500, display: "inline", lineHeight: 1.08 }}>{textoBloque}</span>;
    } else {
      // linea_clasica: barra con fondo
      const fondo = st.colores.fondo ?? "rgba(0,0,0,0.74)";
      const tinta = st.colores.texto ?? "#ffffff";
      cuerpo = (
        <span style={{ ...palabraBase, marginRight: 0, display: "inline", color: tinta, background: fondo, padding: `${size * 0.12}px ${size * 0.4}px`, borderRadius: Math.min(th.radius, size * 0.3), WebkitBoxDecorationBreak: "clone", boxDecorationBreak: "clone", lineHeight: 1.5, fontWeight: 400, letterSpacing: "-0.02em" }}>
          {textoBloque}
        </span>
      );
    }
  }

  return (
    <div data-subtitulos={st.estilo} style={{ position: "absolute", left: x, top, width: ancho, height: H, display: "flex", flexDirection: "column", justifyContent: justify, alignItems: "stretch", filter: st.sombra ? "drop-shadow(0 2px 10px rgba(0,0,0,0.6))" : undefined, pointerEvents: "none" }}>
      {barra}
      {b && (
        <div style={{ opacity: Math.min(entra, sale), textAlign: st.estilo === "palabra_grande" || st.estilo === "frase" || st.estilo === "linea_clasica" ? "center" : "left", transform: `translateY(${(1 - entra) * 22}px)` }}>{cuerpo}</div>
      )}
    </div>
  );
};
