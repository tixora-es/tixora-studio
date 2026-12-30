import { existsSync } from 'node:fs';
// Biblioteca de diseños: `<carpeta>/<id>/diseno.json`. Se lee del disco en cada petición (sin caché ni índice).
import { lstat, readdir, realpath } from 'node:fs/promises';
import path from 'node:path';
import type { DesignList, DesignSummary, NestedDesigns } from './api-types.js';
import { DesignFileError, readDesignFile } from './design-files.js';
import { DESIGN_FILE, loadDesign, type LoadedDesign } from './design.js';
import { checkDesignsDir } from './folders.js';
import { HttpError } from './http-error.js';
import { isInside } from './paths.js';
import { sanitizeSvg, SvgError } from './svg.js';
import { freeDefaultDesign, FREE_DESIGN } from './video/free-design.js';
import { SERIES_TYPES, seriesOptions } from './video/product.js';
import { backgroundClip, isClipDesign, MIN_SHORT_S, MIN_VIDEO_S } from './video/special.js';
import { voxelStyleOf } from './video/voxel-plan.js';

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
async function locate(chosen: string): Promise<{ root: string; folders: string[] }> {
  const designsDir = await realpath(chosen).catch(() => chosen);
  const folders = await designFolders(designsDir);
  if (folders.length === 0) {
    const nested = await realpath(path.join(designsDir, 'disenos')).catch(() => null);
    if (nested && isInside(designsDir, nested)) return { root: nested, folders: await designFolders(nested) };
  }
  return { root: designsDir, folders };
}

/** Subcarpetas directas que contienen diseños. */
async function nestedDesigns(chosen: string, inUse: string): Promise<NestedDesigns[]> {
  const entries = await readdir(chosen, { withFileTypes: true }).catch(() => []);
  const names = entries
    .filter((e) => !/^[._$]/.test(e.name) && (e.isDirectory() || e.isSymbolicLink()))
    .map((e) => e.name)
    .sort()
    .slice(0, MAX_DESIGNS);
  const found: NestedDesigns[] = [];
  for (const nombre of names) {
    const ruta = await realpath(path.join(chosen, nombre)).catch(() => null);
    if (!ruta || !isInside(chosen, ruta)) continue;
    const total = (await designFolders(ruta)).length;
    if (total) found.push({ nombre, ruta, total, enUso: ruta === inUse });
  }
  return found;
}

export function summaryOf(loaded: LoadedDesign): DesignSummary {
  return summary(loaded);
}

/** `presente` es solo informativo: la lectura confinada se hace al generar. */
function clipInfo({ design, dir }: LoadedDesign) {
  const clip = design && backgroundClip(design);
  return clip ? { fondo: { fichero: clip.file, presente: Boolean(dir) && existsSync(path.join(dir!, ...clip.file.split('/'))) } } : {};
}

/** El diseño espera un vídeo de fondo que no está en su carpeta, o uno que pone el usuario. */
function needsBackground(loaded: LoadedDesign): boolean {
  const clip = clipInfo(loaded).fondo;
  const base = loaded.design?.recursos.videoBase as { obligatorio?: unknown } | undefined;
  return (clip !== undefined && !clip.presente) || base?.obligatorio === true;
}

function summary(loaded: LoadedDesign): DesignSummary {
  const { folder, design, errors, samples } = loaded;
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
        ? {
            video: {
              voz: producto.porTipo.video?.voz.admitida === true,
              musica: Boolean(design.audio.musica),
              minS: isClipDesign(design) ? MIN_SHORT_S : MIN_VIDEO_S,
              alfa: !voxelStyleOf(design),
              ...clipInfo(loaded),
              ...(needsBackground(loaded) ? { superposicion: true } : {}),
              ...(design.videoPropio ? { propio: true, voz: false, alfa: false } : {}),
            },
          }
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

const FREE_TEXT = 'La IA propone colores, tipografía y composición según tu encargo. Después puedes guardarlo como diseño.';

/** La opción «diseño libre»: siempre disponible, con los límites del diseño neutro de cada producto. */
export function freeSummary(): DesignSummary {
  const base = summary({ folder: FREE_DESIGN, dir: null, design: freeDefaultDesign('video'), errors: [], samples: [] });
  const carrusel = seriesOptions(freeDefaultDesign('carrusel'), 'carrusel');
  const info = base.info!;
  return {
    ...base,
    info: { ...info, nombre: 'Diseño libre', descripcion: FREE_TEXT, series: { ...info.series, ...(carrusel ? { carrusel } : {}) } },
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
    const chosen = await this.root();
    const { root, folders } = await locate(chosen);
    const designs: DesignSummary[] = [];
    for (const folder of folders) designs.push(summary(await loadDesign(root, folder)));
    const list: DesignList = { designs, libre: freeSummary() };
    if ((await designFolders(chosen)).length === 0) {
      const subcarpetas = await nestedDesigns(chosen, root);
      if (subcarpetas.length) {
        const projects = await readdir(path.join(chosen, '_proyectos')).catch(() => []);
        Object.assign(list, { subcarpetas, hayProyectos: projects.length > 0 });
      }
    }
    return list;
  }

  /** Dónde se crean los diseños nuevos: la carpeta elegida o, si los diseños están en `disenos/`, esa. */
  async designsRoot(): Promise<string> {
    return (await locate(await this.root())).root;
  }

  /** Carpeta real de un diseño del listado (válido o no). */
  async folderDir(folder: string): Promise<{ root: string; dir: string }> {
    const { root, folders } = await locate(await this.root());
    const dir = folders.includes(folder) ? await realpath(path.join(root, folder)).catch(() => null) : null;
    if (!dir || !isInside(root, dir)) throw new HttpError(404, 'NOT_FOUND', 'Diseño no encontrado.');
    return { root, dir };
  }

  /** Fichero de fuentes o marca de un diseño (para la vista previa del editor). */
  async asset(folder: string, relative: unknown): Promise<{ type: string; body: Buffer }> {
    const notFound = new HttpError(404, 'NOT_FOUND', 'Fichero no encontrado.');
    if (typeof relative !== 'string' || !/^(fuentes|marca|muestras)\//.test(relative)) throw notFound;
    const { dir } = await this.folderDir(folder);
    const ext = path.extname(relative).toLowerCase();
    if (ext in IMAGE_TYPES) return this.image(folder, relative);
    const FONTS: Record<string, string> = { '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf' };
    if (!relative.startsWith('fuentes/') || !(ext in FONTS)) throw notFound;
    try {
      return { type: FONTS[ext]!, body: await readDesignFile(dir, relative, 'fuente') };
    } catch (error) {
      if (error instanceof DesignFileError) throw notFound;
      throw error;
    }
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
