// Los gráficos de cada tipo de momento. Todo se dibuja en el lienzo 1080×1920.
import React from "react";
import { Img } from "remotion";
import { FONDO_UTIL, LIENZO, zonaTarjeta, zonaTitular, zonasEtiquetas, ZONA_PERSONA, type CajaCara, type EstiloPropio, type ItemPropio, type MomentoPropio } from "../spec";
import { prog } from "../kit/anim";
import { bestInk, withAlpha } from "../kit/color";
import { useTheme } from "../kit/theme";
import { Icon, ajustar, sinPartir, aparicion, caja, useSeg, useTitulos } from "./base";

type De<T extends MomentoPropio["tipo"]> = Extract<MomentoPropio, { tipo: T }>;
interface CapaProps<T extends MomentoPropio["tipo"]> {
  m: De<T>;
  cara: CajaCara;
  estilo: EstiloPropio;
  adjuntos: string[];
  conCabecera: boolean;
}

/** Sombra que separa el texto del vídeo, sea cual sea el fondo. */
const sombraTexto = (velo: string) => `0 4px 22px ${withAlpha(velo, 0.6)}, 0 2px 4px ${withAlpha(velo, 0.55)}`;

// ---------------------------------------------------------------- titular
export const Titular: React.FC<CapaProps<"titular">> = ({ m, cara, estilo, conCabecera }) => {
  const t = useSeg();
  const th = useTheme();
  const f = useTitulos(estilo);
  const z = zonaTitular(cara, conCabecera);
  const k = aparicion(t, m.desdeS, m.hastaS);
  const entra = (i: number) => {
    const p = prog(t, m.desdeS + i * 0.14, 0.4);
    return { opacity: p, transform: `translateY(${(1 - p) * 50}px)` };
  };
  const impacto = estilo.titular === "impacto";
  const mayus = (s: string) => (impacto ? s.toUpperCase() : s);
  const clave = mayus(m.clave);
  const antes = mayus(m.antes);
  const despues = mayus(m.despues);

  // Alto disponible repartido entre las líneas que haya.
  const extra = (antes ? 0.42 : 0) + (despues ? 0.45 : 0);
  const maxClave = Math.min(impacto ? 320 : estilo.titular === "editorial" ? 280 : 210, z.h / (1.04 + extra));
  const sClave = ajustar(clave, f.familia, z.w, maxClave, { peso: f.peso, tracking: f.tracking });
  const cursivaAntes = estilo.titular === "editorial";
  const cursivaDespues = estilo.titular === "editorial" || estilo.titular === "revista";
  const linea = (texto: string, cursiva: boolean, color: string) => {
    const size = ajustar(texto, f.familia, z.w * 0.9, Math.max(56, Math.min(cursiva ? 120 : 84, sClave * (cursiva ? 0.55 : 0.4))), {
      peso: cursiva ? f.pesoCursiva : f.peso,
      estilo: cursiva ? "italic" : "normal",
    });
    return (
      <div style={{ fontFamily: f.familia, fontSize: size, fontStyle: cursiva ? "italic" : "normal", fontWeight: cursiva ? f.pesoCursiva : f.peso, color, lineHeight: 1.05, whiteSpace: "nowrap" }}>{texto}</div>
    );
  };
  const colorClave = estilo.titular === "revista" || impacto ? estilo.resalte : estilo.tinta;

  return (
    <div style={{ position: "absolute", inset: 0, opacity: k }}>
      <div style={{ position: "absolute", left: 0, top: z.debajo ? z.y - 140 : 0, width: LIENZO.w, height: z.debajo ? z.h + 280 : z.y + z.h + 130, background: `linear-gradient(${z.debajo ? "180deg" : "0deg"}, ${withAlpha(estilo.velo, 0)} 0%, ${withAlpha(estilo.velo, 0.42)} 55%, ${withAlpha(estilo.velo, z.debajo ? 0 : 0.5)} 100%)` }} />
      <div style={{ ...caja(z), display: "flex", flexDirection: "column", alignItems: "center", justifyContent: z.debajo ? "center" : "flex-start", textAlign: "center", textShadow: sombraTexto(estilo.velo) }}>
        {antes && <div style={entra(0)}>{linea(antes, cursivaAntes, estilo.tinta)}</div>}
        <div style={{ ...entra(1), position: "relative", fontFamily: f.familia, fontWeight: f.peso, fontSize: sClave, lineHeight: 1.02, letterSpacing: `${f.tracking}em`, color: colorClave, whiteSpace: "nowrap", fontStyle: estilo.titular === "revista" ? "italic" : "normal" }}>
          {clave}
          {estilo.titular === "limpio" && (
            <div style={{ position: "absolute", left: -12, right: -12, bottom: sClave * 0.04, height: sClave * 0.2, background: estilo.resalte, zIndex: -1, borderRadius: 6, transformOrigin: "left", transform: `scaleX(${prog(t, m.desdeS + 0.35, 0.4)})` }} />
          )}
          {impacto &&
            [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => (
              <span key={`${x}${y}`} style={{ position: "absolute", width: 20, height: 20, background: estilo.tinta, border: `4px solid ${estilo.resalte}`, left: x ? undefined : -20, right: x ? -20 : undefined, top: y ? undefined : 0, bottom: y ? 0 : undefined, opacity: prog(t, m.desdeS + 0.45, 0.2) }} />
            ))}
        </div>
        {despues && (
          <div style={{ ...entra(2), marginTop: estilo.titular === "editorial" ? -sClave * 0.12 : 0 }}>{linea(despues, cursivaDespues, estilo.titular === "editorial" ? estilo.resalte : estilo.tinta)}</div>
        )}
      </div>
      {th.tema.formas.simbolos && <div style={{ position: "absolute", right: 70, top: z.y - 10, opacity: prog(t, m.desdeS + 0.5, 0.3) }}><Icon id="chispa" size={72} color={estilo.resalte} /></div>}
    </div>
  );
};

