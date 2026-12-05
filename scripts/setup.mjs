// Instalación multiplataforma (solo módulos de Node: se ejecuta antes de que exista node_modules).
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { banner, capabilities, info, marks, progressBar } from './lib/ui.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const caps = capabilities();
const { ok, fail } = marks(caps);

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 12)) {
  console.error(`Tixora Studio necesita Node 22.12 o superior (tienes ${process.versions.node}).`);
  process.exit(1);
}

console.log(banner(caps));
const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
console.log(`${info({ version, commands: [['npm start', 'arrancar al terminar'], ['npm stop', 'pararlo']] }, caps)}\n`);

// En Windows no se pueden sustituir ficheros de una aplicación abierta.
const control = path.join(root, 'server', 'dist', 'control.js');
if (existsSync(control) && existsSync(path.join(root, 'node_modules'))) {
  const dist = (file) => import(pathToFileURL(path.join(root, 'server', 'dist', file)).href);
  const [{ running }, { configDir }] = await Promise.all([dist('control.js'), dist('paths.js')]);
  if (await running(configDir())) {
    console.error('Tixora Studio está en marcha. Páralo antes de instalar: npm stop');
    process.exit(1);
  }
}

const logFile = path.join(root, 'logs', 'setup.log');
mkdirSync(path.dirname(logFile), { recursive: true });
writeFileSync(logFile, `Node ${process.versions.node} ${process.platform} ${process.arch}\n`);

/** `npm` sin depender de la shell (npm.cmd en Windows). El nivel de aviso vuelve a «warn» para el registro. */
function npm(...args) {
  const full = [...args, '--loglevel=warn'];
  const cli = process.env.npm_execpath;
  if (cli) return [process.execPath, [cli, ...full]];
  return process.platform === 'win32' ? ['cmd.exe', ['/d', '/s', '/c', 'npm', ...full]] : ['npm', full];
}

function run([command, args], onTick) {
  return new Promise((resolve) => {
    let tail = '';
    const child = spawn(command, args, {
      cwd: root,
      windowsHide: true,
      env: { ...process.env, npm_config_loglevel: 'warn', NO_COLOR: '1', FORCE_COLOR: '0' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const keep = (chunk) => {
      appendFileSync(logFile, chunk);
      tail = (tail + chunk).slice(-4000);
    };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    const timer = onTick && setInterval(onTick, 120);
    const done = (code) => {
      clearInterval(timer);
      resolve({ code, tail });
    };
    child.on('error', (error) => {
      keep(String(error.message));
      done(1);
    });
    child.on('close', done);
  });
}

const steps = [
  ['Dependencias', npm('ci', '--include=dev', '--no-audit', '--no-fund')],
  ['Motor', npm('run', 'build', '-w', 'engine')],
  ['Servidor', npm('run', 'build', '-w', 'server')],
  ['Web', npm('run', 'build', '-w', 'web')],
];
if (process.env.TIXORA_STUDIO_SKIP_BROWSER !== '1') {
  steps.push(['Navegador de render', [process.execPath, [path.join(root, 'scripts', 'prepare-render.mjs')]]]);
}

const frames = caps.unicode ? ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'] : ['|', '/', '-', '\\'];
const line = (text) => process.stdout.write(caps.tty ? `\r\x1b[2K${text}` : `${text}\n`);

for (const [i, [name, command]] of steps.entries()) {
  appendFileSync(logFile, `\n=== ${name} ===\n`);
  const label = `${progressBar(i, steps.length, caps)} ${name}`;
  let frame = 0;
  line(caps.tty ? `  ${label}` : `  Paso ${i + 1}/${steps.length}: ${name}`);
  const { code, tail } = await run(command, caps.tty ? () => line(`${frames[frame++ % frames.length]} ${label}`) : null);
  if (code !== 0) {
    line(`${fail} Ha fallado el paso «${name}».`);
    if (caps.tty) process.stdout.write('\n');
    console.error(`\n${tail.trim().split(/\r?\n/).slice(-15).join('\n')}\n\nRegistro completo: ${logFile}\nPara repetir: npm run setup`);
    process.exit(1);
  }
  if (caps.tty) line(`${ok} ${name}\n`);
}
console.log(`  ${progressBar(steps.length, steps.length, caps)}\n\n${ok} Instalación completada. Arranca con: npm start`);
