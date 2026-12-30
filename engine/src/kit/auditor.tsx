import React, { useEffect, useState } from "react";
import { continueRender, delayRender, useCurrentFrame, useVideoConfig } from "remotion";
import { cajaCara, type VideoSpec } from "../spec";

/**
 * Verificador de maquetación: mide en el propio Chrome del render las cajas de texto ya pintadas.
 * No pinta nada; escribe en la consola una línea `[auditoria]{…}` por fotograma. Con `modo="fondo"` oculta
 * el texto para poder medir el fondo que tiene detrás.
 */
export const Auditor: React.FC<{ spec: VideoSpec; modo: "medir" | "fondo" }> = ({ spec, modo }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const [handle] = useState(() => delayRender("auditoria", { timeoutInMilliseconds: 30_000 }));
  useEffect(() => {
    if (modo === "fondo") {
      const st = document.createElement("style");
      st.textContent = "*{color:transparent!important;text-shadow:none!important;-webkit-text-stroke-color:transparent!important;caret-color:transparent!important}svg text,svg tspan{fill:transparent!important;stroke:transparent!important}";
      document.head.appendChild(st);
    }
    const id = setTimeout(() => {
      if (modo === "medir") console.log("[auditoria]" + JSON.stringify(medir(spec, frame, width, height)));
      continueRender(handle);
    }, 250);
    return () => clearTimeout(id);
  }, [handle, spec, modo, frame, width, height]);
  return null;
};

interface Caja { x: number; y: number; w: number; h: number }
export interface TextoMedido extends Caja { texto: string; px: number; color: string; sombra: boolean; recortado: number; tapadoPor?: string; grupo: number }

const corta = (a: Caja, b: Caja): Caja | null => {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  const w = Math.min(a.x + a.w, b.x + b.w) - x, h = Math.min(a.y + a.h, b.y + b.h) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
};
const alfa = (color: string) => {
  const m = color.match(/rgba?\(([^)]+)\)/);
  if (!m) return color === "transparent" ? 0 : 1;
  const p = m[1].split(/[ ,/]+/).filter(Boolean);
  return p.length > 3 ? Number(p[3]) : 1;
};
const opacidadDe = (el: Element) => {
  let o = 1;
  for (let e: Element | null = el; e; e = e.parentElement) {
    const s = getComputedStyle(e);
    if (s.visibility === "hidden" || s.display === "none") return 0;
    o *= Number(s.opacity);
  }
  return o;
};
/** ¿`el` pinta algo opaco en ese punto? (los contenedores vacíos a pantalla completa no tapan). */
const pinta = (el: Element) => {
  if (el instanceof SVGElement) return el.tagName.toLowerCase() !== "svg" && opacidadDe(el) > 0.35;
  const s = getComputedStyle(el);
  if (opacidadDe(el) <= 0.35) return false;
  return el.tagName === "CANVAS" || el.tagName === "IMG" || el.tagName === "VIDEO" || alfa(s.backgroundColor) > 0.6 || (parseFloat(s.borderTopWidth) > 2 && alfa(s.borderTopColor) > 0.5);
};
const nombre = (el: Element) => `${el.tagName.toLowerCase()}${el.getAttribute("data-grafico") ? `[${el.getAttribute("data-grafico")}]` : ""}`;

export function medir(spec: VideoSpec, frame: number, W: number, H: number) {
  const style = document.createElement("style");
  style.textContent = "*{pointer-events:auto!important}";
  document.head.appendChild(style);
  const raiz = document.body;
  const lienzo: Caja = { x: 0, y: 0, w: W, h: H };
  const textos: TextoMedido[] = [];
  const grupos: Element[] = [];
  const it = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  for (let n = it.nextNode(); n; n = it.nextNode()) {
    const texto = (n.textContent ?? "").trim();
    const el = n.parentElement;
    if (!texto || !el || el.closest("style,script,noscript")) continue;
    const s = getComputedStyle(el);
    const relleno = el instanceof SVGElement ? s.fill : s.color;
    if (opacidadDe(el) < 0.55 || alfa(relleno) < 0.45) continue;
    const r = document.createRange();
    r.selectNodeContents(n);
    const rects = [...r.getClientRects()].filter((x) => x.width > 1 && x.height > 1);
    if (!rects.length) continue;
    const escala = el instanceof HTMLElement && el.offsetHeight ? el.getBoundingClientRect().height / el.offsetHeight : 1;
    let grupo = grupos.indexOf(el);
    if (grupo < 0) grupo = grupos.push(el) - 1;
    for (const rc of rects) {
      // La caja de línea incluye el interlineado: se queda con la altura de las letras.
      const alto = Math.min(rc.height, parseFloat(s.fontSize) * escala * 0.9);
      const c: Caja = { x: rc.left, y: rc.top + (rc.height - alto) / 2, w: rc.width, h: alto };
      let visible: Caja | null = corta(c, lienzo);
      for (let e = el.parentElement; e && visible; e = e.parentElement) {
        if (getComputedStyle(e).overflow !== "visible") {
          const b = e.getBoundingClientRect();
          visible = corta(visible, { x: b.left, y: b.top, w: b.width, h: b.height });
        }
      }
      if (!visible) continue;
      let tapados = 0;
      let por = "";
      for (const fx of [0.08, 0.3, 0.5, 0.7, 0.92]) {
        const hit = document.elementFromPoint(visible.x + visible.w * fx, visible.y + visible.h / 2);
        if (hit && hit !== el && !el.contains(hit) && !hit.contains(el) && pinta(hit)) {
          tapados++;
          por = nombre(hit);
        }
      }
      textos.push({
        ...visible, texto: texto.slice(0, 60), px: Math.round(parseFloat(s.fontSize) * escala), color: relleno,
        sombra: s.textShadow !== "none" || parseFloat(s.webkitTextStrokeWidth || "0") >= 2,
        recortado: 1 - (visible.w * visible.h) / (c.w * c.h),
        ...(tapados >= 2 ? { tapadoPor: por } : {}),
        grupo,
      });
    }
  }
  const graficos = [...raiz.querySelectorAll("[data-grafico]")]
    .filter((e) => opacidadDe(e) > 0.55)
    .map((e) => {
      const b = e.getBoundingClientRect();
      return { tipo: e.getAttribute("data-grafico")!, x: b.left, y: b.top, w: b.width, h: b.height };
    });
  style.remove();
  const cara = spec.propio ? cajaCara(spec.propio.cara) : null;
  return { frame, textos, graficos, cara };
}
