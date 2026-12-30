// Maquetas de interfaz animadas. Todo sale de las props y del tema; sin marcas ni textos propios.
import React from "react";
import type { z } from "zod";
import {
  eventosDe,
  type AntesDespuesProps,
  type BuscadorProps,
  type CalendarioProps,
  type ChatProps,
  type ChecklistProps,
  type FacturaProps,
  type HojaCalculoProps,
  type LlamadaProps,
  type MensajesProps,
  type RelojArenaProps,
  type WebProps,
} from "../spec";
import { Cursor } from "../kit/adornos";
import { prog, useT } from "../kit/anim";
import { useCiclo, useSalida } from "../kit/ciclo";
import { bestInk, contrast, mix, withAlpha } from "../kit/color";
import { degradadoCss, esSuave, usaOla } from "../kit/estilo";
import { fitText } from "../kit/fit";
import { AnimText, useAnim } from "../kit/text";
import { useScene, useTheme } from "../kit/theme";
import { Eyebrow } from "../kit/ui";

// ------------------------------------------------------------------ piezas comunes
/** La tinta (blanca u oscura) que mejor se lee sobre el peor de esos fondos. */
const tintaSobre = (...fondos: string[]) => {
  const peor = (tinta: string) => Math.min(...fondos.map((f) => contrast(tinta, f)));
  return peor("#ffffff") >= 3 || peor("#ffffff") >= peor("#111111") ? "#ffffff" : "#111111";
};
/** Colores y formas de las tarjetas según el tema. */
const useUI = () => {
  const th = useTheme();
  const sc = useScene();
  const { tema, canvas } = th;
  const u = canvas.u;
  const suave = esSuave(tema);
  const bloque = tema.formas.sombra === "bloque";
  const oscuro = bestInk(sc.bg ?? tema.colores.fondo, ["#ffffff", "#111111"]) === "#ffffff";
  const papel = oscuro ? mix(sc.bg ?? "#0b0d10", "#ffffff", 0.08) : "#ffffff";
  const tinta = oscuro ? "#ffffff" : tema.colores.texto;
  const radio = suave ? 28 * u : Math.min(th.radius, 28 * u);
  const marco = bloque || !suave ? Math.max(2, tema.formas.bordePx) * u : 0;
  return {
    u,
    suave,
    tinta,
    tenue: withAlpha(tinta, 0.6),
    linea: oscuro ? withAlpha("#ffffff", 0.18) : withAlpha(tema.colores.linea, 0.8),
    suaveFondo: oscuro ? withAlpha("#ffffff", 0.1) : mix(tema.colores.secundario, "#ffffff", 0.35),
    papel,
    radio,
    chico: suave ? 18 * u : Math.min(th.radius, 12 * u),
    // Con colores de marca claros, el blanco sobre el relleno no se leería.
    tintaLleno: tintaSobre(...(suave ? (tema.degradado?.paradas.map((p) => p.color) ?? [tema.colores.acento]) : [th.accentDeep])),
    lleno: suave ? degradadoCss(tema, mix(tema.colores.acento, "#000000", 0.45), tema.colores.acento) : th.accentDeep,
    tarjeta: {
      background: papel,
      color: tinta,
      borderRadius: radio,
      border: marco ? `${marco}px solid ${oscuro ? withAlpha("#ffffff", 0.25) : tema.colores.texto}` : undefined,
      boxShadow: bloque ? `${12 * u}px ${12 * u}px 0 ${tema.formas.sombraColor ?? tema.colores.acento2}` : th.shadow,
      boxSizing: "border-box",
    } as React.CSSProperties,
    texto: { fontFamily: th.fonts.texto, lineHeight: 1.2 } as React.CSSProperties,
    fuerte: { fontFamily: th.fonts.subtitulos, fontWeight: suave ? 700 : bloque ? 600 : 500, lineHeight: 1.1 } as React.CSSProperties,
    mono: { fontFamily: th.fonts.etiqueta, lineHeight: 1 } as React.CSSProperties,
  };
};

type Cab = { titulo?: string; destacadas: string[]; etiqueta?: string; numero?: string; subtitulo?: string };

