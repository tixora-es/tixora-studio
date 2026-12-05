// Descarga el navegador de render de esta plataforma y empaqueta el motor (así el primer vídeo no espera).
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const { downloadBrowser, bundleEngine } = createRequire(import.meta.url)('@studio-local/engine/node');

console.log('Preparando el motor de render…');
await downloadBrowser();
await bundleEngine();
console.log('Motor de render listo.');
