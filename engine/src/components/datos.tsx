import React from "react";
import type { PropsDe } from "../spec";
import { Delta, Digits, Ring, Spark, digitsEm, fmtNum, useTono } from "../kit/data";
import { fitText } from "../kit/fit";
import { prog, useT } from "../kit/anim";
import { Barrido, GReveal, rellenoBarra, useGrafico } from "../kit/graficos";
import { AnimText, useAnim } from "../kit/text";
import { useScene, useTheme } from "../kit/theme";
import { Area, Chip, Disclaimer, Eyebrow, Hair, Reveal } from "../kit/ui";
import { bestInk, withAlpha } from "../kit/color";

export const CifraGigante: React.FC<PropsDe["cifra_gigante"]> = (p) => {
  const th = useTheme();
  const sc = useScene();
  const t = useT();
  const tono = useTono();
  const { canvas: c } = th;
  const g = useGrafico();
  const v = g.lerp(t, 0.35, 1.3 * th.motion.dur, p.desde, p.valor);
  const txt = `${p.prefijo ?? ""}${fmtNum(p.decimales ? v : Math.round(v), p.decimales)}`;
  const finalTxt = `${p.prefijo ?? ""}${fmtNum(p.valor, p.decimales)}`;
  const sufEm = p.sufijo ? 0.38 * (p.sufijo.length + 0.6) : 0;
  const em = digitsEm(finalTxt) + sufEm + 0.1;
  const size = Math.min(th.ts(c.orient === "horizontal" ? 380 : 430), (c.area.w * 0.96) / em);
  const col = tono(p.tono);
  const done = g.animacion === "sin_animacion" || t > 1.8 * th.motion.dur;
  const anim = useAnim(1);
  return (
    <>
      <Area style={{ gap: size * 0.12 }}>
        {p.etiqueta && <Reveal start={0.1} dy={20}><Chip size={th.ts(34)}>{p.etiqueta}</Chip></Reveal>}
        <Barrido t={t} start={0.35} dur={1.3 * th.motion.dur}>
          <div style={{ opacity: g.fade(t, 0.05, 0.5), whiteSpace: "nowrap" }}>
            <Digits text={txt} size={size} color={done && p.tono === "texto" ? sc.ink : col} />
            {p.sufijo && <Digits text={` ${p.sufijo}`} size={size * 0.38} color={sc.accent} style={{ marginLeft: size * 0.02 }} />}
          </div>
        </Barrido>
        {p.texto && (
          <div style={{ width: c.area.w * (c.orient === "horizontal" ? 0.7 : 1) }}>
            <AnimText text={p.texto} start={1.2} size={th.ts(c.orient === "horizontal" ? 52 : 56)} role="subtitulos" weight={400} color={sc.inkSec} lineHeight={1.1} tracking="-0.02em" anim={anim} efectos={false} />
          </div>
        )}
      </Area>
      <Disclaimer show={p.esEjemplo} />
    </>
  );
};

export const AnilloProgreso: React.FC<PropsDe["anillo_progreso"]> = (p) => {
  const th = useTheme();
  const sc = useScene();
  const t = useT();
  const tono = useTono();
  const { canvas: c } = th;
  const row = c.orient === "horizontal";
  const size = Math.min(row ? c.area.h * 0.8 : c.area.w * 0.86, row ? 640 : c.area.h * 0.55, 760);
  const g = useGrafico();
  const pr = g.p(t, 0.3, 1.4 * th.motion.dur);
  const val = p.desde + (p.valor - p.desde) * pr;
  const num = `${Math.round(val)}${p.sufijo}`;
  const animB = useAnim(1);
  const track = withAlpha(sc.ink, 0.1);
  const ring = (
    <Ring size={size} stroke={size * 0.075} value={val / 100} color={tono(p.tono)} track={track}>
      <Digits text={num} size={size * 0.27} />
      {p.etiqueta && <span style={{ fontFamily: th.fonts.etiqueta, fontSize: th.ts(30), color: sc.inkSec, marginTop: size * 0.03, textTransform: "uppercase" }}>{p.etiqueta}</span>}
    </Ring>
  );
  return (
    <>
      <Area style={{ flexDirection: row ? "row" : "column", alignItems: "center", justifyContent: "center", gap: size * 0.1 }}>
        <Barrido t={t} start={0.3} dur={1.4 * th.motion.dur}><div style={{ opacity: g.fade(t, 0, 0.5) }}>{ring}</div></Barrido>
        {p.texto && (
          <div style={{ width: row ? c.area.w - size - size * 0.2 : c.area.w, textAlign: row ? "left" : "center" }}>
            <AnimText text={p.texto} start={1} size={th.ts(row ? 60 : 56)} role="subtitulos" weight={400} lineHeight={1.1} tracking="-0.02em" align={row ? "left" : "center"} anim={animB} efectos={false} />
          </div>
        )}
      </Area>
      <Disclaimer show={p.esEjemplo} />
    </>
  );
};

