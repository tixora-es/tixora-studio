import React from "react";
import { Img, useCurrentFrame, useVideoConfig } from "remotion";
import { oscuridadEn, visibilidadLogoEn, type VideoSpec } from "../spec";
import { mix } from "./color";
import { useTheme } from "./theme";

type LogoCfg = VideoSpec["logo"];
const ALTURA = { S: 0.04, M: 0.058, L: 0.085 } as const;

/** Anillo neutro (símbolo de respaldo cuando el kit de marca no trae imágenes). */
const Anillo: React.FC<{ size: number; color: string; giro?: number }> = ({ size, color, giro = 0 }) => (
  <svg width={size} height={size} viewBox="-50 -50 100 100" stroke={color} strokeWidth={5} strokeLinecap="butt" style={{ transform: `rotate(${giro}deg)`, flex: "none" }}>
    <circle r="40" fill="none" strokeDasharray="41.9 20.9" />
  </svg>
);

/** Una imagen con sus dos versiones (claro/oscuro) fundidas según `dark` (0–1). Si falta una, se deriva en monocromo de la otra. */
const ImagenDual: React.FC<{ claro?: string; oscuro?: string; h: number; dark: number; blanco?: boolean }> = ({ claro, oscuro, h, dark, blanco }) => {
  const sClaro = claro ?? oscuro;
  const sOscuro = oscuro ?? claro;
  if (!sClaro || !sOscuro) return null;
  const fClaro = claro ? undefined : "brightness(0)";
  const fOscuro = oscuro && !blanco ? undefined : "brightness(0) invert(1)";
  const st: React.CSSProperties = { height: h, width: "auto", display: "block" };
  const solo = dark <= 0.02 ? "claro" : dark >= 0.98 ? "oscuro" : null;
  return (
    <div style={{ position: "relative", height: h, flex: "none" }}>
      {/* la versión que ocupa el sitio en el flujo es la «claro»; la «oscuro» se superpone */}
      <Img src={sClaro} style={{ ...st, filter: fClaro, opacity: solo === "oscuro" ? 0 : 1 - dark * (solo ? 0 : 1) }} />
      {solo !== "claro" && <Img src={sOscuro} style={{ ...st, position: "absolute", left: 0, top: 0, filter: fOscuro, opacity: solo === "oscuro" ? 1 : dark }} />}
    </div>
  );
};

/** Marca completa (símbolo y/o lockup) en la altura dada. Cambia de versión claro/oscuro con `dark` (0 = fondo claro, 1 = fondo oscuro). */
export const MarcaLogo: React.FC<{ logo: LogoCfg; h: number; dark: number; variante?: LogoCfg["variante"]; giro?: number; style?: React.CSSProperties }> = ({ logo, h, dark, variante, giro = 0, style }) => {
  const th = useTheme();
  const v = variante ?? logo.variante;
  const hasIcon = Boolean(logo.iconoClaro || logo.iconoOscuro);
  const hasLock = Boolean(logo.srcClaro || logo.srcOscuro);
  const color = mix(th.tema.colores.texto, "#ffffff", dark);
  const icono = hasIcon ? <ImagenDual key="i" claro={logo.iconoClaro} oscuro={logo.iconoOscuro} h={h * 1.12} dark={dark} blanco={logo.monocromoEnOscuro} /> : <Anillo key="r" size={h * 1.12} color={color} giro={giro} />;
  const lock = <ImagenDual key="l" claro={logo.srcClaro} oscuro={logo.srcOscuro} h={h} dark={dark} blanco={logo.monocromoEnOscuro} />;
  const nombre = (
    <span key="n" style={{ fontFamily: th.fonts.titulos, fontWeight: 400, fontSize: h * 0.95, lineHeight: 1, letterSpacing: "-0.04em", color, whiteSpace: "nowrap" }}>
      {logo.nombre ?? ""}
    </span>
  );
  let piezas: React.ReactNode[];
  if (v === "simbolo") piezas = hasIcon ? [icono] : hasLock ? [lock] : [icono];
  else if (v === "lockup") piezas = hasLock ? [lock] : [icono, nombre];
  else piezas = hasIcon && hasLock ? [icono, lock] : hasLock ? [lock] : [icono, nombre];
  return <div style={{ display: "flex", alignItems: "center", gap: h * 0.3, ...style }}>{piezas}</div>;
};

/** Logo de esquina según `logo.modo`, con posición, tamaño, opacidad y cambio claro/oscuro por contraste del fondo actual. También la marca de agua. */
export const LogoLayer: React.FC<{ spec: VideoSpec }> = ({ spec }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const th = useTheme();
  const lg = spec.logo;
  const t = frame / fps;
  const { canvas: c } = th;
  const dark = oscuridadEn(spec, t);
  const vis = visibilidadLogoEn(spec, t) * lg.opacidad;
  // «Zona segura» desactivada: el logo se pega al borde del lienzo (margen del 3 %) en lugar de respetar zonas seguras y márgenes.
  const m = Math.min(c.w, c.h) * 0.03;
  const a = lg.zonaSegura ? c.area : { x: m, y: m, w: c.w - 2 * m, h: c.h - 2 * m };
  const h = Math.min(Math.min(c.w, c.h) * ALTURA[lg.tamano], a.h * 0.2);
  const pos = lg.posicion;
  const anclaX: React.CSSProperties = pos.endsWith("derecha") ? { right: c.w - (a.x + a.w) } : pos.endsWith("izquierda") ? { left: a.x } : { left: 0, right: 0, justifyContent: "center" };
  // Centrado arriba o abajo, o centrado del todo.
  const anclaY: React.CSSProperties = pos.startsWith("arriba") ? { top: a.y } : pos.startsWith("abajo") ? { bottom: c.h - (a.y + a.h) } : { top: 0, bottom: 0, alignItems: "center" };

  // marca de agua global (texto o logo pequeño): esquina inferior opuesta, siempre dentro del área segura
  const area = c.area;
  const agua = lg.marcaAgua;
  const aguaDerecha = !pos.endsWith("derecha") || !pos.startsWith("abajo");
  const aguaColor = mix(th.tema.colores.texto, "#ffffff", dark);

  return (
    <>
      {vis > 0.004 && (
        <div style={{ position: "absolute", display: "flex", ...anclaX, ...anclaY, opacity: vis, pointerEvents: "none", maxWidth: a.w }}>
          <MarcaLogo logo={lg} h={h} dark={dark} giro={t * 36} />
        </div>
      )}
      {agua && (
        <div style={{ position: "absolute", bottom: c.h - (area.y + area.h), ...(aguaDerecha ? { right: c.w - (area.x + area.w) } : { left: area.x }), opacity: 0.5, pointerEvents: "none" }}>
          {lg.marcaAguaModo === "logo" ? (
            <MarcaLogo logo={lg} h={h * 0.55} dark={dark} variante="lockup" giro={t * 36} />
          ) : (
            <span style={{ fontFamily: th.fonts.etiqueta, fontSize: th.ts(24), letterSpacing: 0, color: aguaColor }}>{agua}</span>
          )}
        </div>
      )}
    </>
  );
};