// ---------------------------------------------------------------- tarjeta
function usePanel(estilo: EstiloPropio) {
  const th = useTheme();
  const c = th.tema.colores;
  const bg = c.secundario;
  const ink = bestInk(bg, [c.texto, c.fondo, "#ffffff", "#111111"]);
  const acento = bestInk(bg, [c.acento, c.acento2, ink], 2.6);
  const base: React.CSSProperties =
    estilo.tarjeta === "borde"
      ? { background: bg, border: `5px solid ${ink}`, borderRadius: 28, boxShadow: `14px 14px 0 ${estilo.resalte}` }
      : estilo.tarjeta === "suave"
        ? { background: withAlpha(bg, 0.96), border: `2px solid ${withAlpha(ink, 0.12)}`, borderRadius: 44, boxShadow: "0 30px 70px rgba(0,0,0,0.35)" }
        : { background: bg, borderRadius: 22, boxShadow: "0 30px 70px rgba(0,0,0,0.4)" };
  return { bg, ink, acento, base, soft: withAlpha(ink, 0.14) };
}

const Cursor: React.FC<{ x: number; y: number }> = ({ x, y }) => (
  <svg width="54" height="54" viewBox="0 0 24 24" style={{ position: "absolute", left: x, top: y, filter: "drop-shadow(0 4px 6px rgba(0,0,0,0.4))" }}>
    <path d="M5 2l14 11h-6.5l3.6 7-3 1.5-3.6-7.2L5 19z" fill="#ffffff" stroke="#111111" strokeWidth="1.4" />
  </svg>
);