/** Cabecera + cuerpo. El cuerpo se escala para caber siempre en el hueco que queda. */
const Lienzo: React.FC<{ cab: Cab; alto: number; children: (w: number) => React.ReactNode }> = ({ cab, alto, children }) => {
  const th = useTheme();
  const sc = useScene();
  const ciclo = useCiclo();
  const salida = useSalida();
  const anim = useAnim(0);
  const { canvas: c, tema } = th;
  const u = c.u;
  const a = c.area;
  const centro = esSuave(tema);
  const size = cab.titulo ? fitText(cab.titulo, a.w * 0.96, a.h * 0.16, { max: th.titulo(104), min: 44, lineHeight: 1 }) : 0;
  const lineas = cab.titulo ? Math.max(1, Math.ceil((cab.titulo.length * size * ((th.pesoTitulos ?? 300) >= 700 ? 0.64 : 0.54)) / a.w)) : 0;
  const fija = lineas * size * 1.12 + (cab.titulo ? 40 * u : 0);
  const extras = (cab.etiqueta || cab.numero ? 76 * u : 0) + (cab.subtitulo ? 76 * u : 0);
  const cabeza = fija + extras;
  const ancho = Math.min(a.w, 960 * u);
  const libre = Math.max(80, a.h - cabeza);
  // En lienzos apaisados sobra ancho: la maqueta crece en vez de quedarse pequeña en el centro.
  const k = Math.min(1.45, libre / (alto * u), a.w / ancho);
  // Con ola el titular permanece de un bucle al siguiente; en los demás bucles se va con el contenido.
  const fijo = ciclo && usaOla(tema);
  return (
    <div style={{ position: "absolute", left: a.x, top: a.y, width: a.w, height: a.h, display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 22 * u, alignItems: centro ? "center" : "stretch", textAlign: centro ? "center" : "left", opacity: fijo ? 1 : salida, marginBottom: cab.titulo ? 40 * u : 0 }}>
        {(cab.etiqueta || cab.numero) && !centro && <Eyebrow n={cab.numero} label={cab.etiqueta} start={0.05} />}
        {cab.titulo && <AnimText text={cab.titulo} start={0.1} size={size} weight={300} destacadas={cab.destacadas} anim={anim} align={centro ? "center" : "left"} lineHeight={1} />}
        {cab.subtitulo && <div style={{ fontFamily: th.fonts.subtitulos, fontSize: 40 * u, color: sc.inkSec, lineHeight: 1.2 }}>{cab.subtitulo}</div>}
      </div>
      <div style={{ position: "relative", flex: 1 }}>
        <div style={{ position: "absolute", left: (a.w - ancho) / 2, top: Math.max(0, (libre - alto * u * k) / 2), width: ancho, height: alto * u, transform: `scale(${k})`, transformOrigin: "top center" }}>{children(ancho)}</div>
      </div>
    </div>
  );
};

/** Aparición de un evento: sube con un pop y, en bucle, se va antes de repetir. */
const Entra: React.FC<{ at: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ at, children, style }) => {
  const t = useT();
  const salida = useSalida();
  const th = useTheme();
  const p = prog(t, at, 0.45 * th.motion.dur);
  return <div style={{ ...style, opacity: (t < at ? 0 : Math.min(1, p * 2)) * salida, transform: `translateY(${(1 - p) * 26}px) scale(${0.94 + 0.06 * p})` }}>{children}</div>;
};

/** Momentos (s) de la maqueta, los mismos que usan los efectos de sonido. */
const useMomentos = (componente: string, props: object) => {
  const sc = useScene();
  return eventosDe(componente, props as Record<string, unknown>, sc.duracionS).map((e) => e.enS);
};

const Visto: React.FC<{ size: number; color: string }> = ({ size, color }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={3.2}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
);
const una: React.CSSProperties = { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };

// ------------------------------------------------------------------ maquetas
export const Mensajes: React.FC<z.infer<typeof MensajesProps>> = (p) => {
  const ui = useUI();
  const th = useTheme();
  const at = useMomentos("mensajes", p);
  const t = useT();
  const u = ui.u;
  const llegados = at.filter((x) => t >= x).length;
  return (
    <Lienzo cab={p} alto={170 + p.items.length * 118}>
      {() => (
        <div style={{ ...ui.tarjeta, margin: `0 ${80 * u}px`, height: "100%", padding: 30 * u, borderRadius: th.tema.formas.marcoDispositivo === "movil" ? 48 * u : ui.radio, position: "relative" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", paddingBottom: 20 * u, borderBottom: `${2 * u}px solid ${ui.linea}` }}>
            <span style={{ ...ui.fuerte, fontSize: 50 * u }}>{p.nombre}</span>
            {p.hora && <span style={{ ...ui.mono, fontSize: 26 * u, color: ui.tenue }}>{p.hora}</span>}
          </div>
          {p.items.map((m, i) => (
            <Entra key={i} at={at[i]!} style={{ display: "flex", alignItems: "center", gap: 20 * u, height: 104 * u, marginTop: 14 * u, padding: `0 ${22 * u}px`, background: ui.suaveFondo, borderRadius: ui.chico, borderLeft: ui.suave ? undefined : `${5 * u}px solid ${th.tema.colores.acento2}` }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ ...ui.fuerte, fontSize: 30 * u }}>{m.autor}</div>
                <div style={{ ...ui.texto, ...una, fontSize: 28 * u, color: ui.tenue }}>{m.texto}</div>
              </div>
              {p.estado ? (
                <span style={{ ...ui.mono, fontSize: 21 * u, padding: `${8 * u}px ${12 * u}px`, background: th.tema.colores.acento2, color: bestInk(th.tema.colores.acento2, ["#111111", "#ffffff"]), borderRadius: ui.chico, textTransform: "uppercase" }}>{p.estado}</span>
              ) : (
                <span style={{ width: 18 * u, height: 18 * u, borderRadius: 99, background: th.tema.colores.malo }} />
              )}
            </Entra>
          ))}
          {p.contador !== undefined && (
            <span style={{ ...ui.fuerte, position: "absolute", right: -26 * u, top: -26 * u, minWidth: 80 * u, height: 80 * u, borderRadius: 99, background: th.tema.colores.malo, color: tintaSobre(th.tema.colores.malo), display: "flex", alignItems: "center", justifyContent: "center", fontSize: 34 * u }}>
              {Math.round((p.contador * llegados) / p.items.length)}
            </span>
          )}
        </div>
      )}
    </Lienzo>
  );
};

export const Chat: React.FC<z.infer<typeof ChatProps>> = (p) => {
  const ui = useUI();
  const th = useTheme();
  const at = useMomentos("chat", p);
  const u = ui.u;
  return (
    <Lienzo cab={p} alto={130 + p.mensajes.length * 128 + (p.confirmacion ? 120 : 0)}>
      {() => (
        <div style={{ ...ui.tarjeta, margin: `0 ${60 * u}px`, height: "100%", overflow: "hidden" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 20 * u, height: 106 * u, padding: `0 ${28 * u}px`, borderBottom: `${2 * u}px solid ${ui.linea}` }}>
            <span style={{ ...ui.fuerte, width: 62 * u, height: 62 * u, borderRadius: ui.suave ? 99 : 0, background: ui.lleno, color: ui.tintaLleno, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 30 * u }}>{p.nombre.slice(0, 1).toUpperCase()}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ ...ui.fuerte, ...una, fontSize: 32 * u }}>{p.nombre}</div>
              {p.estado && <div style={{ ...ui.texto, fontSize: 23 * u, color: th.tema.colores.bueno }}>{p.estado}</div>}
            </div>
            {p.hora && <span style={{ ...ui.fuerte, fontSize: 30 * u }}>{p.hora}</span>}
          </div>
          <div style={{ padding: `${10 * u}px ${24 * u}px` }}>
            {p.mensajes.map((m, i) => {
              const mio = m.de === "negocio";
              return (
                <Entra key={i} at={at[i]!} style={{ height: 128 * u, display: "flex", alignItems: "center", justifyContent: mio ? "flex-end" : "flex-start" }}>
                  <span style={{ ...ui.texto, maxWidth: "78%", fontSize: 28 * u, padding: `${16 * u}px ${24 * u}px`, borderRadius: ui.chico, background: mio ? ui.lleno : ui.suaveFondo, color: mio ? "#ffffff" : ui.tinta, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{m.texto}</span>
                </Entra>
              );
            })}
            {p.confirmacion && (
              <Entra at={at.at(-1)!} style={{ display: "flex", justifyContent: "center", height: 110 * u, alignItems: "center" }}>
                <span style={{ ...ui.fuerte, display: "inline-flex", alignItems: "center", gap: 14 * u, fontSize: 30 * u, padding: `${18 * u}px ${30 * u}px`, borderRadius: ui.chico, background: "#ffffff", color: "#111111", border: `${2 * u}px solid ${th.tema.colores.bueno}` }}>
                  <Visto size={32 * u} color={th.tema.colores.bueno} />
                  {p.confirmacion}
                </span>
              </Entra>
            )}
          </div>
        </div>
      )}
    </Lienzo>
  );
};

export const Calendario: React.FC<z.infer<typeof CalendarioProps>> = (p) => {
  const ui = useUI();
  const th = useTheme();
  const at = useMomentos("calendario", p);
  const u = ui.u;
  const { acento, acento2, texto } = th.tema.colores;
  const tonos = [th.accentDeep, acento, mix(acento, "#000000", 0.45), ui.suave ? mix(acento, acento2, 0.5) : texto];
  const fila = 108;
  const cabeza = (p.aviso ? 90 : 0) + 80;
  return (
    <Lienzo cab={p} alto={cabeza + p.horas.length * fila + 24}>
      {(w) => {
        const izq = 110 * u;
        const col = (w - izq - 24 * u) / p.dias.length;
        return (
          <div style={{ ...ui.tarjeta, position: "relative", width: "100%", height: "100%" }}>
            {p.aviso && (
              <Entra at={at.at(-1)!} style={{ ...ui.fuerte, ...una, position: "absolute", left: 24 * u, top: 22 * u, right: 24 * u, fontSize: 32 * u }}>
                <span style={{ ...ui.mono, display: "inline-block", background: ui.lleno, color: ui.tintaLleno, padding: `${10 * u}px ${14 * u}px`, marginRight: 18 * u, fontSize: 22 * u, borderRadius: ui.chico }}>NUEVA</span>
                {p.aviso}
              </Entra>
            )}
            {p.dias.map((d, i) => (
              <span key={i} style={{ ...ui.mono, position: "absolute", left: izq + i * col, width: col, top: (cabeza - 52) * u, textAlign: "center", fontSize: 26 * u, color: ui.tenue }}>{d}</span>
            ))}
            {p.horas.map((h, i) => (
              <div key={i} style={{ position: "absolute", left: 20 * u, right: 20 * u, top: (cabeza + i * fila) * u, height: fila * u, borderTop: `${2 * u}px solid ${ui.linea}` }}>
                <span style={{ ...ui.mono, position: "absolute", left: 0, top: 40 * u, fontSize: 22 * u, color: ui.tenue }}>{h}</span>
              </div>
            ))}
            {p.citas.map((c, i) =>
              c.dia < p.dias.length && c.hora < p.horas.length ? (
                <Entra key={i} at={at[i]!} style={{ position: "absolute", left: izq + c.dia * col + 4 * u, top: (cabeza + c.hora * fila + 8) * u, width: col - 8 * u, height: (fila - 16) * u, background: tonos[i % tonos.length], color: tintaSobre(tonos[i % tonos.length]), borderRadius: ui.chico, padding: `${14 * u}px ${12 * u}px`, boxSizing: "border-box" }}>
                  <div style={{ ...ui.fuerte, ...una, fontSize: 27 * u }}>{c.nombre}</div>
                  {c.detalle && <div style={{ ...ui.texto, ...una, fontSize: 21 * u, opacity: 0.85 }}>{c.detalle}</div>}
                </Entra>
              ) : null,
            )}
          </div>
        );
      }}
    </Lienzo>
  );
};

export const Buscador: React.FC<z.infer<typeof BuscadorProps>> = (p) => {
  const ui = useUI();
  const th = useTheme();
  const sc = useScene();
  const t = useT();
  const salida = useSalida();
  const at = useMomentos("buscador", p);
  const u = ui.u;
  const fin = Math.max(0.5, (at[0] ?? 1.8) - 0.3);
  const escrito = p.consulta.slice(0, Math.ceil(p.consulta.length * Math.max(0, Math.min(1, (t - 0.3) / (fin - 0.3 || 1)))));
  const elegido = Math.min(p.destacado, p.resultados.length - 1);
  const clic = Math.min(sc.duracionS * 0.8, (at.at(-1) ?? 2) + 0.9);
  const llega = prog(t, clic - 0.8, 0.8);
  return (
    <Lienzo cab={p} alto={190 + p.resultados.length * 118}>
      {(w) => (
        <div style={{ ...ui.tarjeta, position: "relative", width: "100%", height: "100%", padding: 34 * u }}>
          <div style={{ ...ui.fuerte, fontSize: 36 * u, color: th.tema.colores.acento }}>{p.nombre}</div>
          <div style={{ ...ui.texto, display: "flex", gap: 14 * u, height: 70 * u, alignItems: "center", marginTop: 16 * u, padding: `0 ${22 * u}px`, border: `${2 * u}px solid ${ui.linea}`, borderRadius: ui.suave ? 99 : ui.chico, fontSize: 30 * u }}>
            <span>⌕</span>
            <span style={{ opacity: salida, ...una }}>{escrito}{t < fin && "|"}</span>
          </div>
          {p.resultados.map((r, i) => {
            const marcado = i === elegido && t >= clic;
            return (
              <Entra key={i} at={at[i]!} style={{ height: 104 * u, marginTop: 14 * u, padding: `${18 * u}px ${22 * u}px`, boxSizing: "border-box", borderRadius: ui.chico, background: marcado ? th.tema.colores.acento2 : ui.suaveFondo, color: marcado ? bestInk(th.tema.colores.acento2, [th.tema.colores.texto, "#111111", "#ffffff"]) : ui.tinta }}>
                <div style={{ ...ui.fuerte, ...una, fontSize: 31 * u }}>{i + 1}. {r.titulo}</div>
                {r.detalle && <div style={{ ...ui.texto, ...una, fontSize: 24 * u, opacity: 0.7 }}>{r.detalle}</div>}
              </Entra>
            );
          })}
          <div style={{ opacity: llega * salida }}>
            <Cursor x={w * 0.55 + (1 - llega) * w * 0.3} y={(230 + elegido * 118) * u + (1 - llega) * 200 * u} clics={[clic]} size={52 * u} />
          </div>
        </div>
      )}
    </Lienzo>
  );
};

export const Llamada: React.FC<z.infer<typeof LlamadaProps>> = (p) => {
  const ui = useUI();
  const t = useT();
  const at = useMomentos("llamada", p);
  const sc = useScene();
  const u = ui.u;
  const periodo = sc.duracionS;
  // Fase periódica: la onda empalma al repetir.
  const fase = (t / periodo) * Math.PI * 2 * Math.round(periodo * 1.6);
  return (
    <Lienzo cab={p} alto={420 + p.frases.length * 100}>
      {() => (
        <div style={{ ...ui.tarjeta, margin: `0 ${100 * u}px`, height: "100%", display: "flex", flexDirection: "column", alignItems: "center", padding: 36 * u }}>
          <span style={{ ...ui.fuerte, width: 120 * u, height: 120 * u, borderRadius: 99, background: ui.lleno, color: ui.tintaLleno, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 54 * u }}>{p.nombre.slice(0, 1).toUpperCase()}</span>
          <div style={{ ...ui.fuerte, fontSize: 40 * u, marginTop: 18 * u }}>{p.nombre}</div>
          <div style={{ ...ui.mono, fontSize: 24 * u, color: ui.tenue, marginTop: 10 * u }}>{p.estado}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 9 * u, height: 120 * u }}>
            {Array.from({ length: 28 }, (_, i) => (
              <span key={i} style={{ width: 9 * u, height: (14 + 76 * Math.abs(Math.sin(fase + i * 0.7) * Math.sin(i * 0.31 + 0.5))) * u, borderRadius: ui.suave ? 9 : 0, background: ui.lleno }} />
            ))}
          </div>
          {p.frases.map((f, i) => (
            <Entra key={i} at={at[i]!} style={{ ...ui.texto, ...una, width: "100%", boxSizing: "border-box", height: 82 * u, lineHeight: `${82 * u}px`, marginTop: 16 * u, textAlign: "center", fontSize: 28 * u, background: ui.suaveFondo, borderRadius: ui.chico }}>{f}</Entra>
          ))}
        </div>
      )}
    </Lienzo>
  );
};

