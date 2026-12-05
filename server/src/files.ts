import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/** Carpeta privada del usuario. En Windows los permisos POSIX no aplican: protege la ACL de %APPDATA%. */
export function ensurePrivateDir(dir: string): void {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (process.platform !== 'win32') chmodSync(dir, 0o700);
}

/** Escritura atómica (temporal + rename) con permisos solo para el propietario. */
export function writePrivateFile(file: string, data: string | Buffer): void {
  ensurePrivateDir(path.dirname(file));
  const tmp = `${file}.${randomBytes(6).toString('hex')}.tmp`;
  try {
    writeFileSync(tmp, data, { mode: 0o600, flag: 'wx' });
    renameSync(tmp, file);
  } finally {
    rmSync(tmp, { force: true });
  }
}

/** Lee un JSON; si está corrupto lo aparta (no se pisa en silencio) y devuelve null. */
export function readJson(file: string): Record<string, unknown> | null {
  if (!existsSync(file)) return null;
  const raw = readFileSync(file, 'utf8');
  try {
    const value: unknown = JSON.parse(raw);
    if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch {
    // se trata abajo
  }
  const aside = `${file}.corrupt-${Date.now()}`;
  renameSync(file, aside);
  console.warn(`Aviso: ${file} no era válido; se ha guardado como ${aside}.`);
  return null;
}
