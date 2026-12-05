import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { ConfigStore } from '../src/config-store.js';
import { SecretStore } from '../src/secrets.js';

const TOKEN = 'token-de-prueba-0123456789';
const KEY = 'sk-prueba-SECRETO-abcdefgh1234';
let tmp: string;
let server: http.Server;
let port: number;

beforeAll(async () => {
  tmp = mkdtempSync(path.join(os.tmpdir(), 'studio-sec-'));
  const webDir = path.join(tmp, 'app', 'web');
  mkdirSync(webDir, { recursive: true });
  writeFileSync(path.join(webDir, 'index.html'), '<meta name="studio-token" content="__STUDIO_TOKEN__">');
  const dir = path.join(tmp, 'config');
  const app = createApp({
    config: new ConfigStore(dir), secrets: new SecretStore(dir), token: TOKEN,
    port: () => port, webDir, appRoot: path.join(tmp, 'app'),
    // Sin `check`: guardar una clave en las pruebas no llama a ningún proveedor.
    providers: { planner: { plan: async () => ({}) } },
  });
  server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  port = (server.address() as { port: number }).port;
});

afterAll(() => {
  server.close();
  rmSync(tmp, { recursive: true, force: true });
});

interface Opts { method?: string; headers?: Record<string, string>; body?: string }
// node:http (no fetch) para poder falsear Host.
function call(url: string, { method = 'GET', headers = {}, body }: Opts = {}) {
  return new Promise<{ status: number; text: string; headers: http.IncomingHttpHeaders }>((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: url, method, headers }, (res) => {
      let text = '';
      res.on('data', (c) => (text += c));
      res.on('end', () => resolve({ status: res.statusCode!, text, headers: res.headers }));
    });
    req.on('error', reject);
    req.end(body);
  });
}
const origin = () => `http://127.0.0.1:${port}`;
const auth = () => ({ 'x-studio-token': TOKEN, origin: origin(), 'content-type': 'application/json' });
const putKey = (headers: Record<string, string>, url = '/api/settings/keys/openai') =>
  call(url, { method: 'PUT', headers, body: JSON.stringify({ key: KEY }) });

describe('Host', () => {
  it.each(['evil.example', 'evil.example:80', '127.0.0.1', '127.0.0.1:1', '127.0.0.1.nip.io'])(
    'rechaza %s en la web (sin filtrar el token) y en la API', async (host) => {
      for (const url of ['/', '/api/health', '/api/settings']) {
        const res = await call(url, { headers: { host, 'x-studio-token': TOKEN } });
        expect(res.status).toBe(403);
        expect(res.text).not.toContain(TOKEN);
      }
    });
  it('admite localhost con el puerto correcto', async () => {
    expect((await call('/', { headers: { host: `localhost:${port}` } })).status).toBe(200);
  });
});

describe('Origin', () => {
  it.each(['http://evil.example', 'null', 'http://127.0.0.1:1', 'https://127.0.0.1'])('rechaza %s aun con token', async (bad) => {
    expect((await putKey({ ...auth(), origin: bad })).status).toBe(403);
  });
  it('exige Origin al modificar', async () => {
    const { origin: _omit, ...headers } = auth();
    expect((await putKey(headers)).status).toBe(403);
  });
  it('rechaza peticiones de otro sitio según Sec-Fetch-Site', async () => {
    const res = await call('/api/settings', { headers: { 'x-studio-token': TOKEN, 'sec-fetch-site': 'cross-site' } });
    expect(res.status).toBe(403);
  });
  it('no envía cabeceras CORS', async () => {
    const res = await call('/api/settings', { method: 'OPTIONS', headers: { origin: 'http://evil.example' } });
    expect(res.status).toBe(403);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('Token', () => {
  it('sin token o con token incorrecto no se lee ni se modifica', async () => {
    for (const token of ['', 'otro', `${TOKEN.slice(0, -1)}x`]) {
      expect((await putKey({ ...auth(), 'x-studio-token': token })).status).toBe(403);
      expect((await call('/api/settings', { headers: { 'x-studio-token': token } })).status).toBe(403);
      expect((await call('/api/folders', { headers: { 'x-studio-token': token } })).status).toBe(403);
    }
  });
  it('no se salta con variantes de mayúsculas de la ruta', async () => {
    for (const url of ['/API/settings', '/Api/Settings', '/api/Settings']) {
      expect((await call(url)).status).toBeGreaterThanOrEqual(400);
    }
  });
  it('la web recibe el token y cabeceras de protección', async () => {
    const res = await call('/');
    expect(res.text).toContain(TOKEN);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
  });
});

describe('Claves', () => {
  it('se guardan cifradas, se devuelven enmascaradas y se pueden borrar', async () => {
    const saved = await putKey(auth());
    expect(saved.status).toBe(200);
    expect(saved.text).not.toContain(KEY);
    expect(JSON.parse(saved.text).keys.openai).toEqual({ configured: true, masked: '••••••••1234' });
    expect(readFileSync(path.join(tmp, 'config', 'secrets.json'), 'utf8')).not.toContain('SECRETO');
    const removed = await call('/api/settings/keys/openai', { method: 'DELETE', headers: auth() });
    expect(JSON.parse(removed.text).keys.openai.configured).toBe(false);
  });
  it('un JSON roto no devuelve su contenido', async () => {
    const res = await call('/api/settings/keys/openai', { method: 'PUT', headers: auth(), body: `{"key": ${KEY}` });
    expect(res.status).toBe(400);
    expect(res.text).not.toContain('sk-');
  });
  it('rechaza claves inválidas y proveedores desconocidos', async () => {
    const bad = await call('/api/settings/keys/openai', { method: 'PUT', headers: auth(), body: '{"key":"con espacios dentro"}' });
    expect(bad.status).toBe(400);
    expect((await putKey(auth(), '/api/settings/keys/__proto__')).status).toBe(404);
  });
});

describe('Carpeta de diseños por API', () => {
  const put = (body: object) => call('/api/settings/designs-dir', { method: 'PUT', headers: auth(), body: JSON.stringify(body) });
  it('rechaza configuración y aplicación, y no crea carpetas dentro', async () => {
    for (const p of [tmp, path.join(tmp, 'config'), path.join(tmp, 'config', 'x'), path.join(tmp, 'app', 'disenos')]) {
      expect((await put({ path: p, create: true })).status).toBe(400);
    }
  });
  it('pide crear si no existe y después guarda', async () => {
    const target = path.join(tmp, 'mis diseños');
    expect((await put({ path: target })).status).toBe(404);
    const res = await put({ path: target, create: true });
    expect(res.status).toBe(200);
    expect(JSON.parse(res.text).designsDirOk).toBe(true);
  });
});

describe('diseños', () => {
  it('exige token para listar y para las imágenes', async () => {
    for (const url of ['/api/designs', '/api/designs/uno/image?path=muestras/a.jpg']) {
      expect((await call(url)).status).toBe(403);
    }
    expect((await call('/api/designs', { headers: { 'x-studio-token': TOKEN } })).status).not.toBe(403);
  });
});
