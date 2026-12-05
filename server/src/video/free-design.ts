// «Diseño libre»: sin elegir estilo. La IA propone uno como datos al generar y se guarda dentro del proyecto.
import type { Design } from '../design.js';
import { parseLoose } from '../design.js';
import { defaultDraft, draftToRaw, type DraftFormat } from '../design-draft.js';

/** Identificador reservado: ninguna carpeta de la biblioteca puede llamarse así (empieza por «_»). */
export const FREE_DESIGN = '_libre';
/** Carpeta del diseño propuesto dentro de la carpeta del proyecto. */
export const FREE_FOLDER = 'diseno-libre';

export const FREE_FORMAT: Record<'video' | 'historia' | 'carrusel', DraftFormat> = {
  video: '9:16',
  historia: '9:16',
  carrusel: '4:5',
};

/** El diseño neutro que sirve para comprobar límites antes de que la IA proponga nada. */
export function freeDefaultDesign(product: 'video' | 'historia' | 'carrusel'): Design {
  return parseLoose(draftToRaw({ ...defaultDraft(), formato: FREE_FORMAT[product] }, FREE_FOLDER));
}
