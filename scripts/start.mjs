// Arranque: un único proceso que sirve la API y la web.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const main = path.join(root, 'server', 'dist', 'main.js');
const web = path.join(root, 'web', 'dist', 'index.html');

if (!existsSync(main) || !existsSync(web)) {
  console.error('La aplicación no está instalada. Ejecuta primero: npm run setup');
  process.exit(1);
}
// Remotion localiza su navegador a partir del directorio de trabajo.
process.chdir(root);
const { run } = await import(pathToFileURL(main).href);
await run(process.argv.slice(2));