export const BarrasAntesDespues: React.FC<PropsDe["barras_antes_despues"]> = (p) => {
  const th = useTheme();
  const sc = useScene();
  const t = useT();
  const { canvas: c } = th;
  const col = th.tema.colores;
  const mejora = p.mejorSiBaja ? p.despues.valor < p.antes.valor : p.despues.valor > p.antes.valor;
  const max = Math.max(p.antes.valor, p.despues.valor, 1e-9);
  const g = useGrafico();
  const v = g.lerp(t, 1.3, 0.9 * th.motion.dur, p.antes.valor, p.despues.valor);
  const numTxt = fmtNum(Math.round(v));
  const horiz = c.orient === "horizontal";
  const em = digitsEm(numTxt + " " + p.unidad) + 0.3;
  const size = Math.min(th.ts(horiz ? 300 : 380), (c.area.w * 0.9) / em, c.area.h * 0.3);
  const barH = Math.min(th.ts(64), c.area.h * 0.06) * (g.estilo === "solido" ? 1.4 : g.estilo === "contorno" ? 1.15 : 1);
  const barR = g.estilo === "solido" ? barH / 2 : Math.min(th.radius, barH / 2);
  const labelW = th.ts(horiz ? 220 : 210);
  const trackW = c.area.w - labelW - th.ts(190);
  const bar = (label: string, val: number, txt: string | undefined, at: number, color: string, delay: number) => (
    <div style={{ display: "flex", alignItems: "center", gap: th.ts(24) }}>
      <Reveal start={at} dy={10} style={{ width: labelW, fontFamily: th.fonts.etiqueta, fontSize: th.ts(30), color: sc.accent, textTransform: "uppercase", flex: "none" }}>{label}</Reveal>
      <div style={{ width: trackW, height: barH, background: g.estilo === "contorno" ? "transparent" : withAlpha(sc.ink, g.estilo === "solido" ? 0.16 : 0.08), border: g.estilo === "contorno" ? `2px dashed ${withAlpha(sc.ink, 0.3)}` : undefined, boxSizing: "border-box", flex: "none", borderRadius: barR }}>
        <div style={{ width: `${(val / max) * 100 * g.p(t, delay, 0.9 * th.motion.dur)}%`, height: "100%", borderRadius: barR, ...rellenoBarra(g, color) }} />
      </div>
      <span style={{ fontFamily: th.fonts.etiqueta, fontSize: th.ts(36), color: sc.ink, opacity: g.fade(t, delay + 0.6, 0.4), whiteSpace: "nowrap", ...((txt?.length ?? 0) > 8 ? { whiteSpace: "normal", width: th.ts(166), fontSize: th.ts(26), lineHeight: 1.1 } : {}) }}>{txt ?? `${fmtNum(val)}${p.unidad ? " " + p.unidad : ""}`}</span>
    </div>
  );
  return (
    <>
      <Area style={{ gap: th.ts(36) }}>
        {p.titulo && <Eyebrow label={p.titulo} start={0.1} />}
        {p.etiqueta && <Reveal start={0.2} dy={20}><Chip size={th.ts(32)}>{p.etiqueta}</Chip></Reveal>}
        <div style={{ whiteSpace: "nowrap", opacity: g.fade(t, 0.05, 0.5) }}>
          <Digits text={numTxt} size={size} color={g.animacion === "sin_animacion" || t > 2.3 * th.motion.dur ? (mejora ? col.bueno : col.malo) : sc.ink} />
          {p.unidad && <Digits text={` ${p.unidad}`} size={size * 0.34} color={sc.accent} />}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: th.ts(32), marginTop: th.ts(20) }}>
          {bar(p.antes.etiqueta, p.antes.valor, p.antes.texto, 0.4, col.aviso, 0.5)}
          {bar(p.despues.etiqueta, p.despues.valor, p.despues.texto, 1.1, mejora ? col.bueno : col.malo, 1.3)}
        </div>
      </Area>
      <Disclaimer show={p.esEjemplo} />
    </>
  );
};

