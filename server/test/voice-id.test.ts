// ID de voz pegado a mano y diseños en una subcarpeta. ElevenLabs simulado: sin red ni créditos.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { describeDesigns } from '../../scripts/lib/designs.mjs';
import { createApp } from '../src/app.js';
import { ConfigStore } from '../src/config-store.js';
import { DesignLibrary } from '../src/library.js';
import { realPathSync } from '../src/paths.js';
import { SecretStore } from '../src/secrets.js';
import { elevenLabsVoice } from '../src/video/elevenlabs.js';

const KEY = 'sk_prueba0000000000abcd';
const ID = '21m00Tcm4TlvDq8ikWAM';

type Reply = [number, unknown];
/** `voice` responde a /v1/voices/:id y `tier` a /v1/user/subscription. */
function provider(voice: Reply, tier: Reply = [200, { tier: 'creator' }]) {
  const urls: string[] = [];
  const fake = (async (url: string | URL | Request) => {
    urls.push(String(url));
    const [status, body] = String(url).endsWith('/subscription') ? tier : voice;
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  return { urls, voice: elevenLabsVoice({ fetch: fake, sleep: async () => {} }) };
}
const detail = (code: string, message = `texto con ${KEY}`) => ({ detail: { status: code, code, message } });
const premade = { name: 'Rachel', category: 'premade', sharing: null, is_owner: false };
const shared = { name: 'Voz compartida', category: 'professional', sharing: { status: 'copied' }, is_owner: false };

describe('comprobar un ID de voz', () => {
  it('devuelve el nombre sin consultar el plan si la voz es propia o predefinida', async () => {
    const p = provider([200, premade]);
    await expect(p.voice.lookup!(KEY, ID)).resolves.toEqual({ id: ID, nombre: 'Rachel', aviso: null });
    expect(p.urls).toEqual([`https://api.elevenlabs.io/v1/voices/${ID}`]);
  });

  it.each([
    [404, detail('voice_not_found')],
    [400, detail('voice_does_not_exist')],
    [400, detail('invalid_voice_id')],
  ])('no existe (%i)', async (status, body) => {
    await expect(provider([status, body]).voice.lookup!(KEY, ID)).rejects.toMatchObject({ motivo: 'VOICE_NOT_FOUND' });
  });

  it.each([
    [403, detail('voice_access_denied')],
    [403, detail('subscription_required')],
    [402, detail('paid_plan_required', 'Free users cannot use library voices via the API.')],
  ])('no usable con el plan (%i)', async (status, body) => {
    await expect(provider([status, body]).voice.lookup!(KEY, ID)).rejects.toMatchObject({ motivo: 'VOICE_PLAN' });
  });

  it('voz de la biblioteca: se rechaza en plan gratuito y vale en uno de pago', async () => {
    await expect(provider([200, shared], [200, { tier: 'free' }]).voice.lookup!(KEY, ID)).rejects.toMatchObject({ motivo: 'VOICE_PLAN' });
    await expect(provider([200, shared]).voice.lookup!(KEY, ID)).resolves.toMatchObject({ nombre: 'Voz compartida', aviso: null });
    const unknown = await provider([200, shared], [401, detail('missing_permissions')]).voice.lookup!(KEY, ID);
    expect(unknown.aviso).toContain('plan gratuito');
  });

  it('sin permiso de lectura avisa y deja usarla, sin repetir la clave', async () => {
    const body = detail('missing_permissions', 'The API key is missing the permission voices_read to execute this.');
    const result = await provider([401, body]).voice.lookup!(KEY, ID);
    expect(result.nombre).toBeNull();
    expect(result.aviso).toContain('voices_read');
    expect(result.aviso).not.toContain(KEY);
  });

  it('una clave no válida sí es un error', async () => {
    await expect(provider([401, detail('invalid_api_key')]).voice.lookup!(KEY, ID)).rejects.toThrow('no reconoce la clave');
  });
});

let tmp: string;
let designs: string;
let config: ConfigStore;
let secrets: SecretStore;
let server: http.Server | null = null;

beforeEach(() => {
  tmp = realPathSync(mkdtempSync(path.join(os.tmpdir(), 'studio-voz-')));
  designs = path.join(tmp, 'mios');
  mkdirSync(designs);
  config = new ConfigStore(path.join(tmp, 'config'));
  secrets = new SecretStore(config.dir);
  config.update({ designsDir: designs });
});
afterEach(() => {
  server?.closeAllConnections();
  server?.close();
  server = null;
  rmSync(tmp, { recursive: true, force: true });
});

const design = (...parts: string[]) => {
  const dir = path.join(designs, ...parts);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'diseno.json'), '{}');
};

