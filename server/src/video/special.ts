// Qué diseños piden un tratamiento especial. Se decide solo con datos del diseno.json.
import type { Design } from '../design.js';

export const MIN_VIDEO_S = 8;
export const MIN_SHORT_S = 3;

/** Carrusel panorámico: sus diapositivas son ventanas de un único lienzo. */
export const isPanorama = (design: Design) =>
  design.producto.porTipo.carrusel?.continuidad?.mecanismos.some((m) => m.id === 'panorama-partido') === true;

/** Clips sueltos de curso: vídeo horizontal que no admite voz. */
export const isClipDesign = (design: Design) =>
  design.formato.ancho > design.formato.alto && design.producto.porTipo.video !== undefined && !design.producto.porTipo.video.voz.admitida;

/** Vídeo pre-renderizado que el usuario puede poner en la carpeta del diseño (`recursos.clipFondo`). */
export function backgroundClip(design: Design): { file: string; durationS?: number } | null {
  const clip = design.recursos.clipFondo as { src?: unknown; srcOpcional?: unknown; duracionS?: unknown } | undefined;
  const file = clip?.srcOpcional ?? clip?.src;
  if (typeof file !== 'string') return null;
  const d = clip!.duracionS;
  return { file, durationS: typeof d === 'number' && d >= 0.5 && d <= 600 ? d : undefined };
}
