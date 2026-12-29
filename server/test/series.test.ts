// Historias y carruseles con proveedores simulados: sin red ni créditos.
import { realPathSync } from '../src/paths.js';
import { type VideoSpec } from '@studio-local/engine/spec';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { ConfigStore } from '../src/config-store.js';
import { SecretStore } from '../src/secrets.js';
import { engineRenderer } from '../src/video/renderer.js';
import type { VideoService } from '../src/video/service.js';
import type { Planner, PlanRequest, Renderer, VoiceProvider } from '../src/video/types.js';

const TOKEN = 'token-de-prueba-0123456789';

let tmp: string;
let designs: string;
let config: ConfigStore;
let secrets: SecretStore;
const running: { server: http.Server; videos: VideoService }[] = [];

function writeDesign() {
  const dir = path.join(designs, 'serie');
  mkdirSync(dir, { recursive: true });
  const type = (ancho: number, alto: number, admite: string[], salida: string[], min: number) => ({
    pieza: { admite, ancho, alto, aspecto: '', duracionS: 3 },
    zonasSeguras: { top: 100, bottom: 120, left: 60, right: 60 },
    piezas: { min, max: 10, observado: { min, max: 10 } },
    roles: [], serie: null, continuidad: null,
    voz: { presente: false, admitida: false, nota: '' },
    salida, bucle: null, origen: 'estimado', estimado: [],
  });
  writeFileSync(path.join(dir, 'diseno.json'), JSON.stringify({
    esquema: 'tixora-diseno/1', id: 'serie', nombre: 'Series de prueba',
    formato: { ancho: 1080, alto: 1920, fps: 30, duracionFrames: 300, escala: 0.25 },
    producto: {
      esquema: 'tixora-producto/1',
      tiposAdmitidos: ['historia', 'carrusel'],
      porTipo: {
        historia: type(1080, 1920, ['animacion', 'imagen'], ['mp4', 'png'], 1),
        carrusel: type(1080, 1350, ['animacion', 'imagen'], ['mp4', 'png'], 3),
      },
    },
    tema: { colores: { fondo: '#ffffff' } },
  }));
}