export const Tarjeta: React.FC<CapaProps<"tarjeta">> = ({ m, cara, estilo, adjuntos }) => {
  const t = useSeg();
  const th = useTheme();
  const f = useTitulos(estilo);
  const p = usePanel(estilo);
  const z = zonaTarjeta(cara);
  const k = aparicion(t, m.desdeS, m.hastaS, 0.35);
  const local = t - m.desdeS;
  const dur = m.hastaS - m.desdeS;
  const barra = estilo.tarjeta === "ventana" ? 52 : 0;
  const pad = 40;
  const altoTitulo = m.titulo ? 86 : 0;
  const cuerpo = z.h - barra - pad - altoTitulo - 18;
  const paso = (i: number, n: number) => prog(local, 0.25 + (i * Math.min(dur * 0.6, n * 0.5)) / Math.max(1, n), 0.3);
  const imgs = m.adjuntos.map((i) => adjuntos[i]).filter((s): s is string => Boolean(s));
  const cursiva = estilo.titular === "editorial" || estilo.titular === "revista";
  const texto: React.CSSProperties = { fontFamily: th.fonts.texto, color: p.ink };
  const tituloSize = ajustar(m.titulo, f.familia, z.w - 2 * pad, 66, { peso: cursiva ? f.pesoCursiva : f.peso, estilo: cursiva ? "italic" : "normal" });

  let contenido: React.ReactNode = null;
  if (m.contenido === "lista") {
    const fila = Math.min(96, cuerpo / Math.max(1, m.items.length));
    contenido = m.items.map((item, i) => {
      const e = paso(i, m.items.length);
      return (
        <div key={i} style={{ height: fila, display: "flex", alignItems: "center", gap: 22, borderTop: i ? `2px solid ${p.soft}` : undefined, opacity: e, transform: `translateX(${(1 - e) * 40}px)` }}>
          <div style={{ width: 50, height: 50, borderRadius: 14, flex: "none", background: p.acento, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Icon id="ok" size={34} color={bestInk(p.acento, ["#ffffff", "#111111"])} grosor={3} />
          </div>
          <div style={{ ...texto, fontSize: ajustar(item, th.fonts.texto, z.w - 2 * pad - 76, 40, { peso: 600 }), fontWeight: 600, whiteSpace: "nowrap" }}>{item}</div>
        </div>
      );
    });
  } else if (m.contenido === "calendario") {
    const filas = 5;
    const celda = Math.min(64, (cuerpo - 8 * (filas - 1)) / filas);
    contenido = (
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 8 }}>
        {Array.from({ length: 30 }, (_, i) => {
          const marca = m.dias.indexOf(i + 1);
          const e = marca >= 0 ? paso(marca, m.dias.length) : 0;
          return (
            <div key={i} style={{ height: celda, borderRadius: 10, background: p.soft, position: "relative", overflow: "hidden" }}>
              <div style={{ position: "absolute", inset: 0, background: p.acento, transform: `scale(${e})` }} />
              <div style={{ ...texto, position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: Math.max(24, celda * 0.44), fontWeight: 600, color: e > 0.5 ? bestInk(p.acento, ["#ffffff", "#111111"]) : p.ink }}>{i + 1}</div>
            </div>
          );
        })}
      </div>
    );
  } else if (m.contenido === "cifra") {
    contenido = (
      <div style={{ height: Math.min(cuerpo, 320), display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <div style={{ fontFamily: f.familia, fontWeight: f.peso, color: p.acento, fontSize: ajustar(m.cifra, f.familia, z.w - 2 * pad, Math.min(230, cuerpo * 0.7), { peso: f.peso }), lineHeight: 1, transform: `scale(${0.8 + 0.2 * prog(local, 0.2, 0.4)})` }}>{m.cifra}</div>
        {m.items[0] && <div style={{ ...texto, fontSize: ajustar(m.items[0], th.fonts.texto, z.w - 2 * pad, 40, { peso: 600 }), fontWeight: 600, marginTop: 8 }}>{m.items[0]}</div>}
      </div>
    );
  } else {
    contenido = (
      <div style={{ height: cuerpo, display: "flex", gap: 18 }}>
        {imgs.map((src, i) => {
          const e = paso(i, imgs.length);
          return (
            <div key={i} style={{ flex: 1, minWidth: 0, borderRadius: 16, overflow: "hidden", background: p.soft, opacity: e, transform: `translateY(${(1 - e) * 30}px)` }}>
              <Img src={src} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center 25%", transform: `scale(${1 + 0.03 * prog(local, 0, dur)})` }} />
            </div>
          );
        })}
      </div>
    );
  }

  // La ventana mide lo que su contenido final: sin medio hueco en blanco.
  const usado =
    m.contenido === "lista" ? Math.min(96, cuerpo / Math.max(1, m.items.length)) * m.items.length
    : m.contenido === "cifra" ? Math.min(cuerpo, 320)
    : m.contenido === "calendario" ? Math.min(64, (cuerpo - 32) / 5) * 5 + 32
    : cuerpo;

  return (
    <div style={{ ...caja(z), height: barra + pad + altoTitulo + usado + 18, ...p.base, opacity: k, transform: `translateY(${(1 - prog(t, m.desdeS, 0.4)) * 120}px)`, overflow: "hidden", boxSizing: "border-box" }}>
      {barra > 0 && (
        <div style={{ height: barra, display: "flex", alignItems: "center", gap: 12, padding: "0 24px", borderBottom: `2px solid ${p.soft}` }}>
          {[p.acento, p.soft, p.soft].map((c, i) => <span key={i} style={{ width: 18, height: 18, borderRadius: 9, background: c }} />)}
        </div>
      )}
      <div style={{ padding: `${pad / 2}px ${pad}px` }}>
        {m.titulo && (
          <div style={{ height: altoTitulo, fontFamily: f.familia, fontStyle: cursiva ? "italic" : "normal", fontWeight: cursiva ? f.pesoCursiva : f.peso, fontSize: tituloSize, color: p.ink, lineHeight: 1.1, whiteSpace: "nowrap" }}>{m.titulo}</div>
        )}
        {contenido}
      </div>
      {estilo.tarjeta === "ventana" && (
        <Cursor x={z.w * 0.82 - 140 * prog(local, 0.4, Math.max(1, dur - 0.8))} y={z.h - 90 - 90 * prog(local, 0.4, Math.max(1, dur - 0.8))} />
      )}
    </div>
  );
};

// ---------------------------------------------------------------- etiquetas
export const Etiquetas: React.FC<CapaProps<"etiquetas">> = ({ m, cara, estilo }) => {
  const t = useSeg();
  const th = useTheme();
  const p = usePanel(estilo);
  const zonas = zonasEtiquetas(cara, m.items.length);
  return (
    <>
      {m.items.map((item, i) => {
        const z = zonas[i]!;
        const e = prog(t, m.desdeS + 0.05 + i * 0.28, 0.35);
        const o = Math.min(e, 1 - prog(t, m.hastaS - 0.18, 0.18));
        const bob = Math.sin((t + i) * 2.2) * 7;
        const palabras = item.texto.split(/\s+/);
        const larga = Math.max(...palabras.map((w) => w.length), 1) > 11;
        return (
          <div key={i} style={{ ...caja(z), ...p.base, borderRadius: 30, opacity: o, transform: `translateY(${bob}px) scale(${0.6 + 0.4 * e}) rotate(${i % 2 ? 3 : -3}deg)`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, padding: 14, boxSizing: "border-box" }}>
            <Icon id={item.icono} size={84} color={p.acento} grosor={1.9} />
            <div style={{ fontFamily: th.fonts.texto, fontWeight: 700, fontSize: Math.max(22, sinPartir(item.texto, th.fonts.texto, z.w - 32, larga || item.texto.length > 18 ? 27 : 34)), lineHeight: 1.12, color: p.ink, textAlign: "center", overflowWrap: "anywhere" }}>{item.texto}</div>
          </div>
        );
      })}
    </>
  );
};

// ---------------------------------------------------------------- paneles (partida y pantalla completa)
export const FondoPanel: React.FC<{ estilo: EstiloPropio }> = ({ estilo }) => {
  const t = useSeg();
  const c = useTheme().tema.colores;
  return (
    <div style={{ position: "absolute", inset: 0, background: c.fondo, overflow: "hidden" }}>
      {estilo.fondoPantalla === "manchas" &&
        [
          [-160, 120, c.acento2, 0],
          [620, 520, c.acento, 2],
          [80, 1180, c.acento2, 4],
        ].map(([x, y, color, fase], i) => (
          <div key={i} style={{ position: "absolute", left: (x as number) + Math.sin(t * 0.7 + (fase as number)) * 60, top: (y as number) + Math.cos(t * 0.6 + (fase as number)) * 60, width: 680, height: 680, borderRadius: 340, background: color as string, opacity: 0.2, filter: "blur(90px)" }} />
        ))}
      {estilo.fondoPantalla === "rejilla" && (
        <div style={{ position: "absolute", inset: 0, backgroundImage: `linear-gradient(${withAlpha(c.texto, 0.09)} 2px, transparent 2px), linear-gradient(90deg, ${withAlpha(c.texto, 0.09)} 2px, transparent 2px)`, backgroundSize: "90px 90px", backgroundPosition: `0 ${(t * 14) % 90}px` }} />
      )}
    </div>
  );
};

function TituloPanel({ texto, estilo, y, desdeS }: { texto: string; estilo: EstiloPropio; y: number; desdeS: number }) {
  const t = useSeg();
  const f = useTitulos(estilo);
  const c = useTheme().tema.colores;
  if (!texto) return null;
  const impacto = estilo.titular === "impacto";
  const visible = impacto ? texto.toUpperCase() : texto;
  const cursiva = estilo.titular === "revista";
  const size = ajustar(visible, f.familia, 940, estilo.titular === "editorial" || impacto ? 150 : 100, { peso: cursiva ? f.pesoCursiva : f.peso, estilo: cursiva ? "italic" : "normal", tracking: f.tracking });
  const e = prog(t, desdeS + 0.1, 0.4);
  return (
    <div style={{ position: "absolute", left: 70, top: y, width: 940, textAlign: "center", fontFamily: f.familia, fontWeight: cursiva ? f.pesoCursiva : f.peso, fontStyle: cursiva ? "italic" : "normal", fontSize: size, letterSpacing: `${f.tracking}em`, color: c.texto, lineHeight: 1.1, whiteSpace: "nowrap", opacity: e, transform: `translateY(${(1 - e) * 40}px)` }}>
      {visible}
    </div>
  );
}

/** Caja con icono en círculo, texto y detalle. */
function Nodo({ item, estilo, x, y, w, h, e, vertical }: { item: ItemPropio; estilo: EstiloPropio; x: number; y: number; w: number; h: number; e: number; vertical?: boolean }) {
  const th = useTheme();
  const p = usePanel(estilo);
  const circulo = vertical ? 150 : Math.min(108, h - 40);
  const anchoTexto = vertical ? w - 40 : w - circulo - 90;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, ...p.base, borderRadius: 30, display: "flex", flexDirection: vertical ? "column" : "row", alignItems: "center", justifyContent: vertical ? "center" : "flex-start", gap: 28, padding: vertical ? 20 : "0 30px", boxSizing: "border-box", opacity: e, transform: `translateY(${(1 - e) * 44}px)` }}>
      <div style={{ width: circulo, height: circulo, borderRadius: circulo / 2, flex: "none", background: p.acento, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Icon id={item.icono} size={circulo * 0.6} color={bestInk(p.acento, ["#ffffff", "#111111"])} />
      </div>
      <div style={{ width: anchoTexto, textAlign: vertical ? "center" : "left", fontFamily: th.fonts.texto, color: p.ink }}>
        <div style={{ fontWeight: 700, fontSize: Math.max(24, sinPartir(item.texto, th.fonts.texto, anchoTexto, item.texto.length > (vertical ? 14 : 26) ? 36 : 46)), overflowWrap: "anywhere", lineHeight: 1.12 }}>{item.texto}</div>
        {item.detalle && <div style={{ fontWeight: 400, fontSize: 30, lineHeight: 1.22, opacity: 0.8, marginTop: 8 }}>{item.detalle}</div>}
      </div>
    </div>
  );
}

const revelar = (t: number, desdeS: number, hastaS: number, i: number, n: number) =>
  prog(t, desdeS + 0.3 + (i * Math.min((hastaS - desdeS) * 0.55, n * 0.6)) / Math.max(1, n), 0.35);

export const Dividida: React.FC<CapaProps<"dividida">> = ({ m, estilo }) => {
  const t = useSeg();
  const n = m.items.length;
  const top = m.titulo ? 400 : 240;
  const alto = ZONA_PERSONA.y - 150 - top;
  const h = Math.min(170, (alto - 22 * (n - 1)) / n);
  const inicio = top + (alto - (h * n + 22 * (n - 1))) / 2;
  return (
    <>
      <TituloPanel texto={m.titulo} estilo={estilo} y={230} desdeS={m.desdeS} />
      {m.items.map((item, i) => (
        <Nodo key={i} item={item.detalle && h < 150 ? { ...item, detalle: undefined } : item} estilo={estilo} x={80} y={inicio + i * (h + 22)} w={920} h={h} e={revelar(t, m.desdeS, m.hastaS, i, n)} />
      ))}
    </>
  );
};

export const Pantalla: React.FC<CapaProps<"pantalla">> = ({ m, estilo }) => {
  const t = useSeg();
  const th = useTheme();
  const f = useTitulos(estilo);
  const c = th.tema.colores;
  const linea = withAlpha(c.texto, 0.55);
  const acento = bestInk(c.fondo, [c.acento, c.acento2, c.texto], 2.6);
  const n = m.items.length;
  const e = (i: number) => revelar(t, m.desdeS, m.hastaS, i, n);
  const top = m.titulo ? 480 : 260;
  const fin = 1430;

  let cuerpo: React.ReactNode = null;
  if (m.esquema === "cifra") {
    const p = prog(t, m.desdeS + 0.2, 0.5);
    cuerpo = (
      <div style={{ position: "absolute", left: 70, top, width: 940, height: fin - top, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
        <div style={{ fontFamily: f.familia, fontWeight: f.peso, fontSize: ajustar(m.cifra, f.familia, 920, 460, { peso: f.peso }), color: acento, lineHeight: 1, transform: `scale(${0.7 + 0.3 * p})`, opacity: p }}>{m.cifra}</div>
        {m.items.map((item, i) => (
          <div key={i} style={{ fontFamily: th.fonts.texto, fontWeight: 600, fontSize: 48, color: c.texto, marginTop: 22, opacity: e(i) }}>{item.texto}</div>
        ))}
      </div>
    );
  } else if (m.esquema === "comparacion") {
    cuerpo = (
      <>
        {m.items.slice(0, 2).map((item, i) => (
          <Nodo key={i} vertical item={item} estilo={estilo} x={i ? 565 : 65} y={top + 100} w={450} h={620} e={e(i)} />
        ))}
        <div style={{ position: "absolute", left: 475, top: top + 345, width: 130, height: 130, borderRadius: 65, background: c.texto, color: c.fondo, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: th.fonts.texto, fontWeight: 700, fontSize: 46, transform: `scale(${e(1)})` }}>VS</div>
      </>
    );
  } else if (m.esquema === "tarjetas" && n > 2) {
    const h = Math.min(430, (fin - top - 40) / 2);
    cuerpo = m.items.map((item, i) => (
      <Nodo key={i} vertical item={item} estilo={estilo} x={i % 2 ? 560 : 70} y={top + Math.floor(i / 2) * (h + 40)} w={450} h={h} e={e(i)} />
    ));
  } else {
    // Flujo: cadena vertical con los conectores dibujándose.
    const hueco = 76;
    const h = Math.min(230, (fin - top - hueco * (n - 1)) / Math.max(1, n));
    const inicio = top + (fin - top - (h * n + hueco * (n - 1))) / 2;
    cuerpo = m.items.map((item, i) => (
      <React.Fragment key={i}>
        {i > 0 && (
          <div style={{ position: "absolute", left: 537, top: inicio + i * (h + hueco) - hueco, width: 6, height: hueco * e(i), background: linea, borderRadius: 3 }} />
        )}
        <Nodo item={item} estilo={estilo} x={100} y={inicio + i * (h + hueco)} w={880} h={h} e={e(i)} />
      </React.Fragment>
    ));
  }

  return (
    <>
      <TituloPanel texto={m.titulo} estilo={estilo} y={250} desdeS={m.desdeS} />
      {cuerpo}
    </>
  );
};

// ---------------------------------------------------------------- cierre
export const Cierre: React.FC<{ palabra: string; texto: string; desdeS: number; cara: CajaCara; estilo: EstiloPropio }> = ({ palabra, texto, desdeS, cara, estilo }) => {
  const t = useSeg();
  const th = useTheme();
  const f = useTitulos(estilo);
  const z = zonaTarjeta(cara);
  const y = Math.min(z.y - 90, FONDO_UTIL - 500);
  const top = Math.max(y, cara.abajo * LIENZO.h + 30);
  const e = (i: number) => {
    const p = prog(t, desdeS + i * 0.18, 0.4);
    return { opacity: p, transform: `translateY(${(1 - p) * 60}px)` };
  };
  const grande = palabra.toUpperCase();
  const cursiva = estilo.titular === "editorial" || estilo.titular === "revista";
  return (
    <>
      <div style={{ position: "absolute", left: 0, top: top - 200, width: LIENZO.w, height: LIENZO.h - top + 200, background: `linear-gradient(180deg, ${withAlpha(estilo.velo, 0)}, ${withAlpha(estilo.velo, 0.82)} 34%)`, opacity: prog(t, desdeS, 0.3) }} />
      <div style={{ position: "absolute", left: 60, top, width: 960, textAlign: "center", color: estilo.tinta, textShadow: sombraTexto(estilo.velo) }}>
        <div style={{ ...e(0), fontFamily: f.familia, fontStyle: cursiva ? "italic" : "normal", fontWeight: cursiva ? f.pesoCursiva : f.peso, fontSize: 84, lineHeight: 1 }}>Comenta</div>
        <div style={{ ...e(1), fontFamily: f.familia, fontWeight: f.peso, color: estilo.resalte, fontSize: ajustar(grande, f.familia, 920, 220, { peso: f.peso }), lineHeight: 1.1 }}>{grande}</div>
        {texto && <div style={{ ...e(2), fontFamily: th.fonts.texto, fontWeight: 600, fontSize: ajustar(texto, th.fonts.texto, 920, 40, { peso: 600 }), marginTop: 6, whiteSpace: "nowrap" }}>{texto}</div>}
        <div style={{ ...e(3), margin: "34px auto 0", width: 720, height: 92, borderRadius: 46, background: "rgba(16,16,18,0.92)", border: "2px solid rgba(255,255,255,0.22)", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 38px", boxSizing: "border-box", textShadow: "none", fontFamily: th.fonts.texto, fontSize: 36 }}>
          <span style={{ color: "#ffffff", fontWeight: 600 }}>
            {grande.slice(0, Math.floor(prog(t, desdeS + 0.8, 0.7) * grande.length))}
            <span style={{ opacity: Math.floor(t * 3) % 2 ? 0 : 1 }}>|</span>
          </span>
          <span style={{ color: "#5aa9ff", fontWeight: 700 }}>Publicar</span>
        </div>
      </div>
    </>
  );
};
