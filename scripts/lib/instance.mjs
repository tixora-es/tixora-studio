// Utilidades comunes de start/stop/status. Requieren la aplicación instalada.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { info } from './ui.mjs';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const main = path.join(root, 'server', 'dist', 'main.js');

export async function load() {
  const web = path.join(root, 'web', 'dist', 'index.html');
  const control = path.join(root, 'server', 'dist', 'control.js');
  if (!existsSync(main) || !existsSync(control) || !existsSync(web)) {
    console.error('La aplicación no está instalada. Ejecuta primero: npm run setup');
    process.exit(1);
  }
  const dist = (file) => import(pathToFileURL(path.join(root, 'server', 'dist', file)).href);
  const [api, paths] = await Promise.all([dist('control.js'), dist('paths.js')]);
  return { ...api, dir: paths.configDir() };
}

export const version = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version;

/** Diseños de la carpeta elegida (con su diseno.json), o null si no hay carpeta. */
function countDesigns(dir) {
  try {
    const { designsDir } = JSON.parse(readFileSync(path.join(dir, 'config.json'), 'utf8'));
    return readdirSync(designsDir).filter((name) => existsSync(path.join(designsDir, name, 'diseno.json'))).length;
  } catch {
    return null;
  }
}

export const runningInfo = (dir, url) =>
  info({
    version,
    url,
    designs: countDesigns(dir),
    commands: [['npm run status', 'ver si está en marcha'], ['npm stop', 'pararlo']],
  });
