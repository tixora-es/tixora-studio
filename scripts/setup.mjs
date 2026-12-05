// Instalación multiplataforma (solo módulos de Node: se ejecuta antes de que exista node_modules).
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 12)) {
  console.error(`Tixora Studio necesita Node 22.12 o superior (tienes ${process.versions.node}).`);
  process.exit(1);
}

function npm(args) {
  // npm_execpath evita depender de la shell (npm.cmd en Windows).
  const cli = process.env.npm_execpath;
  const result = cli
    ? spawnSync(process.execPath, [cli, ...args], { cwd: root, stdio: 'inherit' })
    : spawnSync('npm', args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.status !== 0) {
    console.error(`\nFalló "npm ${args.join(' ')}". Revisa el mensaje anterior.`);
    process.exit(result.status ?? 1);
  }
}

npm(['ci', '--include=dev', '--no-audit', '--no-fund']);
npm(['run', 'build']);
if (process.env.TIXORA_STUDIO_SKIP_BROWSER !== '1') {
  const render = spawnSync(process.execPath, [path.join(root, 'scripts', 'prepare-render.mjs')], { cwd: root, stdio: 'inherit' });
  if (render.status !== 0) {
    console.error('\nNo se ha podido preparar el motor de render (¿hay conexión?). Repite: npm run setup');
    process.exit(render.status ?? 1);
  }
}
console.log('\nInstalación completada. Arranca con: npm start');
