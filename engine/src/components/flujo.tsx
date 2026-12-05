import React from "react";
import { AbsoluteFill, Freeze, useCurrentFrame, useVideoConfig } from "remotion";
import { colorFondoBloque, esFondoOscuro, primeraFrase, type Escena, type VideoSpec } from "../spec";
import { prog, useT } from "../kit/anim";
import { fitText } from "../kit/fit";
import { MarcaLogo } from "../kit/logo";
import { AnimText, useAnim } from "../kit/text";
import { SceneProvider, sceneValue, useScene, useTheme } from "../kit/theme";
import { Area, Chip, Corner, Eyebrow, Hair, Reveal, Tag } from "../kit/ui";
import { CierreCta } from "./cierre";

/** Escena sintética para que el inicio y el final usen el mismo contexto de tinta/acento que cualquier escena. */
const SceneBloque: React.FC<{ fondo: "fondo" | "secundario" | "acento" | "acento2" | "oscuro"; durS: number; id: string; children: React.ReactNode }> = ({ fondo, durS, id, children }) => {
  const th = useTheme();
  const e = { id, componente: "bloque", props: {}, desdeS: 0, hastaS: durS, fondo, medios: [] } as unknown as Escena;
  const sv = sceneValue(e, th.tema, th.transparente, durS);
  return (
    <SceneProvider value={sv}>
      {sv.bg && <AbsoluteFill style={{ background: sv.bg }} />}
      {children}
    </SceneProvider>
  );
};

const useDarkFondo = (fondo: Parameters<typeof colorFondoBloque>[1]) => {
  const th = useTheme();
  return esFondoOscuro(colorFondoBloque(th.tema, fondo, th.transparente)) ? 1 : 0;
};

/** Texto grande ajustado al área. */
const Grande: React.FC<{ text: string; maxH?: number; start?: number; max?: number; align?: "left" | "center" }> = ({ text, maxH = 0.6, start = 0.15, max = 150, align = "left" }) => {
  const th = useTheme();
  const { canvas: c } = th;
  const anim = useAnim(0);
  const size = fitText(text, c.area.w, c.area.h * maxH, { max: th.ts(max), min: 40, lineHeight: 0.96 });
  return <AnimText text={text} start={start} size={size} anim={anim} lineHeight={0.96} align={align} efectos />;
};

