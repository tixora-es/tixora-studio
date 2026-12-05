// Control de la instancia en marcha: estado en la carpeta del usuario y parada verificada (nunca por PID a ciegas).
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { readJson, writePrivateFile } from './files.js';

export const CONTROL_HEADER = 'x-studio-control';
const STATE_FILE = 'running.json';
export const LOG_FILE = 'servidor.log';

export interface RunState {
  pid: number;
  port: number;
  /** Secreto de esta instancia: solo quien lo tiene (este usuario) puede consultarla o pararla. */
  token: string;
}

export const statePath = (dir: string) => path.join(dir, STATE_FILE);
export const writeState = (dir: string, state: RunState) => writePrivateFile(statePath(dir), `${JSON.stringify(state)}\n`);
export const urlOf = (state: RunState) => `http://127.0.0.1:${state.port}/`;

export function readState(dir: string): RunState | null {
  const raw = readJson(statePath(dir));
  const { pid, port, token } = (raw ?? {}) as Partial<RunState>;
  return Number.isInteger(pid) && pid! > 1 && Number.isInteger(port) && typeof token === 'string' && token
    ? { pid: pid!, port: port!, token }
    : null;
}

/** Borra el estado solo si sigue siendo el de esa instancia. */
export function clearState(dir: string, token: string): void {
  if (readState(dir)?.token === token) rmSync(statePath(dir), { force: true });
}

function call(state: RunState, method: 'GET' | 'POST', route: string): Promise<{ pid?: unknown } | null> {
  return new Promise((resolve) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port: state.port,
        path: `/api/control/${route}`,
        method,
        timeout: 3000,
        agent: false,
        headers: { [CONTROL_HEADER]: state.token, origin: `http://127.0.0.1:${state.port}` },
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += String(chunk).slice(0, 500)));
        res.on('end', () => {
          try {
            resolve(res.statusCode === 200 ? (JSON.parse(body) as { pid?: unknown }) : null);
          } catch {
            resolve(null);
          }
        });
        res.on('error', () => resolve(null));
      },
    );
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(null));
    req.end();
  });
}

/** La instancia en marcha, solo si responde, acepta su secreto y confirma el PID. */
export async function running(dir: string): Promise<RunState | null> {
  const state = readState(dir);
  if (!state) return null;
  return (await call(state, 'GET', 'status'))?.pid === state.pid ? state : null;
}

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

/** Último recurso para una instancia ya verificada que no termina: ella y sus procesos de render. */
function killTree(pid: number): void {
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(pid), '/t', '/f'], { stdio: 'ignore', windowsHide: true });
    return;
  }
  for (const target of [-pid, pid]) {
    try {
      process.kill(target, 'SIGKILL');
      return;
    } catch {
      // no es líder de grupo (arranque en primer plano): se mata solo el proceso
    }
  }
}

export async function stopRunning(dir: string, waitMs = 20_000): Promise<'parada' | 'no-estaba' | 'sin-parar'> {
  const state = await running(dir);
  if (!state) {
    const old = readState(dir);
    // Resto de un cierre brusco. El PID puede ser ya de otro programa: no se toca.
    if (old) clearState(dir, old.token);
    return 'no-estaba';
  }
  await call(state, 'POST', 'stop');
  for (const end = Date.now() + waitMs; Date.now() < end; ) {
    if (!alive(state.pid)) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  if (alive(state.pid)) {
    // Se vuelve a verificar la identidad justo antes de forzar.
    if (!(await running(dir))) return 'sin-parar';
    killTree(state.pid);
  }
  clearState(dir, state.token);
  return 'parada';
}