describe('GET /api/voices/:id', () => {
  async function get(id: string, voice: ReturnType<typeof provider>['voice']) {
    let port = 0;
    const app = createApp({
      config, secrets, token: 't', port: () => port, webDir: tmp, appRoot: path.join(tmp, 'app'), providers: { voice },
    });
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server!.once('listening', resolve));
    port = (server!.address() as { port: number }).port;
    const res = await fetch(`http://127.0.0.1:${port}/api/voices/${encodeURIComponent(id)}`, { headers: { 'x-studio-token': 't' } });
    return [res.status, await res.json()] as const;
  }

  it('valida el formato antes de llamar a ElevenLabs', async () => {
    secrets.set('elevenlabs', KEY);
    const p = provider([200, premade]);
    const [status, body] = await get('../user?x=1', p.voice);
    expect(status).toBe(400);
    expect(body.error.code).toBe('BAD_VOICE');
    expect(p.urls).toEqual([]);
  });
  it('responde con el nombre', async () => {
    secrets.set('elevenlabs', KEY);
    expect(await get(ID, provider([200, premade]).voice)).toEqual([200, { id: ID, nombre: 'Rachel', aviso: null }]);
  });
  it('explica que no existe', async () => {
    secrets.set('elevenlabs', KEY);
    const [status, body] = await get(ID, provider([404, detail('voice_not_found')]).voice);
    expect(status).toBe(422);
    expect(body.error).toMatchObject({ code: 'VOICE_NOT_FOUND', message: expect.stringContaining('no encuentra') });
  });
  it('sin clave lo dice', async () => {
    expect((await get(ID, provider([200, premade]).voice))[0]).toBe(409);
  });
});

describe('diseños en una subcarpeta', () => {
  const list = () => new DesignLibrary(() => designs, [path.join(tmp, 'config')]).list();

  it('disenos/: se muestran, se indica y la terminal los cuenta', async () => {
    design('disenos', 'uno');
    mkdirSync(path.join(designs, 'notas'));
    const result = await list();
    expect(result.designs).toHaveLength(1);
    expect(result.subcarpetas).toEqual([{ nombre: 'disenos', ruta: path.join(designs, 'disenos'), total: 1, enUso: true }]);
    expect(result.hayProyectos).toBe(false);
    expect(describeDesigns(designs)).toBe('1 (en disenos/)');
  });
  it('otra subcarpeta: se ofrece sin usarla sola', async () => {
    design('estilos', 'uno');
    design('estilos', 'dos');
    mkdirSync(path.join(designs, '_proyectos', 'p1'), { recursive: true });
    const result = await list();
    expect(result.designs).toHaveLength(0);
    expect(result.subcarpetas).toMatchObject([{ nombre: 'estilos', total: 2, enUso: false }]);
    expect(result.hayProyectos).toBe(true);
    expect(describeDesigns(designs)).toContain('hay 2 en estilos/');
  });
  it('con diseños propios no se sugiere nada', async () => {
    design('propio');
    design('disenos', 'uno');
    expect((await list()).subcarpetas).toBeUndefined();
    expect(describeDesigns(designs)).toBe(1);
  });
});

describe('ElevenLabs bloquea la conexión', () => {
  const blocked: Reply = [403, detail('ip_not_allowed')];
  const message = 'ElevenLabs bloquea esta conexión. Quita la restricción de IP de la clave o desactiva la VPN';
  it('al comprobar un ID y al listar voces', async () => {
    await expect(provider(blocked).voice.lookup!(KEY, ID)).rejects.toThrow(message);
    await expect(provider(blocked).voice.list(KEY)).rejects.toThrow(message);
    await expect(provider(blocked).voice.check!(KEY)).rejects.toThrow(message);
  });
});
