// Biblioteca de diseños: `<carpeta>/<id>/diseno.json`. Se lee del disco en cada petición (sin caché ni índice).
import { lstat, readdir, realpath } from 'node:fs/promises';
import path from 'node:path';
import type { DesignList, DesignSummary } from './api-types.js';
import { DesignFileError, readDesignFile } from './design-files.js';
import { DESIGN_FILE, loadDesign, type LoadedDesign } from './design.js';
import { checkDesignsDir } from './folders.js';
import { HttpError } from './http-error.js';
import { isInside } from './paths.js';
import { sanitizeSvg, SvgError } from './svg.js';
import { SERIES_TYPES, seriesOptions } from './video/product.js';

const MAX_DESIGNS = 200;
const IMAGE_TYPES: Record<string, string> = {
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

const exists = (file: string) => lstat(file).then(() => true, () => false);

/** Carpetas que parecen un diseño: con diseno.json o con la estructura de uno. */
async function designFolders(root: string): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  const found: string[] = [];
  for (const entry of entries) {
    // `_proyectos` y las carpetas ocultas no son diseños.
    if (/^[._$]/.test(entry.name) || !(entry.isDirectory() || entry.isSymbolicLink())) continue;
    const dir = path.join(root, entry.name);
    const looksLikeDesign =
      (await exists(path.join(dir, DESIGN_FILE))) ||
      ((await exists(path.join(dir, 'fuentes'))) && (await exists(path.join(dir, 'marca'))));
    if (looksLikeDesign) found.push(entry.name);
  }
  return found.sort().slice(0, MAX_DESIGNS);
}

/** La carpeta elegida o, si se descomprimió el ZIP entero en ella, su subcarpeta `disenos`. */
async function locate(designsDir: string): Promise<{ root: string; folders: string[] }> {
  const folders = await designFolders(designsDir);
  if (folders.length === 0) {
    const nested = await realpath(path.join(designsDir, 'disenos')).catch(() => null);
    if (nested && isInside(designsDir, nested)) return { root: nested, folders: await designFolders(nested) };
  }
  return { root: designsDir, folders };
}

function summary({ folder, design, errors, samples }: LoadedDesign): DesignSummary {
  if (!design) return { folder, ok: false, errors, samples };
  const { nombre, descripcion, formato, producto, tema } = design;
  return {
    folder,
    ok: true,
    errors,
    samples,
    info: {
      nombre,
      descripcion,
      ancho: formato.ancho,
      alto: formato.alto,
      tipos: producto.tiposAdmitidos,
      colores: [tema.colores.fondo, tema.colores.texto, tema.colores.acento, tema.colores.acento2],
      ...(producto.tiposAdmitidos.includes('video')
        ? { video: { voz: producto.porTipo.video?.voz.admitida === true, musica: Boolean(design.audio.musica) } }
        : {}),
      series: Object.fromEntries(
        SERIES_TYPES.flatMap((type) => {
          const options = seriesOptions(design, type);
          return options ? [[type, options]] : [];
        }),
      ),
    },
  };
}

export class DesignLibrary {
  constructor(
    private readonly designsDir: () => string | undefined,
    private readonly protectedDirs: string[],
  ) {}

  /** Se revalida en cada uso: la carpeta guardada puede haber cambiado en disco. */
  private async root(): Promise<string> {
    const dir = this.designsDir();
    if (!dir) throw new HttpError(409, 'NO_DESIGNS_DIR', 'Elige primero la carpeta de diseños en Ajustes.');
    return checkDesignsDir(dir, this.protectedDirs);
  }

  /** Carpeta elegida (base de datos), revalidada. */
  chosenDir(): Promise<string> {
    return this.root();
  }

  /** Un diseño por su carpeta, o null si no está en el listado. */
  async load(folder: string): Promise<LoadedDesign | null> {
    const { root, folders } = await locate(await this.root());
    return folders.includes(folder) ? loadDesign(root, folder) : null;
  }

  async list(): Promise<DesignList> {
    const { root, folders } = await locate(await this.root());
    const designs: DesignSummary[] = [];
    for (const folder of folders) designs.push(summary(await loadDesign(root, folder)));
    return { designs };
  }

  /** Imagen de un diseño (muestras y marca). Los SVG salen siempre saneados. */
  async image(folder: string, relative: unknown): Promise<{ type: string; body: Buffer }> {
    const notFound = new HttpError(404, 'NOT_FOUND', 'Imagen no encontrada.');
    const { root, folders } = await locate(await this.root());
    // Solo nombres obtenidos del propio listado: `folder` nunca se usa como ruta libre.
    if (!folders.includes(folder) || typeof relative !== 'string' || !/^(muestras|marca)\//.test(relative)) {
      throw notFound;
    }
    const dir = await realpath(path.join(root, folder)).catch(() => null);
    if (!dir || !isInside(root, dir)) throw notFound;
    try {
      const body = await readDesignFile(dir, relative, 'imagen');
      const type = IMAGE_TYPES[path.extname(relative).toLowerCase()]!;
      return { type, body: type === 'image/svg+xml' ? sanitizeSvg(body) : body };
    } catch (error) {
      if (error instanceof DesignFileError || error instanceof SvgError) throw notFound;
      throw error;
    }
  }
}
