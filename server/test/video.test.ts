// Pipeline con proveedores simulados: sin red ni créditos. Fixtures sintéticos en carpeta temporal.
import { realPathSync } from '../src/paths.js';
import { areaContenido, bandaSubtitulos, parseSpecOrThrow, type VideoSpec } from '@studio-local/engine/spec';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { ConfigStore } from '../src/config-store.js';
import { loadDesign } from '../src/design.js';
import { SecretStore } from '../src/secrets.js';
import { assembleSpec, duckingEnvelope } from '../src/video/assemble.js';
import { charsToWords, elevenLabsVoice } from '../src/video/elevenlabs.js';
import { openAiPlanner } from '../src/video/openai.js';
import { parsePlan, planJsonSchema, type PlanContext } from '../src/video/plan.js';
import { engineRenderer } from '../src/video/renderer.js';
import type { VideoService } from '../src/video/service.js';
import type { Planner, Renderer, VoiceProvider, Word } from '../src/video/types.js';

const TOKEN = 'token-de-prueba-0123456789';
const OPENAI_KEY = 'sk-prueba-openai-0000000000';
const VOICE_KEY = 'prueba-voz-0000000000';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

const PLAN = {
  titulo: 'Prueba',
  escenas: [
    { componente: 'titular', props: { texto: 'Hola mundo', etiqueta: null }, narracion: 'uno dos tres cuatro', duracionS: 4 },
    { componente: 'lista_numerada', props: { items: [{ texto: 'Primero' }] }, narracion: 'cinco seis siete ocho', duracionS: 4 },
  ],
  cierre: { titular: 'Hablemos', boton: 'Saber más' },
};
const NARRATION = 'uno dos tres cuatro cinco seis siete ocho';
const words = (text: string): Word[] => text.split(' ').map((palabra, i) => ({ palabra, inicio: i, fin: i + 0.8 }));

let tmp: string;
let designs: string;
let config: ConfigStore;
let secrets: SecretStore;
const running: { server: http.Server; videos: VideoService }[] = [];

function writeDesign(id = 'prueba', voiceAllowed = true) {
  const dir = path.join(designs, id);
  mkdirSync(path.join(dir, 'marca'), { recursive: true });
  writeFileSync(path.join(dir, 'marca', 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>');
  const type = {
    pieza: { admite: ['animacion'], ancho: 1080, alto: 1920, aspecto: '9:16' },
    zonasSeguras: { top: 0, bottom: 0, left: 0, right: 0 },
    piezas: { min: 1, max: 1, observado: { min: 1, max: 1 } },
    roles: [], serie: null, continuidad: null,
    voz: { presente: false, admitida: voiceAllowed, nota: '' },
    salida: ['mp4'], bucle: null, origen: 'estimado', estimado: [],
  };
  writeFileSync(path.join(dir, 'diseno.json'), JSON.stringify({
    esquema: 'tixora-diseno/1', id, nombre: 'Estilo de prueba',
    formato: { ancho: 1080, alto: 1920, fps: 30, duracionFrames: 300, escala: 0.25 },
    producto: { esquema: 'tixora-producto/1', tiposAdmitidos: ['video'], porTipo: { video: type } },
    tema: { colores: { fondo: '#ffffff' } },
    logo: { modo: 'todas', srcClaro: 'marca/logo.svg' },
    transicion: { activa: true },
  }));
}

beforeEach(() => {
  tmp = realPathSync(mkdtempSync(path.join(os.tmpdir(), 'studio-video-')));
  designs = path.join(tmp, 'disenos');
  mkdirSync(designs);
  writeDesign();
  config = new ConfigStore(path.join(tmp, 'config'));
  secrets = new SecretStore(config.dir);
  config.update({ designsDir: designs });
  secrets.set('openai', OPENAI_KEY);
  secrets.set('elevenlabs', VOICE_KEY);
});

afterEach(async () => {
  for (const { server, videos } of running.splice(0)) {
    server.closeAllConnections();
    server.close();
    await videos.shutdown();
  }
  rmSync(tmp, { recursive: true, force: true });
  vi.restoreAllMocks();
});

function fakes() {
  const rendered: VideoSpec[] = [];
  const planner = { plan: vi.fn<Planner['plan']>(async () => structuredClone(PLAN)) };
  const voice = {
    list: vi.fn<VoiceProvider['list']>(async () => [{ id: 'voz_prueba', nombre: 'Prueba' }]),
    speak: vi.fn<VoiceProvider['speak']>(async ({ text }) => ({ audio: Buffer.from('mp3'), words: words(text) })),
  };
  const renderer = {
    render: vi.fn<Renderer['render']>(async ({ spec, outputPath, onProgress }) => {
      rendered.push(spec);
      onProgress(0.5);
      writeFileSync(outputPath, 'mp4-falso');
    }),
    still: vi.fn<Renderer['still']>(async ({ spec, outputPath }) => {
      rendered.push(spec);
      writeFileSync(outputPath, 'png-falso');
    }),
  };
  return { planner, voice, renderer, rendered };
}
/** Render que no termina hasta que se aborta. */
const hangingRender: Renderer['render'] = ({ signal }) =>
  new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('abortado')), { once: true }));

