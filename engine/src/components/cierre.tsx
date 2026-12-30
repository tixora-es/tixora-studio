import React from "react";
import type { PropsDe } from "../spec";
import { prog, useT } from "../kit/anim";
import { fitText } from "../kit/fit";
import { AnimText, useAnim } from "../kit/text";
import { useScene, useTheme } from "../kit/theme";
import { Area, Corner, CtaButton, Hair, Reveal, Sym, Tag } from "../kit/ui";

/** Anillo neutro girando (decorativo; no depende de ningún logo). */
const RaySymbol: React.FC<{ size: number; color: string; start: number }> = ({ size, color, start }) => {
  const t = useT();
  const p = prog(t, start, 0.9);
  return (
    <svg width={size} height={size} viewBox="-50 -50 100 100" style={{ opacity: p, transform: `rotate(${t * 36}deg) scale(${0.85 + 0.15 * p})` }} stroke={color} strokeWidth={5} strokeLinecap="butt">
      <circle r="40" fill="none" strokeDasharray="41.9 20.9" />
    </svg>
  );
};

export const CierreCta: React.FC<PropsDe["cierre_cta"]> = (p) => {
  const th = useTheme();
  const sc = useScene();
  const { canvas: c } = th;
  const horiz = c.orient === "horizontal";
  const anim = useAnim(0);
  const w = horiz ? c.area.w * 0.62 : c.area.w - 28;
  const size = fitText(p.titular, w, c.area.h * (horiz ? 0.4 : 0.26), { max: th.ts(horiz ? 128 : 128), min: 40, lineHeight: 0.92 });
  const btnH = Math.min(th.ts(112), c.area.h * 0.075);
  const stepFs = th.ts(horiz ? 44 : 48);
  const t0 = 0.3 + p.titular.split(/\s+/).length * 0.1;
  const showSym = p.elemento === "simbolo_girando";
  const symSize = Math.min(c.area.h * 0.2, c.area.w * 0.3, 260);
  return (
    <>
      <Area style={{ gap: size * 0.2, ...(showSym && !horiz ? { height: c.area.h - symSize } : {}) }}>
        {p.kicker && <Reveal start={0.05} dy={16}><div style={{ fontFamily: th.fonts.subtitulos, fontWeight: 300, fontSize: Math.max(th.ts(40), size * 0.45), letterSpacing: "-0.03em", color: sc.ink, lineHeight: 1 }}>{p.kicker}</div></Reveal>}
        <div style={{ position: "relative", width: w, padding: `${size * 0.1}px ${size * 0.12}px`, marginLeft: size * 0.04 }}>
          <Reveal start={0.2} dy={0} dur={0.5}><Corner pos="tl" size={size * 0.34} w={Math.max(4, size * 0.06)} style={{ left: -size * 0.1, top: -size * 0.04 }} /></Reveal>
          <AnimText text={p.titular} start={0.2} size={size} destacadas={p.destacadas} anim={anim} lineHeight={0.92} />
          <Reveal start={t0 + 0.3} dy={0} dur={0.5}><Corner pos="br" size={size * 0.34} w={Math.max(4, size * 0.06)} style={{ right: -size * 0.1, bottom: -size * 0.02 }} /></Reveal>
        </div>
        <div style={{ width: horiz ? w : "100%", marginTop: size * 0.12 }}><CtaButton text={p.boton} start={t0 + 0.3} height={btnH} /></div>
        {p.pasos.length > 0 && (
          <div style={{ width: horiz ? w : "100%", display: "flex", flexDirection: "column", marginTop: size * 0.08 }}>
            {p.pasos.map((s, i) => (
              <div key={i}>
                <Hair start={t0 + 0.6 + i * 0.45} />
                <Reveal start={t0 + 0.6 + i * 0.45} dy={16} style={{ display: "flex", alignItems: "center", gap: stepFs * 0.55, minHeight: stepFs * 2.4 }}>
                  <Tag size={stepFs * 0.62}>{th.tema.formas.corchetes ? `[${String(i + 1).padStart(2, "0")}]` : String(i + 1).padStart(2, "0")}</Tag>
                  <span style={{ fontFamily: th.fonts.subtitulos, fontWeight: 300, fontSize: stepFs, letterSpacing: "-0.04em", color: sc.ink, minWidth: 0, lineHeight: 1.15 }}>{s}</span>
                </Reveal>
              </div>
            ))}
          </div>
        )}
        {p.contacto && <Reveal start={t0 + 0.6 + p.pasos.length * 0.45 + 0.2} dy={12}><span style={{ fontFamily: th.fonts.texto, fontWeight: 300, fontSize: th.ts(40), letterSpacing: "-0.04em", color: sc.inkSec }}>{p.contacto}</span></Reveal>}
      </Area>
      {showSym && (
        <div style={{ position: "absolute", top: horiz ? c.area.y + c.area.h / 2 - symSize / 2 : c.area.y + c.area.h - symSize * 0.9, left: horiz ? c.area.x + c.area.w - symSize : c.area.x + c.area.w / 2 - symSize / 2 }}>
          <RaySymbol size={symSize} color={sc.accent} start={t0 + 1.2} />
        </div>
      )}
      {th.tema.formas.simbolos && <Sym ch="+" x={c.area.x + c.area.w - 80} y={c.area.y + 130 * c.u} size={th.ts(90)} start={0.5} />}
    </>
  );
};