beforeEach(() => {
  tmp = realPathSync(mkdtempSync(path.join(os.tmpdir(), 'studio-series-')));
  designs = path.join(tmp, 'disenos');
  mkdirSync(designs);
  writeDesign();
  config = new ConfigStore(path.join(tmp, 'config'));
  secrets = new SecretStore(config.dir);
  config.update({ designsDir: designs });
  secrets.set('openai', 'sk-prueba-openai-0000000000');
  secrets.set('elevenlabs', 'prueba-voz-0000000000');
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

const scene = (componente: string, text: string, narracion = '') => ({
  componente,
  props: componente === 'cierre_cta' ? { titular: text, boton: 'Saber más' } : { texto: text },
  narracion,
  duracionS: 3,
});

/** Responde según lo que pida el prompt: toda la serie o una sola pieza. */
function planFor({ system }: PlanRequest, suffix = '') {
  const redo = /nueva pieza (\d+) de (\d+)/.exec(system);
  const total = redo ? Number(redo[2]) : Number(/Exactamente (\d+) piezas/.exec(system)![1]);
  const voice = system.includes('Con voz');
  const carousel = system.includes('carrusel de diapositivas');
  const positions = redo ? [Number(redo[1])] : Array.from({ length: total }, (_, i) => i + 1);
  return {
    titulo: 'Serie de prueba',
    piezas: positions.map((n) => ({
      tipo: n % 2 ? 'imagen' : 'animacion',
      resumen: `Idea ${n}`,
      escenas: [
        scene(carousel && n === total && total > 1 ? 'cierre_cta' : 'titular', `Pieza ${n}${suffix}`, voice ? `esta es la pieza ${n}${suffix}` : ''),
      ],
    })),
  };
}

function fakes() {
  const rendered: { kind: 'png' | 'mp4'; spec: VideoSpec }[] = [];
  const planner = { plan: vi.fn<Planner['plan']>(async (request) => planFor(request)) };
  const voice = {
    list: vi.fn<VoiceProvider['list']>(async () => []),
    speak: vi.fn<VoiceProvider['speak']>(async ({ text }) => ({
      audio: Buffer.from('mp3'),
      words: text.split(' ').map((palabra, i) => ({ palabra, inicio: i * 0.5, fin: i * 0.5 + 0.4 })),
    })),
  };
  const renderer = {
    render: vi.fn<Renderer['render']>(async ({ spec, outputPath }) => {
      rendered.push({ kind: 'mp4', spec });
      writeFileSync(outputPath, 'mp4-falso');
    }),
    still: vi.fn<Renderer['still']>(async ({ spec, outputPath }) => {
      rendered.push({ kind: 'png', spec });
      writeFileSync(outputPath, 'png-falso');
    }),
  };
  return { planner, voice, renderer, rendered };
}

async function launch(providers: Parameters<typeof createApp>[0]['providers']) {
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
  running.push({ server, videos });
  const base = `http://127.0.0.1:${port}`;
  const call = async (method: string, url: string, body?: unknown) => {
    const res = await fetch(`${base}/api${url}`, {
      method,
      headers: { 'x-studio-token': TOKEN, origin: base, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const bytes = Buffer.from(await res.arrayBuffer());
    const json = res.headers.get('content-type')?.includes('json') ? JSON.parse(bytes.toString()) : null;
    return { status: res.status, bytes, json };
  };
  const request = (extra: object = {}) =>
    call('POST', '/projects', { encargo: 'Una serie de prueba', diseno: 'serie', producto: 'carrusel', piezas: 3, formato: 'imagen', ...extra });
  const run = async (extra: object = {}) => {
    const id = (await request(extra)).json.id as string;
    expect((await call('POST', `/projects/${id}/generate`)).status).toBe(202);
    await videos.idle();
    return id;
  };
  return { videos, base, call, request, run };
}

const projectFile = (id: string) => JSON.parse(readFileSync(path.join(designs, '_proyectos', id, 'proyecto.json'), 'utf8'));
const outputs = (id: string, name: string) => path.join(designs, '_proyectos', id, 'salidas', name);

describe('series', () => {
  it('carrusel: un solo plan, PNG, roles, numeración y descargas', async () => {
    const f = fakes();
    const app = await launch(f);
    const id = await app.run();
    expect(f.planner.plan).toHaveBeenCalledTimes(1);
    expect(projectFile(id)).toMatchObject({
      estado: 'completado',
      piezas: [
        { n: 1, rol: 'portada', salida: 'pieza-01-v1.png' },
        { n: 2, rol: 'intermedia', salida: 'pieza-02-v1.png' },
        { n: 3, rol: 'cierre', salida: 'pieza-03-v1.png' },
      ],
    });
    const { spec } = f.rendered[1]!;
    expect(spec.formato).toMatchObject({ ancho: 1080, alto: 1350 });
    expect(spec.serie).toMatchObject({ n: 2, total: 3, numeracion: true, desliza: true, rol: 'intermedia' });
    // Las bandas de numeración quedan fuera del área de contenido.
    expect(spec.zonasSeguras.top).toBeGreaterThanOrEqual(spec.serie!.topY + 48);
    expect(spec.formato.alto - spec.zonasSeguras.bottom).toBeLessThanOrEqual(spec.serie!.bottomY);
    expect(spec.audio).toMatchObject({ voz: null, musica: null });

    const one = await app.call('GET', `/projects/${id}/pieces/2/file`);
    expect(one.bytes.toString()).toBe('png-falso');
    const all = await app.call('GET', `/projects/${id}/zip`);
    expect(all.bytes.subarray(0, 4).toString('hex')).toBe('504b0304');
    expect(all.bytes.readUInt16LE(all.bytes.length - 12)).toBe(3);
    for (const name of ['01.png', '02.png', '03.png']) expect(all.bytes.includes(name)).toBe(true);
    expect((await fetch(`${app.base}/api/projects/${id}/zip`)).status).toBe(403);
    expect((await app.call('GET', `/projects/${id}/pieces/9/file`)).status).toBe(404);
  });

  it.each([2, 3, 10])('carrusel de %i piezas aunque el diseño pida 3: portada, intermedias y cierre', async (total) => {
    const f = fakes();
    const app = await launch(f);
    const id = await app.run({ piezas: total });
    const roles = projectFile(id).piezas.map((p: { rol: string }) => p.rol);
    expect(projectFile(id).estado).toBe('completado');
    expect(roles).toEqual(['portada', ...Array(total - 2).fill('intermedia'), 'cierre']);
    expect(f.rendered).toHaveLength(total);
    expect(f.rendered.at(-1)!.spec.serie).toMatchObject({ n: total, total, rol: 'cierre' });
    expect(f.planner.plan).toHaveBeenCalledTimes(1);
  });

  it('rehacer una pieza: solo se planifica y renderiza esa; la anterior se conserva', async () => {
    const f = fakes();
    const app = await launch(f);
    const id = await app.run();
    f.planner.plan.mockImplementation(async (request) => planFor(request, ' nueva'));
    expect((await app.call('POST', `/projects/${id}/pieces/2/redo`, { instrucciones: 'más corta' })).status).toBe(202);
    await app.videos.idle();
    expect(f.planner.plan).toHaveBeenCalledTimes(2);
    expect(f.planner.plan.mock.calls[1]![0].user).toMatch(/Reescribe solo la pieza 2[\s\S]*más corta/);
    expect(f.renderer.still).toHaveBeenCalledTimes(4);
    expect(projectFile(id)).toMatchObject({ estado: 'completado', rehacer: null });
    expect(projectFile(id).piezas.map((p: { salida: string }) => p.salida)).toEqual(['pieza-01-v1.png', 'pieza-02-v2.png', 'pieza-03-v1.png']);
    expect(existsSync(outputs(id, 'pieza-02-v1.png'))).toBe(true);
    expect(f.rendered.at(-1)!.spec.escenas[0]!.props.texto).toBe('Pieza 2 nueva');
  });

  it('un fallo a mitad no repite el plan ni las piezas hechas; reintentar un «rehacer» no vuelve a pagar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const f = fakes();
    const still = f.renderer.still.getMockImplementation()!;
    f.renderer.still.mockImplementationOnce(still).mockRejectedValueOnce(new Error('fallo'));
    const app = await launch(f);
    const id = await app.run();
    expect(projectFile(id)).toMatchObject({ estado: 'error', piezas: [{ salida: 'pieza-01-v1.png' }, { salida: null }, { salida: null }] });
    await app.call('POST', `/projects/${id}/retry`);
    await app.videos.idle();
    expect(projectFile(id).estado).toBe('completado');
    expect(f.planner.plan).toHaveBeenCalledTimes(1);
    expect(f.renderer.still).toHaveBeenCalledTimes(4);

    f.renderer.still.mockRejectedValueOnce(new Error('fallo'));
    await app.call('POST', `/projects/${id}/pieces/1/redo`);
    await app.videos.idle();
    expect(projectFile(id)).toMatchObject({ estado: 'error', rehacer: { n: 1, planificado: true } });
    expect((await app.call('GET', `/projects/${id}/pieces/1/file`)).status).toBe(200);
    await app.call('POST', `/projects/${id}/retry`);
    await app.videos.idle();
    expect(f.planner.plan).toHaveBeenCalledTimes(2);
    expect(projectFile(id).piezas[0].salida).toBe('pieza-01-v2.png');
  });

  it('historias: voz apagada por defecto; si se pide, una locución por clip y solo se repite la rehecha', async () => {
    const f = fakes();
    const app = await launch(f);
    const silent = await app.run({ producto: 'historia', piezas: 1, formato: 'animacion' });
    expect(projectFile(silent)).toMatchObject({ estado: 'completado', voz: null, piezas: [{ rol: null, salida: 'pieza-01-v1.mp4' }] });
    expect(f.voice.speak).not.toHaveBeenCalled();
    expect(f.rendered[0]!.spec.serie).toMatchObject({ numeracion: false, desliza: false });
    expect(f.rendered[0]!.spec.formato.duracionFrames).toBe(90);

    const voiced = await app.run({ producto: 'historia', piezas: 2, formato: 'animacion', voz: { id: 'voz_prueba' } });
    expect(f.voice.speak).toHaveBeenCalledTimes(2);
    expect(f.rendered.at(-1)!.spec.audio.voz!.palabras.length).toBeGreaterThan(0);
    f.planner.plan.mockImplementation(async (request) => planFor(request, ' bis'));
    await app.call('POST', `/projects/${voiced}/pieces/2/redo`);
    await app.videos.idle();
    expect(f.voice.speak).toHaveBeenCalledTimes(3);
  });

  it('mixto: la IA elige imagen o clip por pieza', async () => {
    const f = fakes();
    const app = await launch(f);
    const id = await app.run({ formato: 'mixto' });
    expect(projectFile(id).piezas.map((p: { salida: string }) => path.extname(p.salida))).toEqual(['.png', '.mp4', '.png']);
  });

  it('límites antes de gastar créditos y plan que no cumple', async () => {
    const f = fakes();
    const app = await launch(f);
    expect((await app.request({ piezas: 1 })).json.error.code).toBe('BAD_PIECES');
    expect((await app.request({ piezas: 11 })).status).toBe(400);
    expect((await app.request({ voz: { id: 'voz_prueba' } })).json.error.code).toBe('VOICE_NOT_ALLOWED');
    expect((await app.request({ producto: 'historia', formato: 'imagen', voz: { id: 'voz_prueba' } })).json.error.code).toBe('VOICE_NOT_ALLOWED');
    expect(f.planner.plan).not.toHaveBeenCalled();
    // Faltan piezas: se reintenta y queda en error sin renderizar nada.
    f.planner.plan.mockResolvedValue({ titulo: 'x', piezas: [{ escenas: [scene('titular', 'solo una')] }] });
    const id = await app.run();
    expect(projectFile(id)).toMatchObject({ estado: 'error', error: 'La IA no ha acertado esta vez. Pulsa Reintentar' });
    expect(f.planner.plan).toHaveBeenCalledTimes(3);
    expect(f.renderer.still).not.toHaveBeenCalled();
  });

  it('cancelar un «rehacer» deja la serie como estaba', async () => {
    const f = fakes();
    const app = await launch(f);
    const id = await app.run();
    f.renderer.still.mockImplementationOnce(
      ({ signal }) => new Promise((_r, reject) => signal.addEventListener('abort', () => reject(new Error('abortado')), { once: true })),
    );
    await app.call('POST', `/projects/${id}/pieces/3/redo`);
    await vi.waitFor(() => expect(f.renderer.still).toHaveBeenCalledTimes(4), { timeout: 5000 });
    await app.call('POST', `/projects/${id}/cancel`);
    await app.videos.idle();
    expect(projectFile(id)).toMatchObject({ estado: 'completado', rehacer: null });
    expect(projectFile(id).piezas[2].salida).toBe('pieza-03-v1.png');
  });

  it('ruta desconocida en el navegador: página con enlace al inicio', async () => {
    const app = await launch(fakes());
    const res = await fetch(`${app.base}/no-existe`, { headers: { accept: 'text/html' } });
    expect(res.status).toBe(404);
    expect(await res.text()).toContain('href="/"');
  });
});

describe.runIf(process.env.STUDIO_TEST_RENDER === '1')('render real de una serie', () => {
  it('genera un PNG y un clip cortos', async () => {
    const app = await launch({ ...fakes(), renderer: engineRenderer(1) });
    const id = await app.run({ producto: 'historia', piezas: 2, formato: 'mixto', duracionS: 3, numeracion: true });
    expect(projectFile(id)).toMatchObject({ estado: 'completado' });
    expect(readFileSync(outputs(id, 'pieza-01-v1.png')).subarray(1, 4).toString()).toBe('PNG');
    expect(readFileSync(outputs(id, 'pieza-02-v1.mp4')).subarray(4, 8).toString()).toBe('ftyp');
  }, 600_000);
});

describe('cierre brusco', () => {
  it('markInterrupted devuelve a la cola el trabajo en marcha sin contarlo como caída', async () => {
    const f = fakes();
    f.renderer.still.mockImplementation(({ signal }) => new Promise((_r, reject) => signal.addEventListener('abort', () => reject(new Error('x')), { once: true })));
    const app = await launch(f);
    const id = (await app.request()).json.id as string;
    await app.call('POST', `/projects/${id}/generate`);
    await vi.waitFor(() => expect(projectFile(id).estado).toBe('renderizando'), { timeout: 5000 });
    app.videos.markInterrupted();
    expect(projectFile(id)).toMatchObject({ estado: 'en_cola', cola: { interrupciones: 0 } });
    await app.videos.shutdown();
  });
});