export const KpiDelta: React.FC<PropsDe["kpi_delta"]> = (p) => {
  const th = useTheme();
  const sc = useScene();
  const t = useT();
  const { canvas: c } = th;
  const col = th.tema.colores;
  const up = p.delta >= 0;
  const bueno = p.sentido === "sube_bueno" ? up : !up;
  const dcol = bueno ? col.bueno : col.malo;
  const g = useGrafico();
  const v = g.lerp(t, 0.3, 1.2 * th.motion.dur, 0, p.valor);
  const txt = `${p.prefijo ?? ""}${fmtNum(v, p.decimales)}`;
  const em = digitsEm(`${p.prefijo ?? ""}${fmtNum(p.valor, p.decimales)}`) + (p.sufijo ? 0.45 : 0.05);
  const size = Math.min(th.ts(360), (c.area.w * 0.94) / em);
  const horiz = c.orient === "horizontal" && !!p.tendencia;
  const sparkW = horiz ? c.area.w * 0.4 : Math.min(c.area.w * 0.8, 900);
  const sparkEl = p.tendencia && <Spark w={sparkW} h={horiz ? c.area.h * 0.4 : Math.min(c.area.h * 0.18, 200)} data={p.tendencia} p={g.p(t, 1.6, 1.2 * th.motion.dur)} color={dcol} sw={th.ts(7)} />;
  return (
    <>
      <Area style={{ flexDirection: horiz ? "row" : "column", alignItems: horiz ? "center" : "stretch", justifyContent: horiz ? "space-between" : "center" }}>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: size * 0.14 }}>
        <Reveal start={0.1} dy={16}><Chip size={th.ts(34)}>{p.etiqueta}</Chip></Reveal>
        <div style={{ whiteSpace: "nowrap", opacity: g.fade(t, 0.05, 0.5) }}>
          <Digits text={txt} size={size} />
          {p.sufijo && <Digits text={` ${p.sufijo}`} size={size * 0.36} color={sc.accent} />}
        </div>
        <Reveal start={1.3} dy={14} style={{ display: "flex", alignItems: "center", gap: th.ts(28) }}>
          <Delta up={up} color={dcol} size={th.ts(52)} label={`${up ? "+" : ""}${fmtNum(p.delta, Number.isInteger(p.delta) ? 0 : 1)}%`} />
          {p.deltaTexto && <span style={{ fontFamily: th.fonts.texto, fontSize: th.ts(40), color: sc.inkSec }}>{p.deltaTexto}</span>}
        </Reveal>
        {p.tendencia && !horiz && <div style={{ marginTop: size * 0.1 }}>{sparkEl}</div>}
      </div>
      {horiz && sparkEl}
      </Area>
      <Disclaimer show={p.esEjemplo} />
    </>
  );
};