export const Checklist: React.FC<z.infer<typeof ChecklistProps>> = (p) => {
  const ui = useUI();
  const th = useTheme();
  const t = useT();
  const salida = useSalida();
  const at = useMomentos("checklist", p);
  const u = ui.u;
  const hechas = p.items.reduce((n, _, i) => n + prog(t, at[i]!, 0.4), 0);
  return (
    <Lienzo cab={p} alto={p.items.length * 124 + (p.progreso ? 110 : 0)}>
      {() => (
        <div style={{ padding: `0 ${14 * u}px 0 0` }}>
          {p.items.map((item, i) => {
            const hecha = t >= at[i]! && salida > 0.5;
            const raya = p.tachar ? prog(t, at[i]! + 0.1, 0.4) * salida : 0;
            return (
              <Entra key={i} at={0.15 + i * 0.1} style={{ marginBottom: 20 * u }}>
                <div style={{ ...ui.tarjeta, height: 104 * u, display: "flex", alignItems: "center", gap: 24 * u, padding: `0 ${26 * u}px`, background: hecha && !ui.suave && !p.tachar ? th.tema.colores.acento2 : ui.papel, color: hecha && !ui.suave && !p.tachar ? bestInk(th.tema.colores.acento2, [th.tema.colores.texto, "#111111", "#ffffff"]) : ui.tinta }}>
                  <span style={{ ...ui.fuerte, width: 56 * u, height: 56 * u, flex: "none", borderRadius: ui.suave ? 99 : 0, background: hecha ? ui.lleno : "transparent", border: hecha ? "none" : `${3 * u}px solid ${ui.linea}`, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 28 * u }}>
                    {hecha ? <Visto size={36 * u} color={ui.tintaLleno} /> : i + 1}
                  </span>
                  <span style={{ ...ui.fuerte, ...una, position: "relative", fontSize: 40 * u }}>
                    {item}
                    {raya > 0 && <span style={{ position: "absolute", left: 0, top: "52%", height: 5 * u, width: `${raya * 100}%`, background: th.tema.colores.malo }} />}
                  </span>
                </div>
              </Entra>
            );
          })}
          {p.progreso && (
            <div style={{ ...ui.mono, fontSize: 26 * u, color: ui.tenue, marginTop: 16 * u }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}><span>{p.progreso}</span><span>{Math.round((hechas / p.items.length) * 100 * salida)}%</span></div>
              <div style={{ height: 28 * u, marginTop: 14 * u, border: `${2 * u}px solid ${ui.tinta}`, borderRadius: ui.suave ? 99 : 0, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${(hechas / p.items.length) * 100 * salida}%`, background: ui.lleno }} />
              </div>
            </div>
          )}
        </div>
      )}
    </Lienzo>
  );
};

export const HojaCalculo: React.FC<z.infer<typeof HojaCalculoProps>> = (p) => {
  const ui = useUI();
  const th = useTheme();
  const t = useT();
  const salida = useSalida();
  const at = useMomentos("hoja_calculo", p);
  const u = ui.u;
  const celda: React.CSSProperties = { flex: 1, minWidth: 0, padding: `0 ${14 * u}px`, boxSizing: "border-box", height: "100%", display: "flex", alignItems: "center", borderRight: `${2 * u}px solid ${ui.linea}` };
  return (
    <Lienzo cab={p} alto={(p.filas.length + 1) * 82 + (p.aviso ? 110 : 20)}>
      {() => (
        <>
          <div style={{ ...ui.tarjeta, overflow: "hidden" }}>
            <div style={{ display: "flex", height: 82 * u, background: ui.suaveFondo }}>
              {p.columnas.map((c, i) => <span key={i} style={{ ...celda, ...ui.mono, fontSize: 25 * u }}>{c}</span>)}
            </div>
            {p.filas.map((fila, f) => (
              <Entra key={f} at={0.2 + f * 0.12} style={{ display: "flex", height: 82 * u, borderTop: `${2 * u}px solid ${ui.linea}` }}>
                {p.columnas.map((_, c) => {
                  const n = p.errores.findIndex((e) => e.fila === f && e.columna === c);
                  const mal = n >= 0 && t >= at[n]!;
                  return (
                    <span key={c} style={{ ...celda, ...ui.texto, fontSize: 28 * u, background: mal ? withAlpha(th.tema.colores.malo, 0.16 * salida) : undefined, color: mal && salida > 0.5 ? th.tema.colores.malo : ui.tinta, boxShadow: mal ? `inset 0 0 0 ${3 * u}px ${withAlpha(th.tema.colores.malo, salida)}` : undefined }}>
                      <span style={una}>{fila[c] ?? ""}</span>
                    </span>
                  );
                })}
              </Entra>
            ))}
          </div>
          {p.aviso && (
            <Entra at={at.at(-1) ?? 1.6} style={{ display: "flex", justifyContent: "center", marginTop: 28 * u }}>
              <span style={{ ...ui.fuerte, fontSize: 34 * u, padding: `${18 * u}px ${30 * u}px`, background: th.tema.colores.malo, color: tintaSobre(th.tema.colores.malo), borderRadius: ui.chico }}>{p.aviso}</span>
            </Entra>
          )}
        </>
      )}
    </Lienzo>
  );
};

export const FacturaContabilidad: React.FC<z.infer<typeof FacturaProps>> = (p) => {
  const ui = useUI();
  const th = useTheme();
  const t = useT();
  const at = useMomentos("factura_contabilidad", p);
  const u = ui.u;
  const alto = 100 + p.campos.length * 76;
  const bloque = (titulo: string, destino: boolean) => (
    <div style={{ ...ui.tarjeta, height: alto * u, padding: `${24 * u}px ${30 * u}px` }}>
      <div style={{ ...ui.fuerte, fontSize: 36 * u, height: 62 * u }}>{titulo}</div>
      {p.campos.map((c, i) => (
        <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", height: 76 * u, borderTop: `${2 * u}px solid ${ui.linea}` }}>
          <span style={{ ...ui.mono, fontSize: 25 * u, color: ui.tenue }}>{c.nombre}</span>
          {destino ? (
            <Entra at={at[i]!}><span style={{ ...ui.fuerte, fontSize: 30 * u, padding: `${6 * u}px ${14 * u}px`, background: th.tema.colores.acento2, color: bestInk(th.tema.colores.acento2, [th.tema.colores.texto, "#111111", "#ffffff"]), borderRadius: ui.chico }}>{c.valor}</span></Entra>
          ) : (
            <span style={{ ...ui.fuerte, fontSize: 30 * u }}>{c.valor}</span>
          )}
        </div>
      ))}
    </div>
  );
  const hecho = at.at(-1)!;
  return (
    <Lienzo cab={p} alto={alto * 2 + 200}>
      {() => (
        <div style={{ padding: `0 ${60 * u}px` }}>
          {bloque(p.documento, false)}
          <div style={{ ...ui.fuerte, height: 90 * u, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 56 * u, color: th.tema.colores.acento, transform: `translateY(${Math.sin(t * Math.PI * 2) * 7 * u}px)` }}>↓</div>
          {bloque(p.destino, true)}
          <Entra at={hecho} style={{ display: "flex", justifyContent: "center", marginTop: 24 * u }}>
            <span style={{ ...ui.fuerte, display: "inline-flex", gap: 14 * u, alignItems: "center", fontSize: 32 * u, padding: `${14 * u}px ${28 * u}px`, background: th.tema.colores.bueno, color: tintaSobre(th.tema.colores.bueno), borderRadius: ui.suave ? 99 : 0 }}>
              <Visto size={32 * u} color={tintaSobre(th.tema.colores.bueno)} />
              {p.estado}
            </span>
          </Entra>
        </div>
      )}
    </Lienzo>
  );
};

export const WebMontandose: React.FC<z.infer<typeof WebProps>> = (p) => {
  const ui = useUI();
  const th = useTheme();
  const t = useT();
  const salida = useSalida();
  const at = useMomentos("web_montandose", p);
  const u = ui.u;
  const paso = (i: number) => at[Math.min(i, p.pasos.length - 1)]!;
  const online = at.at(-1)!;
  const hueco: React.CSSProperties = { border: `${2 * u}px dashed ${ui.linea}`, borderRadius: ui.chico, position: "relative", boxSizing: "border-box" };
  return (
    <Lienzo cab={p} alto={720}>
      {(w) => (
        <div style={{ position: "relative" }}>
          <div style={{ ...ui.tarjeta, height: 590 * u, overflow: "hidden" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 * u, height: 70 * u, padding: `0 ${20 * u}px`, borderBottom: `${2 * u}px solid ${ui.linea}` }}>
              {[0, 1, 2].map((i) => <span key={i} style={{ width: 18 * u, height: 18 * u, borderRadius: ui.suave ? 99 : 0, background: ui.suave ? [th.tema.colores.malo, th.tema.colores.aviso, th.tema.colores.bueno][i] : "transparent", border: ui.suave ? undefined : `${2 * u}px solid ${ui.tinta}` }} />)}
              <span style={{ ...ui.mono, ...una, flex: 1, marginLeft: 14 * u, fontSize: 23 * u, padding: `${10 * u}px ${18 * u}px`, background: ui.suaveFondo, borderRadius: ui.suave ? 99 : 0 }}>{p.url}</span>
            </div>
            <div style={{ padding: 28 * u }}>
              <div style={{ ...hueco, height: 260 * u }}>
                <Entra at={paso(0)} style={{ position: "absolute", inset: -2 * u, background: ui.lleno, borderRadius: ui.chico, padding: 34 * u, color: ui.tintaLleno, boxSizing: "border-box" }}>
                  <div style={{ ...ui.fuerte, ...una, fontSize: 50 * u }}>{p.titular}</div>
                  <div style={{ height: 16 * u, width: "55%", background: "rgba(255,255,255,0.5)", marginTop: 22 * u }} />
                  <span style={{ ...ui.fuerte, display: "inline-block", marginTop: 34 * u, fontSize: 26 * u, padding: `${12 * u}px ${28 * u}px`, background: "#ffffff", color: "#111111", borderRadius: ui.suave ? 99 : 0 }}>{p.boton}</span>
                </Entra>
              </div>
              <div style={{ display: "flex", gap: 20 * u, marginTop: 24 * u }}>
                {[0, 1, 2].map((i) => (
                  <div key={i} style={{ ...hueco, flex: 1, height: 180 * u }}>
                    <Entra at={paso(1) + i * 0.15} style={{ position: "absolute", inset: -2 * u, background: ui.suaveFondo, borderRadius: ui.chico, padding: 22 * u }}>
                      <div style={{ width: 52 * u, height: 52 * u, background: ui.lleno, borderRadius: ui.chico }} />
                      <div style={{ height: 14 * u, width: "80%", background: ui.tenue, marginTop: 24 * u }} />
                      <div style={{ height: 12 * u, width: "55%", background: ui.linea, marginTop: 16 * u }} />
                    </Entra>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <Entra at={online} style={{ position: "absolute", right: 18 * u, top: 90 * u }}>
            <span style={{ ...ui.fuerte, display: "inline-block", fontSize: 28 * u, padding: `${12 * u}px ${22 * u}px`, background: th.tema.colores.bueno, color: tintaSobre(th.tema.colores.bueno), borderRadius: ui.suave ? 99 : 0, textTransform: "uppercase" }}>✓ {p.estado}</span>
          </Entra>
          <div style={{ display: "flex", gap: 18 * u, marginTop: 40 * u }}>
            {p.pasos.map((s, i) => {
              const hecho = t >= at[i]! && salida > 0.5;
              return (
                <span key={i} style={{ ...ui.fuerte, flex: 1, minWidth: 0, display: "flex", gap: 12 * u, justifyContent: "center", alignItems: "center", height: 82 * u, fontSize: 30 * u, background: hecho ? ui.lleno : ui.papel, color: hecho ? "#ffffff" : ui.tinta, border: `${2 * u}px solid ${ui.linea}`, borderRadius: ui.suave ? 99 : 0 }}>
                  {hecho && <Visto size={28 * u} color={ui.tintaLleno} />}
                  <span style={una}>{s}</span>
                </span>
              );
            })}
          </div>
          <div style={{ opacity: prog(t, 0.3, 0.5) * salida }}>
            <Cursor x={w * ((Math.max(1, at.slice(0, p.pasos.length).filter((x) => t >= x).length) - 0.4) / p.pasos.length)} y={670 * u} clics={at.slice(0, p.pasos.length)} size={52 * u} />
          </div>
        </div>
      )}
    </Lienzo>
  );
};

export const RelojArena: React.FC<z.infer<typeof RelojArenaProps>> = (p) => {
  const ui = useUI();
  const th = useTheme();
  const t = useT();
  const sc = useScene();
  const salida = useSalida();
  const u = ui.u;
  const periodo = sc.duracionS;
  const k = prog(t, 0.3, Math.max(0.5, periodo * 0.7)) * salida;
  const valor = Math.round(p.desde + (p.hasta - p.desde) * k);
  const { acento } = th.tema.colores;
  return (
    <Lienzo cab={p} alto={640}>
      {() => (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <svg width={340 * u} height={500 * u} viewBox="0 0 200 294">
            <clipPath id="reloj-arriba"><path d="M34 24C34 92 94 118 96 147H104C106 118 166 92 166 24Z" /></clipPath>
            <clipPath id="reloj-abajo"><path d="M34 270C34 202 94 176 96 147H104C106 176 166 202 166 270Z" /></clipPath>
            <rect x="0" y={44 + 100 * k} width="200" height={Math.max(0, 103 - 100 * k)} fill={acento} clipPath="url(#reloj-arriba)" />
            <rect x="0" y={270 - 100 * k} width="200" height={100 * k} fill={acento} clipPath="url(#reloj-abajo)" />
            {k > 0.02 && k < 0.99 && <rect x="98.5" y="147" width="3" height={123 - 100 * k} fill={acento} />}
            <path d="M34 24C34 92 94 118 96 147C94 176 34 202 34 270M166 24C166 92 106 118 104 147C106 176 166 202 166 270" fill="none" stroke={withAlpha(sc.ink, 0.35)} strokeWidth="5" />
            <rect x="14" y="8" width="172" height="18" rx={ui.suave ? 9 : 0} fill={sc.ink} />
            <rect x="14" y="268" width="172" height="18" rx={ui.suave ? 9 : 0} fill={sc.ink} />
          </svg>
          <div style={{ ...ui.fuerte, marginTop: 30 * u, fontSize: 96 * u, color: sc.accent, fontVariantNumeric: "tabular-nums" }}>
            {valor}
            {p.unidad && <span style={{ fontSize: 48 * u, color: sc.inkSec }}> {p.unidad}</span>}
          </div>
        </div>
      )}
    </Lienzo>
  );
};

export const AntesDespues: React.FC<z.infer<typeof AntesDespuesProps>> = (p) => {
  const ui = useUI();
  const th = useTheme();
  const at = useMomentos("antes_despues", p);
  const u = ui.u;
  const filas = Math.max(p.antes.length, p.despues.length);
  const alto = 130 + filas * 130;
  const columna = (rotulo: string, items: string[], bueno: boolean) => (
    <div style={{ ...ui.tarjeta, flex: 1, minWidth: 0, height: alto * u, padding: 20 * u, background: bueno ? ui.papel : mix(th.tema.colores.malo, ui.papel, 0.9), textAlign: "center" }}>
      <span style={{ ...ui.fuerte, display: "inline-block", fontSize: 26 * u, textTransform: "uppercase", padding: `${10 * u}px ${22 * u}px`, borderRadius: ui.suave ? 99 : 0, background: bueno ? ui.lleno : th.tema.colores.malo, color: ui.tintaLleno }}>{rotulo}</span>
      {items.map((x, i) => (
        <Entra key={i} at={bueno ? at[i]! : 0.25 + i * 0.12} style={{ marginTop: 18 * u }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 * u, height: 112 * u, padding: `0 ${16 * u}px`, boxSizing: "border-box", textAlign: "left", background: bueno ? ui.suaveFondo : ui.papel, borderRadius: ui.chico, transform: bueno ? undefined : `rotate(${(i % 2 ? 1 : -1) * 2.5}deg)` }}>
            <span style={{ width: 44 * u, height: 44 * u, flex: "none", borderRadius: ui.suave ? 99 : 0, background: bueno ? ui.lleno : th.tema.colores.malo, color: ui.tintaLleno, display: "flex", alignItems: "center", justifyContent: "center", ...ui.fuerte, fontSize: 28 * u }}>{bueno ? <Visto size={28 * u} color={ui.tintaLleno} /> : "×"}</span>
            <span style={{ ...ui.fuerte, fontSize: 27 * u, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{x}</span>
          </div>
        </Entra>
      ))}
    </div>
  );
  return (
    <Lienzo cab={p} alto={alto + 120}>
      {() => (
        <>
          <div style={{ position: "relative", display: "flex", gap: 28 * u }}>
            {columna(p.rotuloAntes, p.antes, false)}
            {columna(p.rotuloDespues, p.despues, true)}
            <span style={{ ...ui.fuerte, position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)", width: 78 * u, height: 78 * u, borderRadius: ui.suave ? 99 : 0, background: th.tema.colores.texto, color: th.tema.colores.fondo, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 30 * u }}>VS</span>
          </div>
          {p.resultado && (
            <Entra at={at.at(-1)!} style={{ display: "flex", justifyContent: "center", marginTop: 34 * u }}>
              <span style={{ ...ui.fuerte, fontSize: 36 * u, padding: `${18 * u}px ${34 * u}px`, background: th.tema.colores.bueno, color: tintaSobre(th.tema.colores.bueno), borderRadius: ui.suave ? 99 : 0 }}>✓ {p.resultado}</span>
            </Entra>
          )}
        </>
      )}
    </Lienzo>
  );
};
