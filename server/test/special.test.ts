// Panorama, clips 16:9, vídeo de fondo y salida con alfa, con proveedores simulados.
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

function writeDesign(id: string, ancho: number, alto: number, extra: object = {}, panorama = false) {
  mkdirSync(path.join(designs, id), { recursive: true });
  const type = {
    pieza: { admite: ['animacion', 'imagen'], ancho, alto, aspecto: '', duracionS: 5 },
    zonasSeguras: { top: 0, bottom: 0, left: 60, right: 60 },
    piezas: { min: 1, max: 10, observado: { min: 1, max: 10 } },
    roles: [], serie: null,
    continuidad: panorama ? { mecanismos: [{ id: 'panorama-partido', descripcion: '', origen: 'estimado' }] } : null,
    voz: { presente: false, admitida: false, nota: '' },
    salida: ['mp4', 'png'], bucle: { periodoS: 5, repeticiones: 1, perfecto: true }, origen: 'estimado', estimado: [],
  };
  const product = panorama ? 'carrusel' : 'video';
  writeFileSync(path.join(designs, id, 'diseno.json'), JSON.stringify({
    esquema: 'tixora-diseno/1', id, nombre: id,
    formato: { ancho, alto, fps: 30, duracionFrames: 150, escala: 0.25 },
    producto: { esquema: 'tixora-producto/1', tiposAdmitidos: [product], porTipo: { [product]: type } },
    tema: { otrosEfectos: ['paneo', 'vineta'] },
    ...extra,
  }));
}

beforeEach(() => {
  tmp = realPathSync(mkdtempSync(path.join(os.tmpdir(), 'studio-especiales-')));
  designs = path.join(tmp, 'disenos');
  mkdirSync(designs);
  writeDesign('pano', 1080, 1350, {}, true);
  writeDesign('curso', 1920, 1080);
  writeDesign('fondo', 1080, 1920, { recursos: { clipFondo: { srcOpcional: 'clip/fondo.mp4', duracionS: 4 } } });
  config = new ConfigStore(path.join(tmp, 'config'));
  secrets = new SecretStore(config.dir);
  config.update({ designsDir: designs });
  secrets.set('openai', 'sk-prueba-openai-0000000000');
});

afterEach(async () => {
  for (const { server, videos } of running.splice(0)) {
    server.closeAllConnections();
    server.close();
    await videos.shutdown();
  }
  rmSync(tmp, { recursive: true, force: true });
});

function fakes(answer: (request: PlanRequest) => unknown) {
  const rendered: { path: string; spec: VideoSpec }[] = [];
  const planner = { plan: vi.fn<Planner['plan']>(async (request) => answer(request)) };
  const voice = { list: vi.fn<VoiceProvider['list']>(async () => []), speak: vi.fn<VoiceProvider['speak']>() };
  const save = async ({ spec, outputPath }: { spec: VideoSpec; outputPath: string }) => {
    rendered.push({ path: outputPath, spec });
    writeFileSync(outputPath, 'falso');
  };
  return { planner, voice, renderer: { render: vi.fn<Renderer['render']>(save), still: vi.fn<Renderer['still']>(save) }, rendered };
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
  const run = async (body: object) => {
    const created = await call('POST', '/projects', body);
    expect(created.status).toBe(201);
    const id = created.json.id as string;
    expect((await call('POST', `/projects/${id}/generate`)).status).toBe(202);
    await videos.idle();
    return id;
  };
  return { videos, base, call, run };
}

const projectFile = (id: string) => JSON.parse(readFileSync(path.join(designs, '_proyectos', id, 'proyecto.json'), 'utf8'));

const tramo = (n: number, extra: object = {}) => ({
  resumen: `Tramo ${n}`,
  escenas: [{ componente: 'panorama', props: { titulo: `Tramo ${n}`, ilustracion: 'tienda', cruza: 'nube', momento: 'tarde', ...extra }, duracionS: 5 }],
});
const video = (componente: string, props: object) => () => ({
  titulo: 'Clip', escenas: [{ componente, props, duracionS: 3 }], cierre: { titular: 'Adiós', boton: 'Ver' },
});

