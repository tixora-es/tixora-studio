// Qué admite un diseño para cada producto de serie, según su bloque `producto`.
import type { Design } from '../design.js';

export const SERIES_TYPES = ['historia', 'carrusel'] as const;
export type SeriesType = (typeof SERIES_TYPES)[number];
export type PieceKind = 'imagen' | 'animacion';
export const MIN_CLIP_S = 3;
export const MAX_CLIP_S = 60;

export interface SeriesOptions {
  min: number;
  max: number;
  /** `mixto`: la IA decide pieza a pieza entre imagen y clip. */
  formatos: (PieceKind | 'mixto')[];
  /** Duración sugerida de cada clip. */
  duracionS: number;
  ancho: number;
  alto: number;
  voz: boolean;
  musica: boolean;
  /** El diseño numera sus series. */
  numeracion: boolean;
}

export function seriesOptions(design: Design, type: SeriesType): SeriesOptions | null {
  const { producto } = design;
  const info = producto.tiposAdmitidos.includes(type) ? producto.porTipo[type] : undefined;
  if (!info) return null;
  const formatos: SeriesOptions['formatos'] = [];
  if (info.pieza.admite.includes('animacion') && info.salida.includes('mp4')) formatos.push('animacion');
  if (info.pieza.admite.includes('imagen') && info.salida.includes('png')) formatos.push('imagen');
  if (!formatos.length) return null;
  if (formatos.length === 2) formatos.push('mixto');
  const clips = formatos.includes('animacion');
  const max = info.piezas.max;
  // Un carrusel puede ser de 2 a 10 piezas aunque el diseño pida más; un número fijo (min = max) se respeta.
  const min = type === 'carrusel' && info.piezas.min < max ? Math.min(2, max) : Math.min(info.piezas.min, max);
  return {
    min,
    max,
    formatos,
    duracionS: Math.round(Math.min(MAX_CLIP_S, Math.max(MIN_CLIP_S, info.pieza.duracionS ?? 8))),
    ancho: info.pieza.ancho,
    alto: info.pieza.alto,
    // Voz opcional (apagada por defecto) en las historias con clips; los carruseles no tienen audio.
    voz: type === 'historia' && clips,
    musica: type === 'historia' && clips && Boolean(design.audio.musica),
    numeracion: type === 'carrusel' || Boolean(info.continuidad?.mecanismos.some((m) => m.id.startsWith('numeracion'))),
  };
}

export type Role = 'portada' | 'intermedia' | 'cierre' | null;

/** Carrusel: portada, intermedias y cierre. Historias: solo si el diseño no define más rol que la portada. */
export function pieceRole(design: Design, type: SeriesType, n: number, total: number): Role {
  const declared = design.producto.porTipo[type]?.roles.map((r) => r.id) ?? [];
  if (declared.length === 1 && declared[0] === 'portada') return 'portada';
  if (type !== 'carrusel') return null;
  if (n === 1) return 'portada';
  return n === total ? 'cierre' : 'intermedia';
}
