import { constants, existsSync } from 'node:fs';
import { access, mkdir, readdir, realpath, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { FolderListing } from './api-types.js';
import { HttpError } from './http-error.js';
import { isInside } from './paths.js';

const MAX_ENTRIES = 500;

/** Valida una ruta escrita por el usuario y la normaliza (admite `~`). */
export function parsePath(input: unknown, home = os.homedir()): string {
  if (typeof input !== 'string' || !input.trim() || input.length > 1024 || input.includes('\0')) {
    throw new HttpError(400, 'INVALID_PATH', 'Escribe la ruta de una carpeta.');
  }
  let value = input.trim();
  if (value === '~') value = home;
  else if (value.startsWith('~/') || value.startsWith('~\\')) value = path.join(home, value.slice(2));
  if (!path.isAbsolute(value)) {
    throw new HttpError(400, 'INVALID_PATH', 'La ruta debe ser completa (absoluta).');
  }
  if (value.split(/[\\/]+/).includes('..')) {
    throw new HttpError(400, 'INVALID_PATH', 'La ruta no puede contener "..".');
  }
  return path.resolve(value);
}

/** Resuelve enlaces del tramo que ya existe; lo que falta se añade tal cual. */
async function resolveExisting(target: string): Promise<string> {
  try {
    return await realpath(target);
  } catch {
    const parent = path.dirname(target);
    return parent === target ? target : path.join(await resolveExisting(parent), path.basename(target));
  }
}

/**
 * Windows: `\\\\servidor\\recurso`, `\\\\localhost\\C$` o `\\\\?\\C:\\` nombran el mismo disco con otra ruta y
 * esquivarían la comparación con las carpetas protegidas, así que se rechazan.
 */
export function assertLocalPath(value: string, platform: NodeJS.Platform = process.platform): void {
  if (platform === 'win32' && /^[\\/]{2}/.test(value)) {
    throw new HttpError(
      400,
      'FORBIDDEN_FOLDER',
      'No se admiten rutas de red ni con prefijo especial (\\\\…). Usa una carpeta con letra de unidad.',
    );
  }
}

function assertAllowed(dir: string, protectedDirs: string[]): void {
  assertLocalPath(dir);
  if (path.dirname(dir) === dir) {
    throw new HttpError(400, 'FORBIDDEN_FOLDER', 'No se puede usar la raíz del disco. Elige una carpeta.');
  }
  if (protectedDirs.some((other) => isInside(other, dir) || isInside(dir, other))) {
    throw new HttpError(
      400,
      'FORBIDDEN_FOLDER',
      'Esa carpeta contiene (o está dentro de) la aplicación o su configuración. Elige una carpeta aparte.',
    );
  }
}

/** Comprueba la carpeta de diseños y devuelve su ruta real. `protectedDirs`: configuración y aplicación. */
export async function checkDesignsDir(input: unknown, protectedDirs: string[], create = false): Promise<string> {
  assertLocalPath(typeof input === 'string' ? input.trim() : '');
  const target = parsePath(input);
  const protectedReal = await Promise.all(protectedDirs.map(resolveExisting));
  assertAllowed(await resolveExisting(target), protectedReal);
  if (create) {
    await mkdir(target, { recursive: true }).catch(() => {
      throw new HttpError(400, 'NOT_WRITABLE', 'No se ha podido crear la carpeta.');
    });
  }
  const info = await stat(target).catch(() => null);
  if (!info) throw new HttpError(404, 'NOT_FOUND', 'La carpeta no existe.');
  if (!info.isDirectory()) throw new HttpError(400, 'NOT_A_FOLDER', 'La ruta no es una carpeta.');
  const real = await realpath(target);
  assertAllowed(real, protectedReal);
  await access(real, constants.R_OK | constants.W_OK).catch(() => {
    throw new HttpError(400, 'NOT_WRITABLE', 'No tienes permiso para leer y escribir en esa carpeta.');
  });
  return real;
}

function driveRoots(): string[] {
  if (process.platform !== 'win32') return ['/'];
  return [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((l) => `${l}:\\`).filter((root) => existsSync(root));
}

/** Explorador de carpetas: solo nombres de directorios, nunca ficheros ni contenidos. */
export async function listFolders(input: unknown): Promise<FolderListing> {
  const dir = input === undefined || input === '' ? os.homedir() : parsePath(input);
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => {
    throw new HttpError(404, 'NOT_FOUND', 'No se puede abrir esa carpeta.');
  });
  const folders: FolderListing['folders'] = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name.startsWith('$')) continue;
    const full = path.join(dir, entry.name);
    const isDir =
      entry.isDirectory() ||
      (entry.isSymbolicLink() && (await stat(full).then((s) => s.isDirectory()).catch(() => false)));
    if (isDir) folders.push({ name: entry.name, path: full });
  }
  folders.sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
  const parent = path.dirname(dir);
  return {
    path: dir,
    parent: parent === dir ? null : parent,
    folders: folders.slice(0, MAX_ENTRIES),
    roots: driveRoots(),
    truncated: folders.length > MAX_ENTRIES,
  };
}
