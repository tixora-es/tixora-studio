import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { APP_ID } from '../src/app.js';
import { ConfigStore } from '../src/config-store.js';
import { checkDesignsDir, listFolders, parsePath } from '../src/folders.js';
import { isOurApp, listenPersistent, PortBusyError } from '../src/listen.js';
import { configDir, isInside } from '../src/paths.js';
import { SecretStore } from '../src/secrets.js';

let tmp: string;
const servers: http.Server[] = [];
beforeEach(() => { tmp = mkdtempSync(path.join(os.tmpdir(), 'studio-st-')); });
afterEach(() => {
  servers.splice(0).forEach((s) => s.close());
  rmSync(tmp, { recursive: true, force: true });
});
const server = () => { const s = http.createServer(); servers.push(s); return s; };

describe('carpeta de configuración', () => {
  it('sigue la convención de cada sistema', () => {
    expect(configDir({ APPDATA: 'C:\\Users\\u\\AppData\\Roaming' }, 'win32', 'C:\\Users\\u')).toBe('C:\\Users\\u\\AppData\\Roaming\\TixoraStudioLocal');
    expect(configDir({}, 'darwin', '/Users/u')).toBe('/Users/u/Library/Application Support/TixoraStudioLocal');
    expect(configDir({}, 'linux', '/home/u')).toBe('/home/u/.config/tixora-studio-local');
    expect(configDir({ XDG_CONFIG_HOME: 'relativa' }, 'linux', '/home/u')).toBe('/home/u/.config/tixora-studio-local');
  });
  it.skipIf(process.platform === 'win32')('usa permisos solo para el propietario', () => {
    const dir = path.join(tmp, 'c');
    new SecretStore(dir).set('openai', 'sk-0123456789abcdef');
    expect(statSync(dir).mode & 0o777).toBe(0o700);
    for (const f of readdirSync(dir)) expect(statSync(path.join(dir, f)).mode & 0o777).toBe(0o600);
  });
  it('las claves persisten entre instancias y sin clave maestra no se descifran', () => {
    new SecretStore(tmp).set('elevenlabs', 'xi-0123456789abcdef');
    expect(new SecretStore(tmp).get('elevenlabs')).toBe('xi-0123456789abcdef');
    rmSync(path.join(tmp, 'master.key'));
    expect(new SecretStore(tmp).get('elevenlabs')).toBeNull();
  });
  it('aparta un config.json corrupto en vez de pisarlo', () => {
    writeFileSync(path.join(tmp, 'config.json'), '{roto');
    expect(new ConfigStore(tmp).read()).toEqual({});
    const aside = readdirSync(tmp).find((f) => f.startsWith('config.json.corrupt-'))!;
    expect(readFileSync(path.join(tmp, aside), 'utf8')).toBe('{roto');
  });
});

describe('puerto', () => {
  it('escucha solo en 127.0.0.1 y reutiliza el puerto', async () => {
    const config = new ConfigStore(tmp);
    const first = server();
    const port = await listenPersistent(first, config);
    expect(first.address()).toMatchObject({ address: '127.0.0.1', port });
    await new Promise((r) => first.close(r));
    expect(await listenPersistent(server(), new ConfigStore(tmp))).toBe(port);
  });
  it('si está ocupado no cambia en silencio; --new-port elige otro', async () => {
    const config = new ConfigStore(tmp);
    const port = await listenPersistent(server(), config);
    await expect(listenPersistent(server(), config)).rejects.toBeInstanceOf(PortBusyError);
    expect(config.read().port).toBe(port);
    expect(await listenPersistent(server(), config, true)).not.toBe(port);
    expect(await isOurApp(1, APP_ID)).toBe(false);
  });
});

describe('rutas', () => {
  it('exige rutas absolutas sin ".."', () => {
    for (const bad of ['', 'relativa', './x', `${tmp}/a/../b`, 'a\0b', 5]) expect(() => parsePath(bad)).toThrow();
    expect(parsePath('~/d', tmp)).toBe(path.join(tmp, 'd'));
  });
  it('isInside no confunde prefijos', () => {
    expect(isInside(path.join(tmp, 'a'), path.join(tmp, 'ab'))).toBe(false);
    expect(isInside(path.join(tmp, 'a'), path.join(tmp, 'a', '..b'))).toBe(true);
  });
  it.skipIf(process.platform === 'win32')('no admite un enlace que apunte a la configuración', async () => {
    const config = path.join(tmp, 'config');
    mkdirSync(config);
    symlinkSync(config, path.join(tmp, 'enlace'));
    await expect(checkDesignsDir(path.join(tmp, 'enlace'), [config])).rejects.toMatchObject({ code: 'FORBIDDEN_FOLDER' });
    await expect(checkDesignsDir(path.join(tmp, 'enlace', 'nueva'), [config], true)).rejects.toMatchObject({ code: 'FORBIDDEN_FOLDER' });
    expect(existsSync(path.join(config, 'nueva'))).toBe(false);
  });
  it('rechaza ficheros y la raíz; el explorador solo lista carpetas visibles', async () => {
    mkdirSync(path.join(tmp, 'uno'));
    mkdirSync(path.join(tmp, '.oculta'));
    writeFileSync(path.join(tmp, 'fichero.txt'), 'x');
    await expect(checkDesignsDir(path.join(tmp, 'fichero.txt'), [])).rejects.toMatchObject({ code: 'NOT_A_FOLDER' });
    await expect(checkDesignsDir(path.parse(tmp).root, [])).rejects.toMatchObject({ code: 'FORBIDDEN_FOLDER' });
    expect((await listFolders(tmp)).folders.map((f) => f.name)).toEqual(['uno']);
  });
});
