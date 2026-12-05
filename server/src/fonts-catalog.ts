// Tipografías incluidas con la app (SIL OFL 1.1, con su licencia). El editor las copia a la carpeta del diseño.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface CatalogFont {
  familia: string;
  archivos: { peso: number; file: string }[];
  licencia: string;
}

export const FONT_CATALOG: CatalogFont[] = [
  {
    familia: 'Figtree',
    archivos: [
      { peso: 400, file: 'figtree-latin-400-normal.woff2' },
      { peso: 600, file: 'figtree-latin-600-normal.woff2' },
    ],
    licencia: 'LICENSE-figtree.txt',
  },
  { familia: 'Questrial', archivos: [{ peso: 400, file: 'questrial-latin-400-normal.woff2' }], licencia: 'LICENSE-questrial.txt' },
  { familia: 'Space Mono', archivos: [{ peso: 400, file: 'space-mono-latin-400-normal.woff2' }], licencia: 'LICENSE-space-mono.txt' },
];

export const CATALOG_FAMILIES = FONT_CATALOG.map((f) => f.familia) as [string, ...string[]];

/** `server/assets/fuentes`, tanto desde `src` como desde `dist`. */
export const FONT_ASSETS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'fuentes');

export const catalogFont = (familia: string) => FONT_CATALOG.find((f) => f.familia === familia);