// ------------------------------------------------------------------ INICIO
/** Inicio sobre [0, duracionS]: gancho · logo · titular · pregunta · cifra. Se desvanece en los últimos 0,35 s. */
export const InicioBloque: React.FC<{ spec: VideoSpec }> = ({ spec }) => {
  const ini = spec.inicio;
  const t = useT();
  const th = useTheme();
  const dark = useDarkFondo(ini.fondo);
  const { canvas: c } = th;
  const out = 1 - prog(t, ini.duracionS - 0.35, 0.35);
  const palabras = spec.audio.voz?.palabras ?? [];
  const texto = ini.texto ?? (ini.tipo === "gancho" ? primeraFrase(palabras) : "") ?? "";
  const horiz = c.orient === "horizontal";
  let cuerpo: React.ReactNode = null;
  if (ini.tipo === "gancho") {
    cuerpo = <Area>{texto ? <Grande text={texto} maxH={0.7} /> : null}</Area>;
  } else if (ini.tipo === "logo") {
    const p = prog(t, 0.15, 0.8);
    const h = Math.min(c.w, c.h) * 0.16;
    cuerpo = (
      <Area style={{ alignItems: "center" }}>
        <div style={{ opacity: p, transform: `scale(${0.8 + 0.2 * p})` }}>
          <MarcaLogo logo={spec.logo} h={h} dark={dark} giro={t * 36} variante={spec.logo.variante} />
        </div>
      </Area>
    );
  } else if (ini.tipo === "titular") {
    cuerpo = (
      <Area style={{ gap: th.ts(24) }}>
        {ini.etiqueta && <Eyebrow label={ini.etiqueta} start={0.1} />}
        {texto && <Grande text={texto} maxH={0.55} start={0.25} />}
      </Area>
    );
  } else if (ini.tipo === "pregunta") {
    const q = texto.trim().endsWith("?") ? texto.trim() : `${texto.trim()}?`;
    cuerpo = (
      <>
        <Area>{texto && <Grande text={q} maxH={0.6} />}</Area>
        <Reveal start={0.5} dy={0} dur={0.8} style={{ position: "absolute", right: c.area.x, bottom: c.h - (c.area.y + c.area.h) - th.ts(40), fontFamily: th.fonts.titulos, fontWeight: 300, fontSize: Math.min(c.area.h * 0.5, c.area.w * 0.7), lineHeight: 0.8, color: th.tema.colores.acento, opacity: 0.25 }}>
          <span style={{ opacity: 0.25 }}>?</span>
        </Reveal>
      </>
    );
  } else if (ini.tipo === "cifra") {
    const cifra = ini.cifra ?? "";
    const size = fitText(cifra, c.area.w, c.area.h * (horiz ? 0.6 : 0.4), { max: th.ts(horiz ? 420 : 380), min: 60, lineHeight: 0.9, charW: 0.55 });
    cuerpo = (
      <Area style={{ gap: th.ts(20) }}>
        <div style={{ position: "relative", alignSelf: "flex-start", padding: `${size * 0.04}px ${size * 0.08}px` }}>
          <Corner pos="tl" size={size * 0.22} w={Math.max(4, size * 0.03)} style={{ left: -size * 0.04, top: 0 }} />
          <AnimText text={cifra} start={0.15} size={size} anim="escala_muelle" lineHeight={0.9} efectos />
        </div>
        {ini.etiqueta && <Reveal start={0.7} dy={14}><Chip size={th.ts(36)}>{ini.etiqueta}</Chip></Reveal>}
      </Area>
    );
  }
  return (
    <AbsoluteFill style={{ opacity: Math.max(0, out) }}>
      <SceneBloque fondo={ini.fondo} durS={ini.duracionS} id="__inicio">{cuerpo}</SceneBloque>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ FINAL
const Legal: React.FC<{ texto?: string }> = ({ texto }) => {
  const th = useTheme();
  const sc = useScene();
  const t = useT();
  if (!texto) return null;
  const a = th.canvas.area;
  const fs = th.ts(22);
  return <div style={{ position: "absolute", left: a.x, width: a.w, top: a.y + a.h - fs * 2.6, fontFamily: th.fonts.texto, fontSize: fs, lineHeight: 1.25, color: sc.inkSec, opacity: 0.9 * prog(t, 1.4, 0.5) }}>{texto}</div>;
};

const lineaContacto = (c: VideoSpec["final"]["contacto"]) => [c.email, c.telefono, ...c.redes].filter(Boolean).join("  ·  ");

const CierreResumen: React.FC<{ items: string[] }> = ({ items }) => {
  const th = useTheme();
  const sc = useScene();
  const { canvas: c } = th;
  const n = Math.max(1, items.length);
  const fs = Math.min(th.ts(64), (c.area.h * 0.7) / (n * 1.9), c.area.w / 14);
  return (
    <Area style={{ gap: fs * 0.3 }}>
      {items.map((it, i) => (
        <div key={i}>
          <Hair start={0.2 + i * 0.4} />
          <Reveal start={0.2 + i * 0.4} dy={16} style={{ display: "flex", alignItems: "center", gap: fs * 0.5, height: fs * 2.2 }}>
            <Tag size={fs * 0.6}>{th.tema.formas.corchetes ? `[${String(i + 1).padStart(2, "0")}]` : String(i + 1).padStart(2, "0")}</Tag>
            <span style={{ fontFamily: th.fonts.subtitulos, fontWeight: 300, fontSize: fs, letterSpacing: "-0.04em", color: sc.ink, lineHeight: 1.05 }}>{it}</span>
          </Reveal>
        </div>
      ))}
    </Area>
  );
};

const CierreLogoUrl: React.FC<{ spec: VideoSpec; dark: number }> = ({ spec, dark }) => {
  const th = useTheme();
  const sc = useScene();
  const t = useT();
  const { canvas: c } = th;
  const f = spec.final;
  const p = prog(t, 0.15, 0.8);
  const h = Math.min(c.w, c.h) * 0.13;
  return (
    <Area style={{ alignItems: "center", gap: th.ts(36) }}>
      <div style={{ opacity: p, transform: `scale(${0.85 + 0.15 * p})` }}><MarcaLogo logo={spec.logo} h={h} dark={dark} giro={t * 36} /></div>
      {f.contacto.url && <Reveal start={0.7} dy={14}><span style={{ fontFamily: th.fonts.subtitulos, fontWeight: 300, fontSize: th.ts(64), letterSpacing: "-0.04em", color: sc.ink }}>{f.contacto.url}</span></Reveal>}
      {lineaContacto(f.contacto) && <Reveal start={1.0} dy={12}><span style={{ fontFamily: th.fonts.texto, fontWeight: 300, fontSize: th.ts(36), letterSpacing: "-0.03em", color: sc.inkSec }}>{lineaContacto(f.contacto)}</span></Reveal>}
    </Area>
  );
};

/**
 * Final tras la última escena: cta · logo_url · resumen. Dura `duracionS` animado + `estaticoS` con la pantalla de cierre fija
 * (el fotograma `duracionS` se congela). El bloque `congelado` lo resuelve StudioVideo repitiendo la última escena.
 */
export const FinalBloque: React.FC<{ spec: VideoSpec }> = ({ spec }) => {
  const f = spec.final;
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const th = useTheme();
  const dark = useDarkFondo(f.fondo);
  const animF = Math.max(1, Math.round(f.duracionS * fps));
  const total = f.duracionS + f.estaticoS;
  const durS = total;
  const { canvas: c } = th;
  const fadeIn = Math.min(1, prog(Math.min(frame, animF - 1) / fps, 0, 0.35));
  let cuerpo: React.ReactNode = null;
  if (f.tipo === "cta") {
    const titular = f.textoCta ?? "Hablemos";
    const ultima = titular.trim().split(/\s+/).pop() ?? "";
    const contacto = lineaContacto(f.contacto);
    cuerpo = (
      <>
        <CierreCta kicker={f.kicker} titular={titular} destacadas={ultima ? [ultima.replace(/[.,;:!?¿¡]/g, "")] : []} boton={f.contacto.url ?? "Saber más"} pasos={f.pasos} contacto={contacto || undefined} elemento={f.elemento === "simbolo_girando" ? "simbolo_girando" : "ninguno"} />
        {f.elemento === "logo" && (
          <div style={{ position: "absolute", left: 0, right: 0, bottom: c.h - (c.area.y + c.area.h) - th.ts(10), display: "flex", justifyContent: "center" }}>
            <MarcaLogo logo={spec.logo} h={Math.min(c.w, c.h) * 0.06} dark={dark} />
          </div>
        )}
      </>
    );
  } else if (f.tipo === "resumen") cuerpo = <CierreResumen items={f.resumen} />;
  else if (f.tipo === "logo_url") cuerpo = <CierreLogoUrl spec={spec} dark={dark} />;
  return (
    <AbsoluteFill style={{ opacity: fadeIn }}>
      <SceneBloque fondo={f.fondo} durS={durS} id="__final">
        <Freeze frame={Math.min(frame, animF - 1)}>{cuerpo}</Freeze>
        <Legal texto={f.pieLegal} />
      </SceneBloque>
    </AbsoluteFill>
  );
};