async function launch(providers: ReturnType<typeof fakes>) {
  let port = 0;
  const app = createApp({
    config, secrets, token: TOKEN, port: () => port,
    webDir: path.join(tmp, 'web'), appRoot: path.join(tmp, 'app'), providers,
  });
  const server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  port = (server.address() as { port: number }).port;
  const videos = app.locals.videos as VideoService;
  videos.start();
  const entry = { server, videos };
  running.push(entry);
  const base = `http://127.0.0.1:${port}`;
  const headers = { 'x-studio-token': TOKEN, origin: base };
  const call = async (method: string, url: string, body?: unknown, type = 'application/json') => {
    const res = await fetch(`${base}/api${url}`, {
      method,
      headers: body === undefined ? headers : { ...headers, 'content-type': type },
      body: Buffer.isBuffer(body) ? new Uint8Array(body) : body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    const json = res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : null;
    return { status: res.status, text, json };
  };
  const create = async (extra: object = {}) =>
    (await call('POST', '/projects', { encargo: 'Un vídeo de prueba', diseno: 'prueba', ...extra })).json.id as string;
  return { videos, base, call, create };
}
const waitFor = (check: () => boolean) => vi.waitFor(() => expect(check()).toBe(true), { timeout: 5000 });
const projectDir = (id: string) => path.join(designs, '_proyectos', id);
const projectFile = (id: string) => JSON.parse(readFileSync(path.join(projectDir(id), 'proyecto.json'), 'utf8'));

describe('prompt a vídeo', () => {
  it('con adjunto y voz: plan, voz, render, descarga; sin claves en disco ni respuestas', async () => {
    const f = fakes();
    const app = await launch(f);
    const id = await app.create({ voz: { id: 'voz_prueba' } });
    const attached = await app.call('PUT', `/projects/${id}/attachments?name=..%2F..%2Ffoto.png`, PNG, 'application/octet-stream');
    expect(attached.json.adjuntos).toEqual([{ file: '0.png', name: 'foto.png', type: 'imagen', size: PNG.length }]);
    expect((await app.call('POST', `/projects/${id}/generate`)).status).toBe(202);
    await app.videos.idle();

    const done = (await app.call('GET', `/projects/${id}`)).json;
    expect(done).toMatchObject({ estado: 'completado', progreso: 1, titulo: 'Prueba', salidas: ['video-v1.mp4'], error: null });
    expect(f.planner.plan.mock.calls[0]![0].images[0]).toMatch(/^data:image\/png;base64,/);
    expect(f.voice.speak.mock.calls[0]![0].text).toBe(NARRATION);
    const spec = f.rendered[0]!;
    expect(spec.audio.voz!.palabras).toHaveLength(8);
    expect(spec.subtitulos.activos).toBe(true);
    expect(spec.logo.srcClaro).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/[0-9a-f]{48}\/\d+\.svg$/);
    expect(spec.final.tipo).toBe('cta');
    // El servidor de ficheros del render se cierra al terminar.
    await expect(fetch(spec.logo.srcClaro!)).rejects.toThrow();

    const video = await app.call('GET', `/projects/${id}/video`);
    expect(video.text).toBe('mp4-falso');
    expect((await fetch(`${app.base}/api/projects/${id}/video`)).status).toBe(403);
    expect((await app.call('GET', '/projects')).json.projects).toHaveLength(1);
    expect((await app.call('GET', '/voices')).json.voices).toEqual([{ id: 'voz_prueba', nombre: 'Prueba' }]);

    const stored = readdirSync(projectDir(id), { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => readFileSync(path.join(e.parentPath, e.name), 'latin1'))
      .join('');
    for (const secret of [OPENAI_KEY, VOICE_KEY]) {
      expect(stored).not.toContain(secret);
      expect(JSON.stringify(done)).not.toContain(secret);
    }
  });

  it('sin voz no llama a ElevenLabs ni necesita su clave', async () => {
    secrets.delete('elevenlabs');
    const f = fakes();
    const app = await launch(f);
    const id = await app.create({ duracionS: 12 });
    await app.call('POST', `/projects/${id}/generate`);
    await app.videos.idle();
    expect(projectFile(id).estado).toBe('completado');
    expect(f.voice.speak).not.toHaveBeenCalled();
    expect(f.rendered[0]!.audio.voz).toBeNull();
    expect(f.rendered[0]!.formato.duracionFrames).toBeLessThanOrEqual(12 * 30 + 1);
  });

  it('plan inválido: se reintenta con los errores y, si persiste, queda en error', async () => {
    const f = fakes();
    f.planner.plan.mockResolvedValueOnce({ titulo: 'x', escenas: [{ componente: 'codigo', duracionS: 3 }] });
    const app = await launch(f);
    const id = await app.create();
    await app.call('POST', `/projects/${id}/generate`);
    await app.videos.idle();
    expect(projectFile(id).estado).toBe('completado');
    expect(f.planner.plan.mock.calls[1]![0].user).toMatch(/no era válido[\s\S]*no existe/);

    f.planner.plan.mockResolvedValue({ nada: true });
    const bad = await app.create();
    await app.call('POST', `/projects/${bad}/generate`);
    await app.videos.idle();
    expect(projectFile(bad)).toMatchObject({ estado: 'error', error: 'La IA no ha acertado esta vez. Pulsa Reintentar' });
    expect(f.renderer.render).toHaveBeenCalledTimes(1);
  });

  it('reintentar tras un fallo de render no vuelve a pagar plan ni voz', async () => {
    const f = fakes();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    f.renderer.render.mockRejectedValueOnce(new Error('ruta /secreta'));
    const app = await launch(f);
    const id = await app.create({ voz: { id: 'voz_prueba' } });
    await app.call('POST', `/projects/${id}/generate`);
    await app.videos.idle();
    expect(projectFile(id)).toMatchObject({ estado: 'error', error: 'Algo ha fallado. Vuelve a intentarlo' });
    expect((await app.call('POST', `/projects/${id}/retry`)).status).toBe(202);
    await app.videos.idle();
    expect(projectFile(id).estado).toBe('completado');
    expect(f.planner.plan).toHaveBeenCalledTimes(1);
    expect(f.voice.speak).toHaveBeenCalledTimes(1);
    expect((await app.call('POST', `/projects/${id}/retry`)).status).toBe(409);
  });
});

describe('cola', () => {
  it('un render a la vez; se cancela el de la cola y el que está en marcha', async () => {
    const f = fakes();
    f.renderer.render.mockImplementationOnce(hangingRender);
    const app = await launch(f);
    const [a, b, c] = [await app.create(), await app.create(), await app.create()];
    for (const id of [a, b, c]) await app.call('POST', `/projects/${id}/generate`);
    await waitFor(() => f.renderer.render.mock.calls.length === 1);
    expect([a, b, c].map((id) => projectFile(id).estado)).toEqual(['renderizando', 'en_cola', 'en_cola']);
    expect((await app.call('POST', `/projects/${b}/cancel`)).json.estado).toBe('cancelado');
    expect((await app.call('POST', `/projects/${a}/cancel`)).json.estado).toBe('cancelado');
    await app.videos.idle();
    expect([a, b, c].map((id) => projectFile(id).estado)).toEqual(['cancelado', 'cancelado', 'completado']);
    expect(readdirSync(path.join(projectDir(a), 'salidas'))).toEqual([]);
  });

  it('sobrevive a un reinicio ordenado y a una caída', async () => {
    const first = fakes();
    first.renderer.render.mockImplementation(hangingRender);
    const app = await launch(first);
    const [a, b] = [await app.create({ voz: { id: 'voz_prueba' } }), await app.create()];
    for (const id of [a, b]) await app.call('POST', `/projects/${id}/generate`);
    await waitFor(() => first.renderer.render.mock.calls.length === 1);
    await app.videos.shutdown();
    expect(projectFile(a)).toMatchObject({ estado: 'en_cola', cola: { interrupciones: 0 } });
    // Caída: el estado se quedó en marcha.
    writeFileSync(path.join(projectDir(a), 'proyecto.json'), JSON.stringify({ ...projectFile(a), estado: 'renderizando' }));

    const second = fakes();
    const again = await launch(second);
    await again.videos.idle();
    expect([a, b].map((id) => projectFile(id).estado)).toEqual(['completado', 'completado']);
    // De `a` ya había plan y voz guardados.
    expect(second.planner.plan).toHaveBeenCalledTimes(1);
    expect(second.voice.speak).not.toHaveBeenCalled();
  });

  it('abandona tras varias caídas y no toca trabajos de otro equipo', async () => {
    const f = fakes();
    const app = await launch(f);
    await app.videos.shutdown();
    const [a, b] = [await app.create(), await app.create()];
    for (const id of [a, b]) await app.call('POST', `/projects/${id}/generate`);
    const patch = (id: string, extra: object) =>
      writeFileSync(path.join(projectDir(id), 'proyecto.json'), JSON.stringify({ ...projectFile(id), ...extra }));
    patch(a, { estado: 'renderizando', cola: { ...projectFile(a).cola, interrupciones: 2 } });
    patch(b, { cola: { ...projectFile(b).cola, equipo: 'otro' } });
    app.videos.start();
    await app.videos.idle();
    expect(projectFile(a).estado).toBe('error');
    expect(projectFile(b).estado).toBe('en_cola');
    expect(f.renderer.render).not.toHaveBeenCalled();
  });
});

describe('límites', () => {
  it('claves, diseño, datos, adjuntos e ids', async () => {
    const app = await launch(fakes());
    expect((await app.call('POST', '/projects', { encargo: 'x', diseno: 'prueba' })).status).toBe(400);
    expect((await app.call('POST', '/projects', { encargo: 'Un vídeo', diseno: '../prueba' })).json.error.code).toBe('BAD_DESIGN');
    const id = await app.create();
    const put = (name: string, body: Buffer) => app.call('PUT', `/projects/${id}/attachments?name=${name}`, body, 'application/octet-stream');
    expect((await put('x.exe', PNG)).json.error.code).toBe('BAD_TYPE');
    expect((await put('x.mp4', PNG)).json.error.code).toBe('BAD_CONTENT');
    expect((await put('x.txt', Buffer.alloc(300 * 1024, 'a'))).status).toBe(413);
    expect(readdirSync(path.join(projectDir(id), 'adjuntos'))).toEqual([]);
    expect((await app.call('GET', '/projects/..%2F..%2Fconfig')).status).toBe(404);
    expect((await app.call('POST', `/projects/${id}/cancel`)).status).toBe(409);
    secrets.delete('openai');
    expect((await app.call('POST', `/projects/${id}/generate`)).json.error.code).toBe('NO_KEY');
    expect(projectFile(id).estado).toBe('borrador');
  });

  it('_proyectos como enlace hacia fuera se rechaza', async () => {
    const outside = path.join(tmp, 'fuera');
    mkdirSync(outside);
    symlinkSync(outside, path.join(designs, '_proyectos'), 'junction');
    const app = await launch(fakes());
    expect((await app.call('POST', '/projects', { encargo: 'Un vídeo', diseno: 'prueba' })).status).toBe(400);
    expect(readdirSync(outside)).toEqual([]);
    expect(existsSync(path.join(designs, 'prueba', 'diseno.json'))).toBe(true);
  });
});

describe('regresiones de la revisión', () => {
  it('un diseño sin voz la rechaza al crear y al encolar, sin gastar créditos', async () => {
    writeDesign('mudo', false);
    const f = fakes();
    const app = await launch(f);
    const created = await app.call('POST', '/projects', { encargo: 'Un vídeo', diseno: 'mudo', voz: { id: 'voz_prueba' } });
    expect(created.json.error.code).toBe('VOICE_NOT_ALLOWED');
    // El diseño cambia después de crear el proyecto.
    const id = await app.create({ voz: { id: 'voz_prueba' } });
    writeDesign('prueba', false);
    expect((await app.call('POST', `/projects/${id}/generate`)).json.error.code).toBe('VOICE_NOT_ALLOWED');
    expect(f.planner.plan).not.toHaveBeenCalled();
    expect(f.voice.speak).not.toHaveBeenCalled();
    const silent = await app.call('POST', '/projects', { encargo: 'Un vídeo', diseno: 'mudo' });
    expect(silent.status).toBe(201);
  });

  it.each([
    ['9:16', { w: 1080, h: 1920, u: 1, area: { x: 60, y: 270, w: 960, h: 1250 } }],
    ['16:9', { w: 1920, h: 1080, u: 1, area: { x: 60, y: 40, w: 1800, h: 1000 } }],
  ])('contenido, rótulo y subtítulos no se pisan (%s)', (_name, canvas) => {
    for (const posicion of ['inferior', 'zona_segura']) {
      const band = bandaSubtitulos({ estilo: 'palabra_activa_caja', posicion, escala: 1, barraProgreso: true }, canvas, 1);
      expect(band.abajo).toBe(true);
      const content = areaContenido(canvas.area, band.top, 24);
      const label = content.y + content.h + 24 * 0.4;
      expect(label).toBeGreaterThan(content.y + content.h);
      expect(label + 24 * 1.2).toBeLessThanOrEqual(band.top);
    }
    expect(areaContenido(canvas.area, null, 0)).toEqual(canvas.area);
  });

  it('locución de más de 60 s: reintentar pide un guion más corto y puede terminar', async () => {
    const f = fakes();
    f.voice.speak.mockImplementationOnce(async ({ text }) => ({
      audio: Buffer.from('mp3'),
      words: words(text).map((w) => ({ ...w, inicio: w.inicio * 10, fin: w.fin * 10 })),
    }));
    const app = await launch(f);
    const id = await app.create({ voz: { id: 'voz_prueba' } });
    await app.call('POST', `/projects/${id}/generate`);
    await app.videos.idle();
    expect(projectFile(id)).toMatchObject({ estado: 'error', error: expect.stringMatching(/60 segundos/) });
    const limit = projectFile(id).maxPalabras;
    expect(limit).toBeLessThan(8);
    const short = structuredClone(PLAN);
    short.escenas.forEach((s) => (s.narracion = 'uno dos'));
    f.planner.plan.mockResolvedValue(short);
    await app.call('POST', `/projects/${id}/retry`);
    await app.videos.idle();
    expect(projectFile(id).estado).toBe('completado');
    expect(f.planner.plan).toHaveBeenCalledTimes(2);
    expect(f.voice.speak).toHaveBeenCalledTimes(2);
  });

  it('limita las escenas según la duración y el cierre no las aplasta', async () => {
    const design = (await loadDesign(designs, 'prueba')).design!;
    design.estructura = { final: { duracionS: 10 } };
    const ctx: PlanContext = { prompt: 'x', design, durationS: 8, voice: false, media: [], texts: [] };
    const many = { ...PLAN, escenas: Array.from({ length: 12 }, () => PLAN.escenas[0]) };
    const rejected = parsePlan(many, ctx);
    expect(rejected.ok ? [] : rejected.errors).toEqual([expect.stringMatching(/máximo 3/)]);
    const result = parsePlan({ ...PLAN, escenas: many.escenas.slice(0, 3) }, ctx);
    if (!result.ok) throw new Error(result.errors.join());
    const spec = assembleSpec({
      plan: result.plan, design, durationS: 8, voice: null, media: [], music: false, subtitles: false,
      asset: () => 'http://127.0.0.1:9/a.svg',
    });
    for (const scene of spec.escenas) expect(scene.hastaS - scene.desdeS).toBeGreaterThanOrEqual(1.4);
  });

  it('cerrar justo al arrancar la cola no inicia trabajos', async () => {
    const f = fakes();
    const app = await launch(f);
    await app.videos.shutdown();
    const id = await app.create();
    await app.call('POST', `/projects/${id}/generate`);
    app.videos.start();
    await app.videos.shutdown();
    expect(projectFile(id)).toMatchObject({ estado: 'en_cola', cola: { interrupciones: 0 } });
    expect(f.planner.plan).not.toHaveBeenCalled();
  });
});

describe('plan y montaje', () => {
  const context = async (voice: boolean): Promise<PlanContext> => ({
    prompt: 'x', design: (await loadDesign(designs, 'prueba')).design!, durationS: 20, voice, media: [], texts: [],
  });

  it('esquema estricto sin componentes de medios si no hay adjuntos', async () => {
    const schema = JSON.stringify(planJsonSchema(await context(false)));
    expect(schema).not.toContain('captura_movil');
    const check = (node: any): void => {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'object') {
        expect(node.additionalProperties).toBe(false);
        expect(node.required).toEqual(Object.keys(node.properties));
      }
      Object.values(node).forEach(check);
    };
    check(JSON.parse(schema));
  });

  it('rechaza narraciones que no caben antes de pagar la voz', async () => {
    const long = { ...PLAN, escenas: [{ ...PLAN.escenas[0], narracion: 'palabra '.repeat(75) }, { ...PLAN.escenas[1], narracion: 'palabra '.repeat(75) }] };
    const result = parsePlan(long, await context(true));
    expect(result.ok ? [] : result.errors).toEqual([expect.stringMatching(/demasiado larga/)]);
  });

  it('con voz, cada escena entra con su primera palabra; nunca pasa de 60 s', async () => {
    const ctx = await context(true);
    const result = parsePlan(PLAN, ctx);
    if (!result.ok) throw new Error(result.errors.join());
    const input = {
      plan: result.plan, design: ctx.design, durationS: 20, media: [], music: true, subtitles: true,
      asset: () => 'http://127.0.0.1:9/a.svg',
    };
    const spec = assembleSpec({ ...input, voice: { src: 'http://127.0.0.1:9/v.mp3', words: words(NARRATION) } });
    expect(spec.escenas[1]!.desdeS).toBeCloseTo(3.9);
    expect(parseSpecOrThrow(spec).formato.duracionFrames).toBeGreaterThan(8 * 30);
    const slow = words(NARRATION).map((w) => ({ ...w, inicio: w.inicio * 9, fin: w.fin * 9 }));
    expect(() => assembleSpec({ ...input, voice: { src: 'http://127.0.0.1:9/v.mp3', words: slow } })).toThrow(/60 segundos/);
  });

  it('ducking', () => {
    const envelope = duckingEnvelope([{ palabra: 'a', inicio: 1, fin: 2 }], 0.4);
    expect(envelope.map((p) => p.vol)).toEqual([0.4, 0.1, 0.1, 0.4]);
    expect(envelope.map((p) => p.t)).toEqual([0.92, 1, 2, 2.35]);
  });
});

describe('proveedores (fetch simulado)', () => {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  const signal = new AbortController().signal;

  it('OpenAI: salida estructurada, reintento y errores sin la clave', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(json({}, 500))
      .mockResolvedValueOnce(json({ choices: [{ message: { content: '{"a":1}' } }] }));
    const planner = openAiPlanner({ fetch, sleep: async () => {} });
    const request = { apiKey: OPENAI_KEY, system: 's', user: 'u', images: [], schema: {}, signal };
    expect(await planner.plan(request)).toEqual({ a: 1 });
    expect(JSON.parse(fetch.mock.calls[1]![1].body).response_format.json_schema.strict).toBe(true);
    fetch.mockResolvedValue(json({ error: OPENAI_KEY }, 401));
    await expect(planner.plan(request)).rejects.toThrow(/^OpenAI ha rechazado la clave \(401\)\. Revísala en Ajustes\.$/);
  });

  it('ElevenLabs: voces de la cuenta, palabras y sin reintentar la locución', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(json({ voices: [{ voice_id: 'abcde123', name: 'Mi voz' }, { voice_id: '../x' }] }));
    const voice = elevenLabsVoice({ fetch, sleep: async () => {} });
    expect(await voice.list(VOICE_KEY)).toEqual([{ id: 'abcde123', nombre: 'Mi voz' }]);
    fetch.mockResolvedValueOnce(json({
      audio_base64: 'aG9sYQ==',
      alignment: { characters: ['s', 'í', ' ', 'o'], character_start_times_seconds: [0, 0.1, 0.2, 0.3], character_end_times_seconds: [0.1, 0.2, 0.3, 0.4] },
    }));
    const spoken = await voice.speak({ apiKey: VOICE_KEY, voiceId: 'abcde123', text: 'sí o', signal });
    expect(spoken.words).toEqual([{ palabra: 'sí', inicio: 0, fin: 0.2 }, { palabra: 'o', inicio: 0.3, fin: 0.4 }]);
    fetch.mockClear().mockResolvedValue(json({}, 500));
    await expect(voice.speak({ apiKey: VOICE_KEY, voiceId: 'abcde123', text: 'x', signal })).rejects.toThrow(/500/);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(charsToWords([], [], [])).toEqual([]);
  });
});

