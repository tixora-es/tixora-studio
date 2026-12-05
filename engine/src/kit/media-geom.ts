/** Geometría de medios (pura, sin React): encaje en la caja, zoom a zona y parseo de posición. */
export interface Dim { w: number; h: number }
export interface Zona { x: number; y: number; w: number; h: number }
export interface Layout { left: number; top: number; dw: number; dh: number }
export type Ajuste = "cover" | "ancho" | "contener";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** `"50% 0%"` → [0.5, 0]. */
export const parsePos = (pos: string): [number, number] => {
  const m = pos.match(/(-?[\d.]+)%\s+(-?[\d.]+)%/);
  return m ? [clamp(parseFloat(m[1]) / 100, 0, 1), clamp(parseFloat(m[2]) / 100, 0, 1)] : [0.5, 0.5];
};

/**
 * Rectángulo que ocupa la imagen entera dentro de la caja `box`.
 * cover: cubre la caja · ancho: ocupa todo el ancho (capturas largas) · contener: cabe entera.
 * Las zonas normalizadas (0–1) de anotaciones/difuminado se miden sobre este rectángulo (la IMAGEN, no la caja).
 */
export const layoutMedio = (nat: Dim | null, box: Dim, ajuste: Ajuste, pos: [number, number] = [0.5, 0.5]): Layout => {
  const n = nat ?? box;
  const s = ajuste === "cover" ? Math.max(box.w / n.w, box.h / n.h) : ajuste === "ancho" ? box.w / n.w : Math.min(box.w / n.w, box.h / n.h);
  const dw = n.w * s, dh = n.h * s;
  return { left: (box.w - dw) * pos[0], top: (box.h - dh) * pos[1], dw, dh };
};

/**
 * Transformación (origen 0 0 del rectángulo de la imagen) que lleva la zona al centro de la caja con zoom `p` (0–1).
 * `maxZoom` limita el acercamiento. Se mantiene la imagen cubriendo la caja.
 */
export const zoomAZona = (z: Zona, lay: Layout, box: Dim, p: number, maxZoom = 4) => {
  const target = clamp(Math.min(box.w / (z.w * lay.dw), box.h / (z.h * lay.dh)), 1, maxZoom);
  const s = 1 + (target - 1) * p;
  const cx = (z.x + z.w / 2) * lay.dw, cy = (z.y + z.h / 2) * lay.dh;
  let tx = p * (box.w / 2 - lay.left - s * cx);
  let ty = p * (box.h / 2 - lay.top - s * cy);
  if (lay.dw * s >= box.w) tx = clamp(tx, box.w - lay.left - s * lay.dw, -lay.left);
  if (lay.dh * s >= box.h) ty = clamp(ty, box.h - lay.top - s * lay.dh, -lay.top);
  return { s, tx, ty };
};

/** Radio de desenfoque (px locales) que destruye el detalle de la zona: mínimo 20 px y la mitad del lado menor. */
export const radioDesenfoque = (zonaPx: Dim) => clamp(0.5 * Math.min(zonaPx.w, zonaPx.h), 20, 90);
/** Lado de bloque del pixelado: ≤ 4 bloques en el lado menor de la zona, mínimo 14 px. */
export const ladoPixel = (zonaPx: Dim) => Math.max(14, Math.round(Math.min(zonaPx.w, zonaPx.h) / 4));

export interface Rect { x: number; y: number; w: number; h: number }
/**
 * Reparto del área de contenido cuando la escena lleva un medio en «ranura» (marco, recorte, lado a lado):
 * el texto conserva su parte y el medio ocupa la otra. Horizontal → texto a la izquierda; vertical/cuadrado → texto arriba.
 */
export const repartoMedios = (orient: "vertical" | "horizontal" | "cuadrado", a: Rect, gap: number): { texto: Rect; ranura: Rect } => {
  if (orient === "horizontal") {
    const wt = a.w * 0.54;
    return { texto: { x: a.x, y: a.y, w: wt - gap / 2, h: a.h }, ranura: { x: a.x + wt + gap / 2, y: a.y, w: a.w - wt - gap / 2, h: a.h } };
  }
  const ht = a.h * (orient === "vertical" ? 0.42 : 0.4);
  return { texto: { x: a.x, y: a.y, w: a.w, h: ht - gap / 2 }, ranura: { x: a.x, y: a.y + ht + gap / 2, w: a.w, h: a.h - ht - gap / 2 } };
};