describe('panorama', () => {
  const plan = ({ system }: PlanRequest) => {
    const redo = /nueva pieza (\d+)/.exec(system);
    return {
      titulo: 'Panorama',
      piezas: redo ? [tramo(9, { cruza: 'sol', momento: 'noche' })] : [tramo(1), tramo(2, { momento: 'noche', cruza: 'luna' }), tramo(3)],
    };
  };
  const body = { encargo: 'Un día en la tienda', diseno: 'pano', producto: 'carrusel', piezas: 3, formato: 'animacion' };

  it('cada pieza es una ventana del mismo lienzo y rehacer una no cambia las costuras', async () => {
    const f = fakes(plan);
    const app = await launch(f);
    const id = await app.run(body);
    expect(projectFile(id).estado).toBe('completado');
    expect(f.planner.plan.mock.calls[0]![0].system).toContain('lienzo panorámico');
    const views = f.rendered.map((r) => r.spec.escenas[0]!.props.panorama as { indice: number; vecinos: unknown });
    expect(views.map((v) => v.indice)).toEqual([0, 1, 2]);
    expect(views[1]!.vecinos).toEqual(views[0]!.vecinos);
    // Nada que delate las costuras, y el texto de la numeración lejos de ellas.
    for (const { spec } of f.rendered) {
      expect(spec.tema.otrosEfectos).toEqual([]);
      expect(spec.serie!.margenX).toBeGreaterThanOrEqual(90);
    }
    expect(f.rendered[1]!.spec.escenas[0]!.fondo).toBe('oscuro');

    expect((await app.call('POST', `/projects/${id}/pieces/2/redo`, {})).status).toBe(202);
    await app.videos.idle();
    expect(f.rendered).toHaveLength(4);
    const again = f.rendered[3]!.spec.escenas[0]!.props;
    expect(again).toMatchObject({ titulo: 'Tramo 9', cruza: 'luna', momento: 'noche' });
    expect((again.panorama as { vecinos: unknown }).vecinos).toEqual(views[0]!.vecinos);
  });

  it('rechaza un plan que no sea de tramos', async () => {
    const f = fakes(() => ({ titulo: 'x', piezas: [1, 2, 3].map(() => ({ escenas: [{ componente: 'titular', props: { texto: 'No' }, duracionS: 3 }] })) }));
    const app = await launch(f);
    const id = await app.run(body);
    expect(projectFile(id).estado).toBe('error');
    expect(f.rendered).toHaveLength(0);
  });
});

describe('clips, fondo y alfa', () => {
  it('clip 16:9 de 3 s sin cierre añadido; en otros diseños no se admite tan corto', async () => {
    const f = fakes(video('cartel_pausa', { titulo: 'Haz una prueba' }));
    const app = await launch(f);
    const id = await app.run({ encargo: 'Cartel de pausa', diseno: 'curso', duracionS: 3 });
    expect(projectFile(id).estado).toBe('completado');
    const { spec } = f.rendered[0]!;
    expect(spec.formato).toMatchObject({ ancho: 1920, alto: 1080 });
    expect(spec.final.tipo).toBe('ninguno');
    expect(spec.escenas).toHaveLength(1);
    expect((await app.call('POST', '/projects', { encargo: 'Demasiado corto', diseno: 'fondo', duracionS: 3 })).status).toBe(400);
  });

  it('el vídeo de fondo se usa solo si el usuario lo ha puesto en su carpeta', async () => {
    const f = fakes(video('titular', { texto: 'Hola' }));
    const app = await launch(f);
    const body = { encargo: 'Con fondo', diseno: 'fondo', duracionS: 8 };
    const first = await app.run(body);
    expect(projectFile(first).estado).toBe('completado');
    expect(f.rendered[0]!.spec.fondoVideo).toBeUndefined();
    const info = async () => (await app.call('GET', '/designs')).json.designs.find((d: { folder: string }) => d.folder === 'fondo').info.video.fondo;
    expect(await info()).toEqual({ fichero: 'clip/fondo.mp4', presente: false });

    mkdirSync(path.join(designs, 'fondo', 'clip'));
    writeFileSync(path.join(designs, 'fondo', 'clip', 'fondo.mp4'), 'mp4');
    await app.run(body);
    expect(f.rendered[1]!.spec.fondoVideo).toMatchObject({ duracionS: 4, src: expect.stringMatching(/\.mp4$/) });
    expect(await info()).toMatchObject({ presente: true });
  });

  it('alfa: MOV y WebM sin audio ni fondo, y descarga de cada uno', async () => {
    const f = fakes(video('objeto3d', { objetos: [{ tipo: 'robot' }] }));
    const app = await launch(f);
    const id = await app.run({ encargo: 'Un robot que flota', diseno: 'curso', duracionS: 3, transparente: true });
    expect(projectFile(id)).toMatchObject({ estado: 'completado', salidas: ['video-v1.mov', 'video-v1.webm'] });
    expect(f.rendered.map((r) => path.extname(r.path))).toEqual(['.mov', '.webm']);
    const { spec } = f.rendered[0]!;
    expect(spec).toMatchObject({ transparente: true, audio: { musica: null, efectos: [] }, logo: { modo: 'nunca' } });
    expect((await app.call('GET', `/projects/${id}/video`)).status).toBe(200);
    expect((await app.call('GET', `/projects/${id}/video?formato=mov`)).status).toBe(200);
    expect(f.planner.plan.mock.calls[0]![0].system).toContain('transparente');
  });
});

describe.runIf(process.env.STUDIO_TEST_RENDER === '1')('render real con alfa', () => {
  it('genera MOV y WebM de un objeto 3D', async () => {
    const app = await launch({ ...fakes(video('objeto3d', { objetos: [{ tipo: 'globo' }] })), renderer: engineRenderer(1) });
    const id = await app.run({ encargo: 'Un globo que flota', diseno: 'curso', duracionS: 3, transparente: true });
    expect(projectFile(id)).toMatchObject({ estado: 'completado', salidas: ['video-v1.mov', 'video-v1.webm'] });
  }, 600_000);
});