// Opcional (descarga el navegador de render la primera vez): STUDIO_TEST_RENDER=1
describe.runIf(process.env.STUDIO_TEST_RENDER === '1')('render real', () => {
  it('genera un mp4 corto', async () => {
    const app = await launch({ ...fakes(), renderer: engineRenderer(1) as unknown as ReturnType<typeof fakes>['renderer'] });
    const id = await app.create({ duracionS: 8 });
    await app.call('POST', `/projects/${id}/generate`);
    await app.videos.idle();
    expect(projectFile(id)).toMatchObject({ estado: 'completado' });
    const mp4 = readFileSync(path.join(projectDir(id), 'salidas', 'video-v1.mp4'));
    expect(mp4.subarray(4, 8).toString()).toBe('ftyp');
  }, 600_000);
});

describe('interfaz', () => {
  it('borra solo borradores', async () => {
    const f = fakes();
    const app = await launch(f);
    const draft = await app.create();
    expect((await app.call('DELETE', `/projects/${draft}`)).status).toBe(200);
    expect(existsSync(projectDir(draft))).toBe(false);
    const done = await app.create();
    await app.call('POST', `/projects/${done}/generate`);
    await app.videos.idle();
    expect((await app.call('DELETE', `/projects/${done}`)).status).toBe(409);
    expect(existsSync(projectDir(done))).toBe(true);
  });

  it('adjunto demasiado grande: responde 413 y no deja restos', async () => {
    const app = await launch(fakes());
    const id = await app.create();
    const big = Buffer.alloc(8 * 1024 * 1024, 'a');
    const res = await app.call('PUT', `/projects/${id}/attachments?name=grande.txt`, big, 'application/octet-stream');
    expect(res.status).toBe(413);
    expect(res.json.error.message).toContain('256 KB');
    expect(readdirSync(path.join(projectDir(id), 'adjuntos'))).toEqual([]);
  });
});
