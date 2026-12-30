import React from "react";
import type { PropsDe } from "../spec";
import { fitText } from "../kit/fit";
import { prog, useT } from "../kit/anim";
import { AnimText, useAnim } from "../kit/text";
import { useScene, useTheme } from "../kit/theme";
import { Area, Corner, Eyebrow, Hair, Reveal, Sym, Tag, bracketed } from "../kit/ui";

export const Titular: React.FC<PropsDe["titular"]> = (p) => {
  const th = useTheme();
  const sc = useScene();
  const { canvas: c } = th;
  const horiz = c.orient === "horizontal";
  const anim = useAnim(0, p.animacion);
  const boxW = horiz ? c.area.w * 0.82 : c.area.w - 28;
  const size = fitText(p.texto, boxW, c.area.h * (p.subtitulo ? 0.5 : 0.62), { max: th.titulo(150), min: 36, lineHeight: 0.95 });
  const centro = p.alineacion === "centro";
  const hasEyebrow = !!(p.etiqueta || p.numero);
  const subSize = th.ts(horiz ? 44 : 46);
  return (
    <>
      <Area style={{ alignItems: centro ? "center" : "stretch", gap: size * 0.3 }}>
        {hasEyebrow && <Eyebrow n={p.numero} label={p.etiqueta} start={0.1} />}
        <div style={{ position: "relative", width: centro ? undefined : boxW, maxWidth: "100%", padding: `${size * 0.12}px ${size * 0.12}px`, margin: centro ? 0 : `0 0 0 ${size * 0.04}px`, textAlign: centro ? "center" : "left" }}>
          <Reveal start={0.2} dy={0} dur={0.5}><Corner pos="tl" size={size * 0.34} w={Math.max(4, size * 0.06)} style={{ left: -size * 0.12, top: -size * 0.05 }} /></Reveal>
          <AnimText text={p.texto} start={0.2} size={size} role="titulos" weight={300} anim={anim} destacadas={p.destacadas} align={centro ? "center" : "left"} />
          <Reveal start={1} dy={0} dur={0.5}><Corner pos="br" size={size * 0.34} w={Math.max(4, size * 0.06)} style={{ right: -size * 0.12, bottom: -size * 0.02 }} /></Reveal>
        </div>
        {p.subtitulo && (
          <div style={{ width: horiz ? boxW * 0.85 : boxW, textAlign: centro ? "center" : "left" }}>
            <AnimText text={p.subtitulo} start={0.9} size={subSize} role="subtitulos" weight={400} color={sc.inkSec} lineHeight={1.12} tracking="-0.02em" anim={anim === "sin_animacion" ? anim : "reveal"} efectos={false} align={centro ? "center" : "left"} />
          </div>
        )}
      </Area>
      {/* símbolos decorativos: por debajo de la banda del logo (esquina superior) y solo si el área no se ha reducido (medio «lado a lado») */}
      {th.tema.formas.simbolos && c.area.h > c.h * 0.5 && (
        <>
          <Sym ch="+" x={c.area.x + c.area.w - size * 0.6} y={c.area.y + 130 * c.u} size={size * 0.7} start={0.6} />
          <Sym ch="<" x={c.area.x} y={c.area.y + c.area.h - size * 0.9} size={size * 0.6} start={0.9} />
        </>
      )}
    </>
  );
};

