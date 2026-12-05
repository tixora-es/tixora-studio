// Arranca en segundo plano y devuelve la consola. `--foreground` lo deja en primer plano.
import { spawn } from 'node:child_process';
import { closeSync, mkdirSync, openSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { load, main, root, runningInfo } from './lib/instance.mjs';
import { banner, marks } from './lib/ui.mjs';

const args = process.argv.slice(2);
const { dir, running, statePath, urlOf, LOG_FILE } = await load();
// Remotion localiza su navegador a partir del directorio de trabajo.
process.chdir(root);

if (args.includes('--foreground')) {
  const { run } = await import(pathToFileURL(main).href);
  await run(args);
} else {
  console.log(banner());
  const current = await running(dir);
  if (current) {
    console.log(`Ya estaba en marcha.\n\n${runningInfo(dir, urlOf(current))}\n`);
  } else {
    await start();
  }
}

async function start() {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  rmSync(statePath(dir), { force: true });
  const logFile = path.join(dir, LOG_FILE);
  const log = openSync(logFile, 'w', 0o600);
  // Windows: un lanzador sin consola crea el servidor con una consola oculta, que heredan los procesos de render
  // (así no aparecen ventanas). En macOS y Linux el servidor queda como líder de su grupo de procesos.
  const entry = process.platform === 'win32' ? path.join(root, 'scripts', 'daemon.mjs') : main;
  const child = spawn(process.execPath, [entry, ...args], {
    cwd: root,
    detached: true,
    windowsHide: true,
    stdio: ['ignore', log, log],
  });
  closeSync(log);
  let exited = false;
  child.on('exit', () => (exited = true));
  child.on('error', () => (exited = true));
  child.unref();

  for (const end = Date.now() + 30_000; Date.now() < end && !exited; ) {
    const state = await running(dir);
    if (state) return console.log(`${runningInfo(dir, urlOf(state))}\n`);
    await new Promise((r) => setTimeout(r, 200));
  }
  const tail = readFileSync(logFile, 'utf8').trim().split(/\r?\n/).slice(-8).join('\n');
  console.error(`${marks().fail} No se ha podido arrancar.\n\n${tail}\n\nRegistro: ${logFile}`);
  process.exitCode = 1;
}
