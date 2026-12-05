import React from "react";
import { Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { ventanaMedio, type Escena, type Medio } from "../spec";
import { prog } from "./anim";
import { ASPECT, BrowserFrame, DeviceFrame, MedioDuracion, MedioView, fitBox } from "./frames";
import { Rect, repartoMedios } from "./media-geom";
import { useScene, useTheme } from "./theme";

/** `como` que ocupan una «ranura» del área (el texto de la escena se queda con el resto). */
const EN_RANURA = ["marco_movil", "marco_navegador", "marco_tablet", "recorte_circular", "recorte_cuadrado", "lado_a_lado"] as const;
const BAJO = ["pantalla_completa", "fondo_desenfocado"] as const;

export interface PlanMedios {
  bajo: Medio[];
  ranura: Medio[];
  flotantes: Medio[];
  /** Área para el componente de la escena (null = no se toca). */
  textoArea: Rect | null;
  ranuraRect: Rect | null;
  /** Hay un medio a sangre con velo oscuro: la tinta del texto pasa a blanco. */
  sobreFoto: boolean;
}

/** Qué medios de la escena los dibuja el motor (los de componentes de categoría «medios» los pinta el propio componente). */
export const planDeMedios = (escena: Pick<Escena, "medios">, consumidos: boolean, canvas: { orient: "vertical" | "horizontal" | "cuadrado"; area: Rect; u: number }): PlanMedios => {
  const vacios: PlanMedios = { bajo: [], ranura: [], flotantes: [], textoArea: null, ranuraRect: null, sobreFoto: false };
  if (consumidos) return vacios;
  const bajo = escena.medios.filter((m) => (BAJO as readonly string[]).includes(m.como));
  const ranura = escena.medios.filter((m) => (EN_RANURA as readonly string[]).includes(m.como));
  const flotantes = escena.medios.filter((m) => m.como === "tarjeta_flotante");
  let textoArea: Rect | null = null;
  let ranuraRect: Rect | null = null;
  if (ranura.length) {
    const r = repartoMedios(canvas.orient, canvas.area, 36 * canvas.u);
    textoArea = r.texto;
    ranuraRect = r.ranura;
  }
  return { bajo, ranura, flotantes, textoArea, ranuraRect, sobreFoto: bajo.length > 0 };
};

/** Ventana temporal del medio dentro de la escena: aparece en `desdeS`, desaparece en `hastaS` (fundidos de 0,3 s). */
const Ventana: React.FC<{ medio: Medio; children: React.ReactNode; style?: React.CSSProperties }> = ({ medio, children, style }) => {
  const sc = useScene();
  const { fps } = useVideoConfig();
  const v = ventanaMedio(medio, sc.duracionS);
  const from = Math.round(v.desdeS * fps);
  const dur = Math.max(1, Math.round((v.hastaS - v.desdeS) * fps));
  return (
    <Sequence from={from} durationInFrames={dur} layout="none">
      <Fade durS={dur / fps} cierra={v.hastaS < sc.duracionS - 0.05} style={style}>
        <MedioDuracion.Provider value={dur / fps}>{children}</MedioDuracion.Provider>
      </Fade>
    </Sequence>
  );
};
const Fade: React.FC<{ durS: number; cierra: boolean; children: React.ReactNode; style?: React.CSSProperties }> = ({ durS, cierra, children, style }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = f / fps;
  const o = Math.min(prog(t, 0, 0.3), cierra ? 1 - prog(t, durS - 0.25, 0.25) : 1);
  return <div style={{ position: "absolute", inset: 0, opacity: o, ...style }}>{children}</div>;
};

const Caja: React.FC<{ rect: Rect; children: React.ReactNode }> = ({ rect, children }) => (
  <div style={{ position: "absolute", left: rect.x, top: rect.y, width: rect.w, height: rect.h }}>{children}</div>
);

/** Medios a sangre / desenfocados que van DEBAJO del texto de la escena. */
export const MediosBajo: React.FC<{ plan: PlanMedios }> = ({ plan }) => {
  const { canvas: c } = useTheme();
  return (
    <>
      {plan.bajo.map((m, i) => (
        <Ventana key={`b${i}`} medio={m}>
          <div style={{ position: "absolute", inset: 0, overflow: "hidden", ...(m.como === "fondo_desenfocado" ? {} : {}) }}>
            <div style={{ position: "absolute", inset: m.como === "fondo_desenfocado" ? -60 : 0, filter: m.como === "fondo_desenfocado" ? "blur(28px)" : undefined }}>
              <MedioView medio={m} w={c.w + (m.como === "fondo_desenfocado" ? 120 : 0)} h={c.h + (m.como === "fondo_desenfocado" ? 120 : 0)} />
            </div>
            <div style={{ position: "absolute", inset: 0, background: `rgba(0,0,0,${m.como === "fondo_desenfocado" ? 0.45 : 0.38})` }} />
          </div>
        </Ventana>
      ))}
    </>
  );
};

/** Medios en ranura (marcos, recortes, lado a lado) y tarjetas flotantes, POR ENCIMA del fondo. */
export const MediosSobre: React.FC<{ plan: PlanMedios }> = ({ plan }) => {
  const th = useTheme();
  const sc = useScene();
  const slot = plan.ranuraRect;
  return (
    <>
      {slot && plan.ranura.map((m, i) => {
        let contenido: React.ReactNode;
        if (m.como === "marco_movil" || m.como === "marco_tablet") {
          const k = m.como === "marco_movil" ? "movil" : "tablet";
          const b = fitBox(ASPECT[k], slot.w, slot.h);
          contenido = <div style={{ position: "absolute", left: slot.x + (slot.w - b.w) / 2, top: slot.y + (slot.h - b.h) / 2, width: b.w, height: b.h }}><DeviceFrame kind={k} w={b.w} h={b.h} medios={[m]} cambiosS={[]} at={0.05} /></div>;
        } else if (m.como === "marco_navegador") {
          const b = fitBox(ASPECT.navegador, slot.w, slot.h);
          contenido = <div style={{ position: "absolute", left: slot.x + (slot.w - b.w) / 2, top: slot.y + (slot.h - b.h) / 2, width: b.w, height: b.h }}><BrowserFrame w={b.w} h={b.h} medios={[m]} cambiosS={[]} at={0.05} /></div>;
        } else if (m.como === "recorte_circular" || m.como === "recorte_cuadrado") {
          const d = Math.min(slot.w, slot.h);
          contenido = (
            <div style={{ position: "absolute", left: slot.x + (slot.w - d) / 2, top: slot.y + (slot.h - d) / 2, width: d, height: d, borderRadius: m.como === "recorte_circular" ? "50%" : th.radius, overflow: "hidden", boxShadow: th.shadow, border: th.tema.formas.bordePx > 0 ? `${th.tema.formas.bordePx}px solid ${sc.ink}` : undefined, boxSizing: "border-box" }}>
              <MedioView medio={m} w={d} h={d} />
            </div>
          );
        } else {
          contenido = (
            <Caja rect={slot}>
              <div style={{ position: "absolute", inset: 0, borderRadius: th.radius, overflow: "hidden", boxShadow: th.shadow, border: th.tema.formas.bordePx > 0 ? `${th.tema.formas.bordePx}px solid ${sc.ink}` : undefined, boxSizing: "border-box" }}>
                <MedioView medio={m} w={slot.w} h={slot.h} />
              </div>
            </Caja>
          );
        }
        return <Ventana key={`r${i}`} medio={m}>{contenido}</Ventana>;
      })}
      {plan.flotantes.map((m, i) => <Tarjeta key={`f${i}`} medio={m} />)}
    </>
  );
};

const Tarjeta: React.FC<{ medio: Medio }> = ({ medio }) => {
  const th = useTheme();
  const sc = useScene();
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const a = th.canvas.area;
  const horiz = th.canvas.orient === "horizontal";
  const w = a.w * (horiz ? 0.34 : 0.5);
  const h = w * 0.75;
  const t = f / fps;
  const bob = Math.sin(t * 1.6) * 8 * th.canvas.u;
  const bw = Math.max(4, 8 * th.canvas.u);
  return (
    <Ventana medio={medio}>
      <div style={{ position: "absolute", left: a.x + a.w - w, top: a.y + a.h - h - 20 * th.canvas.u + bob, width: w, height: h, transform: "rotate(-2.5deg)", borderRadius: th.radius * 0.6, overflow: "hidden", border: `${bw}px solid #ffffff`, boxSizing: "border-box", boxShadow: "0 18px 50px rgba(0,0,0,0.32)", background: sc.bg ?? "#ffffff" }}>
        <MedioView medio={medio} w={w - 2 * bw} h={h - 2 * bw} />
      </div>
    </Ventana>
  );
};
