// Única puerta de lectura de ficheros de un diseño: rutas relativas, confinadas con realpath.
import { readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { isInside } from './paths.js';

export const KINDS = {
  fuente: { ext: ['.woff2', '.woff', '.ttf', '.otf'], max: 5 * 1024 * 1024 },
  audio: { ext: ['.wav', '.mp3', '.m4a', '.ogg'], max: 50 * 1024 * 1024 },
  imagen: { ext: ['.svg', '.png', '.jpg', '.jpeg', '.webp'], max: 10 * 1024 * 1024 },
  video: { ext: ['.mp4', '.webm'], max: 300 * 1024 * 1024 },
  datos: { ext: ['.json'], max: 512 * 1024 },
} as const;
export type FileKind = keyof typeof KINDS;

export class DesignFileError extends Error {
  constructor(message: string, readonly missing = false) {
    super(message);
  }
}

/** Motivo por el que una ruta de diseno.json no es admisible como texto, o null. */
export function relativePathError(value: string): string | null {
  if (!value || value.length > 300) return 'ruta vacía o demasiado larga';
  if (/[\u0000-\u001f]/.test(value)) return 'la ruta tiene caracteres de control';
  // `:` cubre URLs (http:, data:, file:), unidades de Windows y flujos alternativos NTFS.
  if (value.includes('\\') || value.includes(':')) return 'usa una ruta relativa con "/"';
  if (path.posix.isAbsolute(value)) return 'la ruta debe ser relativa a la carpeta del diseño';
  if (value.split('/').some((s) => s === '' || s === '.' || s === '..')) return 'la ruta no puede contener "." ni ".."';
  return null;
}

/** Devuelve la ruta real de un fichero regular que está dentro de `dir` (ya resuelta con realpath). */
export async function resolveDesignFile(dir: string, relative: string, kind: FileKind): Promise<string> {
  const invalid = relativePathError(relative);
  if (invalid) throw new DesignFileError(invalid);
  const { ext, max } = KINDS[kind];
  if (!(ext as readonly string[]).includes(path.extname(relative).toLowerCase())) {
    throw new DesignFileError(`tipo de fichero no admitido (se admite ${ext.join(', ')})`);
  }
  const real = await realpath(path.join(dir, ...relative.split('/'))).catch(() => {
    throw new DesignFileError('el fichero no existe', true);
  });
  if (!isInside(dir, real)) throw new DesignFileError('el fichero sale de la carpeta del diseño (enlace)');
  const info = await stat(real);
  if (!info.isFile()) throw new DesignFileError('no es un fichero');
  if (info.size > max) throw new DesignFileError(`el fichero supera ${max / 1024} KB`);
  return real;
}

export async function readDesignFile(dir: string, relative: string, kind: FileKind): Promise<Buffer> {
  return readFile(await resolveDesignFile(dir, relative, kind));
}