export const ListaNumerada: React.FC<PropsDe["lista_numerada"]> = (p) => {
  const th = useTheme();
  const sc = useScene();
  const { canvas: c } = th;
  const n = p.items.length;
  const titleSize = p.titulo ? fitText(p.titulo, c.area.w, c.area.h * 0.2, { max: th.ts(84), min: 32, lineHeight: 1 }) : 0;
  const titleH = p.titulo ? titleSize * 1.3 * Math.ceil((p.titulo.length * titleSize * 0.5) / c.area.w) + titleSize * 0.4 : 0;
  const avail = c.area.h * 0.94 - titleH;
  const rowH = Math.min(th.ts(190), avail / n);
  const longest = Math.max(...p.items.map((i) => i.texto.length));
  const itemSize = fitText("x".repeat(longest), c.area.w - rowH * 1.1, rowH * 0.8, { max: th.ts(64), min: th.ts(38), lineHeight: 1 });
  const detSize = Math.max(th.ts(28), itemSize * 0.58);
  const animT = useAnim(0);
  return (
    <Area style={{ justifyContent: "center", gap: 0 }}>
      {p.titulo && <div style={{ marginBottom: titleSize * 0.4 }}><AnimText text={p.titulo} start={0.1} size={titleSize} anim={animT} /></div>}
      {p.items.map((it, i) => {
        const at = 0.5 + i * 0.55 * th.motion.dur;
        const num = String(i + 1).padStart(2, "0");
        return (
          <div key={i} style={{ position: "relative", minHeight: rowH, flex: "none", display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
            <Reveal start={at} dy={18} style={{ flex: 1, display: "flex", alignItems: "center", gap: itemSize * 0.5, padding: `${itemSize * 0.22}px 0` }}>
              {p.esquema === "corchetes" ? (
                <Tag size={itemSize * 0.52}>{th.tema.formas.corchetes ? `[${num}]` : num}</Tag>
              ) : (
                <span style={{ fontFamily: th.fonts.titulos, fontWeight: 300, fontSize: itemSize * 1.5, lineHeight: 0.8, color: sc.accent, minWidth: itemSize * 1.1 }}>{i + 1}</span>
              )}
              <div style={{ display: "flex", flexDirection: "column", gap: itemSize * 0.12, minWidth: 0 }}>
                <span style={{ fontFamily: th.fonts.subtitulos, fontWeight: 400, fontSize: itemSize, lineHeight: 1.14, letterSpacing: "-0.03em", color: sc.ink }}>{it.texto}</span>
                {it.detalle && <span style={{ fontFamily: th.fonts.texto, fontWeight: 400, fontSize: detSize, lineHeight: 1.1, color: sc.inkSec }}>{it.detalle}</span>}
              </div>
            </Reveal>
            <Hair start={at + 0.1} style={{ opacity: i === n - 1 ? 0 : 1 }} />
          </div>
        );
      })}
    </Area>
  );
};

export const CitaTestimonio: React.FC<PropsDe["cita_testimonio"]> = (p) => {
  const th = useTheme();
  const sc = useScene();
  const t = useT();
  const { canvas: c } = th;
  const horiz = c.orient === "horizontal";
  const w = horiz ? c.area.w * 0.86 : c.area.w;
  const size = fitText(p.cita, w, c.area.h * 0.5, { max: th.ts(horiz ? 92 : 100), min: 30, lineHeight: 1.05 });
  const anim = useAnim(0, p.animacion);
  const mark = prog(t, 0, 0.6 * th.motion.dur);
  const quoteSize = size * 2.2;
  return (
    <Area style={{ gap: size * 0.35 }}>
      <div style={{ fontFamily: th.fonts.titulos, fontWeight: 300, fontSize: quoteSize, height: quoteSize * 0.5, lineHeight: 1, color: sc.accent, opacity: mark, transform: `translateY(${(1 - mark) * 20}px)` }}>“</div>
      <div style={{ width: w }}>
        <AnimText text={p.cita} start={0.25} size={size} role="titulos" weight={300} lineHeight={1.05} tracking="-0.03em" anim={anim} />
      </div>
      <Hair start={1.2} style={{ width: w * 0.35, marginTop: size * 0.3 }} />
      <Reveal start={1.4} dy={14} style={{ display: "flex", flexDirection: "column", gap: size * 0.1 }}>
        <span style={{ fontFamily: th.fonts.subtitulos, fontWeight: 500, fontSize: Math.max(28, size * 0.5), color: sc.ink, letterSpacing: "-0.02em" }}>{p.autor}</span>
        {(p.cargo || p.empresa) && (
          <span style={{ fontFamily: th.fonts.etiqueta, fontSize: Math.max(22, size * 0.36), color: sc.accent }}>{bracketed([p.cargo, p.empresa].filter(Boolean).join(" · "), th.tema.formas.corchetes)}</span>
        )}
      </Reveal>
    </Area>
  );
};