export const TablaAnimada: React.FC<PropsDe["tabla_animada"]> = (p) => {
  const th = useTheme();
  const sc = useScene();
  const t = useT();
  const { canvas: c } = th;
  const animT = useAnim(0);
  const nCol = p.columnas.length;
  const nRow = p.filas.length;
  const titleSize = p.titulo ? fitText(p.titulo, c.area.w, c.area.h * 0.14, { max: th.ts(76), min: 30, lineHeight: 1 }) : 0;
  const titleH = p.titulo ? titleSize * 1.15 * Math.ceil((p.titulo.length * titleSize * 0.5) / c.area.w) + titleSize * 0.5 : 0;
  const rowH = Math.min(th.ts(112), (c.area.h * 0.9 - titleH) / (nRow + 1));
  const all = [p.columnas, ...p.filas];
  const maxLen = p.columnas.map((_, ci) => Math.max(...all.map((r) => r[ci].length), 4));
  const wSum = maxLen.reduce((a, b) => a + b + 4, 0);
  const colWs = maxLen.map((l) => (c.area.w * (l + 4)) / wSum);
  const fs = Math.min(th.ts(46), rowH * 0.42, ...colWs.map((w, ci) => (w * 0.92) / (maxLen[ci] * 0.53)));
  const col = (ci: number) => ({ width: colWs[ci], flex: "none" as const, paddingRight: fs * 0.4, boxSizing: "border-box" as const, whiteSpace: "nowrap" as const, overflow: "hidden" as const, textOverflow: "ellipsis" as const });
  const g = useGrafico();
  const acento = th.tema.colores.acento;
  const bw = th.tema.formas.bordePx;
  const solido = g.estilo === "solido", contorno = g.estilo === "contorno", degradado = g.estilo === "degradado";
  const cabeceraRelleno = solido || degradado;
  const cabFondo = degradado ? g.gradiente(acento) : acento;
  const cabInk = bestInk(degradado ? g.par(acento)[0] : acento, ["#111111", "#ffffff"]);
  const linea = contorno ? Math.max(2, bw) : bw > 0 ? 2 : 0;
  return (
    <>
      <Area style={{ gap: 0 }}>
        {p.titulo && <div style={{ marginBottom: titleSize * 0.4 }}><AnimText text={p.titulo} start={0.1} size={titleSize} anim={animT} /></div>}
        <GReveal start={0.3} dy={10} style={{ display: "flex", height: rowH, alignItems: "center", borderBottom: !cabeceraRelleno && bw > 0 ? `${bw}px solid ${sc.ink}` : undefined, border: contorno ? `${linea}px solid ${sc.ink}` : undefined, background: cabeceraRelleno ? cabFondo : undefined, padding: cabeceraRelleno || contorno ? `0 ${fs * 0.3}px` : 0, boxSizing: "border-box", borderRadius: cabeceraRelleno || contorno ? Math.min(th.radius, 24) : 0 }}>
          {p.columnas.map((h, i) => <span key={i} style={{ ...col(i), fontFamily: th.fonts.etiqueta, fontSize: fs * 0.78, color: cabeceraRelleno ? cabInk : sc.accent, textTransform: "uppercase" }}>{h}</span>)}
        </GReveal>
        {p.filas.map((f, ri) => {
          const at = 0.7 + ri * 0.35 * th.motion.dur;
          const hl = p.resaltarFila === ri;
          const k = g.fade(t, at, 0.5 * th.motion.dur);
          const zebra = solido && ri % 2 === 0 ? withAlpha(sc.ink, 0.07) : "transparent";
          return (
            <GReveal key={ri} start={at} dy={16} style={{ display: "flex", height: rowH, alignItems: "center", borderBottom: linea ? `${linea}px solid ${contorno ? sc.ink : sc.line}` : undefined, borderLeft: contorno ? `${linea}px solid ${sc.ink}` : undefined, borderRight: contorno ? `${linea}px solid ${sc.ink}` : undefined, boxSizing: "border-box", background: hl ? th.tema.colores.acento2 : zebra, padding: hl || solido || contorno ? `0 ${fs * 0.3}px` : 0, margin: hl && !solido && !contorno ? `0 -${fs * 0.3}px` : 0, borderRadius: Math.min(th.radius, 24) }}>
              {f.map((cell, ci) => <span key={ci} style={{ ...col(ci), fontFamily: ci === 0 ? th.fonts.subtitulos : th.fonts.texto, fontWeight: ci === 0 ? 500 : 400, fontSize: fs, color: hl ? bestInk(th.tema.colores.acento2, ["#111111", "#ffffff"]) : sc.ink, opacity: k }}>{cell}</span>)}
            </GReveal>
          );
        })}
      </Area>
      <Disclaimer show={p.esEjemplo} />
    </>
  );
};
