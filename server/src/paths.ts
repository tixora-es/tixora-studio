import { realpathSync } from 'node:fs';
import { realpath } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export function configDir(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
  home: string = os.homedir(),
): string {
  if (env.TIXORA_STUDIO_CONFIG_DIR) return path.resolve(env.TIXORA_STUDIO_CONFIG_DIR);
  if (platform === 'win32') {
    return path.win32.join(env.APPDATA || path.win32.join(home, 'AppData', 'Roaming'), 'TixoraStudioLocal');
  }
  if (platform === 'darwin') return path.posix.join(home, 'Library', 'Application Support', 'TixoraStudioLocal');
  const xdg = env.XDG_CONFIG_HOME;
  // La especificación XDG ignora rutas relativas.
  return path.posix.join(xdg && path.posix.isAbsolute(xdg) ? xdg : path.posix.join(home, '.config'), 'tixora-studio-local');
}

/** true si `child` es `parent` o está dentro. Rutas ya resueltas (realpath). */
export function isInside(parent: string, child: string): boolean {
  // Windows y macOS no distinguen mayúsculas por defecto.
  const fold = (p: string) => (process.platform === 'linux' ? p : p.toLowerCase());
  const rel = path.relative(fold(parent), fold(child));
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

/**
 * Ruta canónica. Usar SIEMPRE estas dos (nunca `realpathSync` a secas): en Windows la versión JS de
 * `fs.realpathSync` no expande los nombres cortos 8.3 (RUNNER~1) y la nativa sí, así que comparar una con otra
 * hacía que una carpeta propia pareciera «un enlace que sale».
 */
export const realPath = (p: string): Promise<string> => realpath(p);
export const realPathSync = (p: string): string => realpathSync.native(p);
