// Prueba de humo de arranque/estado/parada para CI (solo Node, sin shell). Usa una carpeta de configuración temporal.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = process.env.TIXORA_STUDIO_CONFIG_DIR || mkdtempSync(path.join(os.tmpdir(), 'studio-smoke-'));
const env = { ...process.env, TIXORA_STUDIO_CONFIG_DIR: config, NO_COLOR: '1' };

function script(name, ...args) {
  const result = spawnSync(process.execPath, [path.join(root, 'scripts', `${name}.mjs`), ...args], {
    cwd: root,
    env,
    encoding: 'utf8',
    timeout: 90_000,
    windowsHide: true,
  });
  const out = `${result.stdout}${result.stderr}`;
  console.log(`--- ${name} ${args.join(' ')} (código ${result.status})\n${out}`);
  return { code: result.status, out };
}

function check(condition, message) {
  if (!condition) throw new Error(message);
}

let started = false;
try {
  const start = script('start');
  started = true;
  check(start.code === 0, 'start ha fallado');
  const url = /http:\/\/127\.0\.0\.1:\d+/.exec(start.out)?.[0];
  check(url, 'start no muestra la URL');

  const page = await fetch(url);
  check(page.ok && (await page.text()).includes('<div id="root">'), 'la interfaz no responde');

  const again = script('start');
  check(again.code === 0 && /Ya estaba en marcha/.test(again.out), 'un segundo start debe reconocer la instancia');

  const status = script('status');
  check(status.out.includes(url), 'status no muestra la URL');

  const stop = script('stop');
  started = false;
  check(stop.code === 0 && /parado/.test(stop.out), 'stop ha fallado');

  const after = script('status');
  check(/parado/.test(after.out), 'status debe decir que está parado');
  await fetch(url).then(
    () => check(false, 'el servidor sigue respondiendo tras stop'),
    () => {},
  );
  console.log('Prueba de humo correcta.');
} catch (error) {
  console.error(`FALLO: ${error.message}`);
  if (started) script('stop');
  process.exitCode = 1;
} finally {
  if (!process.env.TIXORA_STUDIO_CONFIG_DIR) rmSync(config, { recursive: true, force: true });
}
