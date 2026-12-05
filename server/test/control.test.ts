// Estado, parada verificada y salida de terminal.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { banner, capabilities, info, progressBar } from '../../scripts/lib/ui.mjs';
import { createApp } from '../src/app.js';
import { ConfigStore } from '../src/config-store.js';
import { readState, running, statePath, stopRunning, writeState } from '../src/control.js';
import { SecretStore } from '../src/secrets.js';

let tmp: string;
beforeEach(() => {
  tmp = mkdtempSync(path.join(os.tmpdir(), 'studio-control-'));
});
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

async function serve(stop: () => void) {
  let port = 0;
  const app = createApp({
    config: new ConfigStore(tmp), secrets: new SecretStore(tmp), token: 'sesion', port: () => port,
    webDir: tmp, appRoot: path.join(tmp, 'app'), control: { token: 'secreto-de-control', stop },
  });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as { port: number }).port;
  return { server, port };
}

describe('instancia en marcha', () => {
  it('solo se reconoce con su secreto y su PID', async () => {
    const { server, port } = await serve(() => {});
    try {
      writeState(tmp, { pid: process.pid, port, token: 'secreto-de-control' });
      expect(await running(tmp)).toMatchObject({ port });
      writeState(tmp, { pid: process.pid, port, token: 'otro' });
      expect(await running(tmp)).toBeNull();
      writeState(tmp, { pid: process.pid + 1, port, token: 'secreto-de-control' });
      expect(await running(tmp)).toBeNull();
    } finally {
      server.close();
    }
  });

  it('un PID reciclado no se toca y el estado viejo se borra', async () => {
    const other = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)']);
    const kill = vi.spyOn(process, 'kill');
    try {
      writeState(tmp, { pid: other.pid!, port: 1, token: 'viejo' });
      expect(await stopRunning(tmp)).toBe('no-estaba');
      expect(kill).not.toHaveBeenCalled();
      expect(other.exitCode).toBeNull();
      expect(existsSync(statePath(tmp))).toBe(false);
      expect(readState(tmp)).toBeNull();
    } finally {
      kill.mockRestore();
      other.kill();
    }
  });
});

describe('terminal', () => {
  const plain = { color: false, unicode: false, tty: false };
  it('respeta NO_COLOR y las consolas sin Unicode', () => {
    expect(capabilities({ NO_COLOR: '1' }, 'linux', true).color).toBe(false);
    expect(capabilities({}, 'win32', true).unicode).toBe(false);
    expect(capabilities({ WT_SESSION: 'x' }, 'win32', true).unicode).toBe(true);
    expect(capabilities({ LANG: 'C' }, 'linux', true).unicode).toBe(false);
  });
  it('sin color ni Unicode solo escribe ASCII y letras latinas', () => {
    const data = { version: '1', url: 'http://127.0.0.1:2/', designs: 2, commands: [['npm stop', 'pararlo']] as [string, string][] };
    const text = [banner(plain), progressBar(2, 5, plain), info(data, plain)].join('\n');
    expect(text).not.toMatch(/\x1b|[─-⣿]/);
    expect(text).toContain('npm stop');
    expect(progressBar(5, 5, plain, 5)).toBe('[#####] 5/5');
  });
  it('el dibujo cabe en la terminal y usa truecolor o 16 colores', () => {
    for (const columns of [40, 60, 80, 140]) {
      for (const unicode of [true, false]) {
        const lines = banner({ ...plain, unicode, columns }).split('\n');
        expect(Math.max(...lines.map((l) => l.length))).toBeLessThanOrEqual(columns);
      }
    }
    expect(banner({ ...plain, color: true, truecolor: true })).toContain('\x1b[38;2;');
    expect(banner({ ...plain, color: true })).not.toContain('38;2;');
  });
});
