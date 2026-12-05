// Mensajes de error de los proveedores y limpieza de claves. Sin red ni créditos.
import { createCipheriv, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { ConfigStore } from '../src/config-store.js';
import { cleanKey, SecretStore, wrongProvider } from '../src/secrets.js';
import { elevenLabsVoice } from '../src/video/elevenlabs.js';
import { openAiPlanner } from '../src/video/openai.js';

const KEY = 'sk_prueba0000000000abcd';
const reply = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;
const failure = (status: number, body: unknown) =>
  elevenLabsVoice({ fetch: reply(status, body), sleep: async () => {} })
    .list(KEY)
    .then(() => 'sin error', (e: Error) => e.message);
const detail = (status: string, message = `texto con ${KEY}`) => ({ detail: { status, message } });

describe('motivo del error', () => {
  it.each([
    [401, detail('invalid_api_key'), 'no reconoce la clave'],
    [401, detail('missing_permissions', 'The API key you used is missing the permission voices_read to execute this.'), '«voices_read»'],
    [401, detail('quota_exceeded'), 'saldo o cuota'],
    [401, detail('detected_unusual_activity'), 'actividad inusual'],
    [402, detail('payment_required', 'Free users cannot use library voices via the API.'), 'no permite usar esa voz'],
    [403, detail('voice_not_allowed'), 'no permite usar esa voz'],
    [401, detail('algo_nuevo'), '401, algo_nuevo'],
    [403, null, 'denegado el acceso'],
    [429, { error: { code: 'insufficient_quota', type: 'insufficient_quota' } }, 'saldo o cuota'],
  ])('%i %j', async (status, body, expected) => {
    const message = await failure(status, body);
    expect(message).toContain(expected);
    expect(message).not.toContain(KEY);
  });

  it('OpenAI indica el permiso que falta', async () => {
    const body = { error: { type: 'invalid_request_error', message: 'Missing scopes: model.request.' } };
    await expect(openAiPlanner({ fetch: reply(401, body) }).check!(KEY)).rejects.toThrow('«model.request»');
  });

  it('un código que parece una clave no se muestra', async () => {
    expect(await failure(401, detail(KEY))).not.toContain(KEY);
  });
});

describe('limpieza de la clave pegada', () => {
  it.each([
    `  ${KEY}  `,
    `"${KEY}"`,
    `'${KEY}'`,
    `“${KEY}”`,
    `ELEVENLABS_API_KEY=${KEY}`,
    `ELEVENLABS_API_KEY="${KEY}"`,
    `"ELEVENLABS_API_KEY=${KEY}"`,
    `export OPENAI_API_KEY='${KEY}';`,
    `$env:ELEVENLABS_API_KEY = "${KEY}"`,
    `xi-api-key=${KEY}`,
    `﻿${KEY}\r\n`,
  ])('%s', (pasted) => expect(cleanKey(pasted)).toBe(KEY));
});

describe('casos del selector de voces', () => {
  it('limpia al leer una clave ya guardada con prefijo y comillas', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'studio-old-'));
    try {
      const store = new SecretStore(dir);
      // Reproduce lo que guardaba la versión anterior: se cifra sin limpiar.
      const raw = `ELEVENLABS_API_KEY="${KEY}"`;
      const iv = randomBytes(12);
      store.set('elevenlabs', KEY);
      const cipher = createCipheriv('aes-256-gcm', readFileSync(path.join(dir, 'master.key')), iv);
      const data = Buffer.concat([cipher.update(raw, 'utf8'), cipher.final()]);
      writeFileSync(path.join(dir, 'secrets.json'), JSON.stringify({
        elevenlabs: { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') },
      }));
      expect(store.get('elevenlabs')).toBe(KEY);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('distingue la clave de OpenAI en el campo de ElevenLabs, sin enviarla', async () => {
    expect(wrongProvider('elevenlabs', 'sk-proj-000000000000')).toContain('es de OpenAI');
    expect(wrongProvider('openai', KEY)).toContain('es de ElevenLabs');
    const never = (async () => { throw new Error('no debe haber red'); }) as typeof fetch;
    await expect(elevenLabsVoice({ fetch: never }).list('sk-proj-000000000000')).rejects.toThrow('es de OpenAI');
  });

  it('explica cómo activar voices_read', async () => {
    const body = detail('missing_permissions', 'missing the permission voices_read to execute');
    expect(await failure(401, body)).toContain('Voices: Read');
  });
});

describe('comprobación al guardar', () => {
  let tmp: string;
  let server: http.Server;
  let port = 0;
  let status = 200;
  let secrets: SecretStore;
  const seen: string[] = [];

  beforeAll(async () => {
    tmp = mkdtempSync(path.join(os.tmpdir(), 'studio-keys-'));
    writeFileSync(path.join(tmp, 'index.html'), '');
    const dir = path.join(tmp, 'config');
    secrets = new SecretStore(dir);
    const fakeFetch = (async (url: string | URL | Request) => {
      seen.push(String(url));
      return new Response(JSON.stringify(status === 200 ? {} : detail('invalid_api_key')), { status });
    }) as typeof fetch;
    const app = createApp({
      config: new ConfigStore(dir), secrets, token: 'token-prueba', port: () => port,
      webDir: tmp, appRoot: path.join(tmp, 'app'), providers: { voice: elevenLabsVoice({ fetch: fakeFetch }) },
    });
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    port = (server.address() as { port: number }).port;
  });
  afterAll(() => {
    server.close();
    rmSync(tmp, { recursive: true, force: true });
  });

  const save = async (key: string) => {
    const res = await fetch(`http://127.0.0.1:${port}/api/settings/keys/elevenlabs`, {
      method: 'PUT',
      headers: { 'x-studio-token': 'token-prueba', origin: `http://127.0.0.1:${port}`, 'content-type': 'application/json' },
      body: JSON.stringify({ key }),
    });
    return res.text();
  };

  it('guarda la clave limpia y la prueba solo listando voces', async () => {
    status = 200;
    const text = await save(`ELEVENLABS_API_KEY="${KEY}"`);
    expect(JSON.parse(text).check).toEqual({ ok: true, message: null });
    expect(secrets.get('elevenlabs')).toBe(KEY);
    expect(seen.at(-1)).toMatch(/\/v1\/voices$/);
  });

  it('si el proveedor la rechaza, la guarda y explica el motivo sin devolverla', async () => {
    status = 401;
    const text = await save(KEY);
    expect(JSON.parse(text).check.message).toContain('no reconoce la clave');
    expect(JSON.parse(text).keys.elevenlabs.configured).toBe(true);
    expect(text).not.toContain(KEY);
  });
});
