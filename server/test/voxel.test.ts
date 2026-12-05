// Escenas voxel como datos: esquema, validación geométrica, guion, vista previa y rehacer. Proveedores simulados.
import { realPathSync } from '../src/paths.js';
import { ESTILOS_VOXEL, montar, EscenaVoxelSchema, validarEscena, validateSpec, type VideoSpec } from '@studio-local/engine/spec';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { ConfigStore } from '../src/config-store.js';
import { parseLoose } from '../src/design.js';
import { SecretStore } from '../src/secrets.js';
import { assembleSpec } from '../src/video/assemble.js';
import { parsePlan, planJsonSchema, planPrompt, type PlanContext } from '../src/video/plan.js';
import { parseSeries, type SeriesContext } from '../src/video/series-plan.js';
import type { VideoService } from '../src/video/service.js';
import type { Planner, Renderer, VoiceProvider } from '../src/video/types.js';
import { voxelStyleOf } from '../src/video/voxel-plan.js';
import { SECTORES } from './fixtures/voxel-sectores.js';

const lienzo = { estilo: 'estudio_claro' as const, ancho: 1080, alto: 1920 };
const scene = (name: keyof typeof SECTORES = 'dentista') => structuredClone(SECTORES[name].escenas[0]!);
const type = {
  pieza: { admite: ['animacion', 'imagen'], ancho: 1080, alto: 1920, aspecto: '9:16' },
  zonasSeguras: { top: 200, bottom: 260, left: 60, right: 60 },
  piezas: { min: 1, max: 5, observado: { min: 1, max: 5 } },
  roles: [], serie: null, continuidad: null,
  voz: { presente: true, admitida: true, nota: '' },
  salida: ['mp4', 'png'], bucle: null, origen: 'estimado', estimado: [],
};
const raw = (id = 'mi-voxel-claro') => ({
  esquema: 'tixora-diseno/1', id, nombre: 'Bloques',
  formato: { ancho: 1080, alto: 1920, fps: 30, duracionFrames: 300 },
  producto: { esquema: 'tixora-producto/1', tiposAdmitidos: ['video', 'historia'], porTipo: { video: type, historia: type } },
  tema: {},
});
const context = (extra: Partial<PlanContext> = {}): PlanContext => ({
  prompt: 'Un vídeo', design: parseLoose(raw()), durationS: 10, voice: false, media: [], texts: [], voxel: lienzo, ...extra,
});

describe('datos de escena', () => {
  it('detecta la familia por la declaración o por el nombre', () => {
    for (const [id, estilo] of [['voxel-estudio-oscuro', 'estudio_oscuro'], ['voxel-maqueta', 'maqueta'], ['voxel-presentador-movil', 'presentador_movil'], ['portada-voxel', 'portada'], ['mi-voxel', 'estudio_claro'], ['otro', null]] as const) {
      expect(voxelStyleOf(parseLoose(raw(id)))).toBe(estilo);
    }
    expect(voxelStyleOf(parseLoose({ ...raw('otro'), estructura: { voxel: { estilo: 'maqueta' } } }))).toBe('maqueta');
  });

  it.each(Object.keys(SECTORES) as (keyof typeof SECTORES)[])('la respuesta simulada de %s es válida en los ambientes', (name) => {
    const estilo = name === 'panaderia' ? 'portada' : 'estudio_claro';
    expect(validarEscena(scene(name).escena, { ...lienzo, estilo })).toEqual([]);
  });

  it('los cinco sectores usan modelos propios y distintos', () => {
    const own = Object.values(SECTORES).map((s) => s.escenas[0]!.escena.modelos.map((m) => m.id));
    expect(own.every((ids) => ids.length > 0)).toBe(true);
    expect(new Set(own.flat()).size).toBe(own.flat().length);
  });

  it('señala flotantes, solapes, referencias, encuadre y texto ilegible o tapado', () => {
    const escena = scene().escena as any;
    escena.modelos.push({ id: 'suelto', partes: [{ tipo: 'caja', pos: { x: 0, y: 0, z: 0 }, tam: { x: 2, y: 2, z: 2 }, color: 'rojo' }, { tipo: 'caja', pos: { x: 0, y: 9, z: 0 }, tam: { x: 2, y: 2, z: 2 }, color: 'rojo' }] });
    escena.objetos.push(
      { id: 'a', modelo: 'suelto', x: 30, z: 0 },
      { id: 'b', modelo: 'persona', x: 7, z: 5 },
      { id: 'c', modelo: 'persona', x: -30, z: 10, y: 6 },
      { id: 'd', modelo: 'cohete', x: 0, z: 20 },
    );
    escena.etiquetas.push({ texto: 'x', objeto: 'nadie' });
    const errors = validarEscena(escena, lienzo).join('\n');
    expect(errors).toMatch(/flotan sin unirse/);
    expect(errors).toMatch(/dentista y b se solapan/);
    expect(errors).toMatch(/c: y=6 lo deja en el aire/);
    expect(errors).toMatch(/«cohete» no existe/);
    expect(errors).toMatch(/«nadie»/);

    const tiny = scene().escena as any;
    tiny.objetos.at(-1).escala = 0.5;
    tiny.objetos.at(-1).lineas = ['un texto muy largo', 'y otro más largo'];
    expect(validarEscena(tiny, lienzo).join()).toMatch(/texto ilegible en aviso/);
    const hidden = scene('gimnasio').escena as any;
    Object.assign(hidden.objetos.find((o: any) => o.id === 'balon1'), { x: 14, z: 6, escala: 1 });
    expect(validarEscena(hidden, lienzo).join()).toMatch(/texto tapado en app/);
    const cut = scene().escena as any;
    cut.camara = [{ desde: 0, mirar: ['diente1'], zoom: 1.35 }];
    expect(validarEscena(cut, lienzo).join()).toMatch(/no se ve entero|queda fuera/);
  });

  it.each(['estudio_claro', 'portada'] as const)('señala un objeto tapado por otro (%s)', (estilo) => {
    const wall = (z: number) => ({
      modelos: [{ id: 'muro', partes: [{ tipo: 'caja', pos: { x: -8, y: 0, z: 0 }, tam: { x: 16, y: 20, z: 2 }, color: 'gris' }] }],
      objetos: [
        { id: 'muro1', modelo: 'muro', x: 0, z: 4 },
        { id: 'tapado', modelo: 'persona', x: 0, z },
        { id: 'otro', modelo: 'planta', x: 16, z: 4 },
      ],
      camara: [{ desde: 0, mirar: [], giro: 0, altura: 10 }],
    });
    expect(validarEscena(wall(-4), { ...lienzo, estilo }).join()).toMatch(/oclusión: muro1 tapa el \d+ % de tapado/);
    expect(validarEscena(wall(12), { ...lienzo, estilo }).join()).not.toMatch(/oclusión: .* de tapado/);
    // Basta con un plano en el que se vea.
    const two = wall(-4);
    two.objetos[1]!.x = -11;
    two.camara = [{ desde: 0, mirar: [], giro: -45, altura: 10 }, { desde: 0.5, mirar: [], giro: 45, altura: 10 }];
    expect(validarEscena(two, { ...lienzo, estilo }).join()).not.toMatch(/de tapado/);
  });

  it('una escena desmesurada se rechaza enseguida y con pocos errores', () => {
    const objetos = Array.from({ length: 24 }, (_, i) => ({ id: `o${i}`, modelo: 'bloque', x: 0, z: 0, escala: 2.5 }));
    const modelos = [{ id: 'bloque', partes: [{ tipo: 'caja', pos: { x: 0, y: 0, z: 0 }, tam: { x: 22, y: 22, z: 22 }, color: 'rojo' }] }];
    const started = Date.now();
    const errors = validarEscena({ modelos, objetos, camara: [{ desde: 0 }] }, lienzo);
    expect(Date.now() - started).toBeLessThan(2000);
    expect(errors.length).toBeLessThanOrEqual(12);
    expect(errors[0]).toMatch(/bloques visibles/);
  });

  it('acota el trabajo ante datos desmesurados', () => {
    const escena = scene().escena as any;
    const huge = { tipo: 'caja', pos: { x: 0, y: 0, z: 0 }, tam: { x: 40, y: 40, z: 40 }, color: 'rojo', repetir: { veces: 16, paso: { x: 40, y: 0, z: 0 } } };
    escena.modelos = [{ id: 'enorme', partes: Array.from({ length: 40 }, () => huge) }];
    escena.objetos = [0, 1, 2].map((i) => ({ id: `o${i}`, modelo: 'enorme', x: i, z: 0 }));
    const started = Date.now();
    expect(validarEscena(escena, lienzo).join()).toMatch(/demasiados bloques|supera 12000 bloques/);
    expect(Date.now() - started).toBeLessThan(5000);
  });

  it('apoya los objetos sobre otros y repite y refleja partes', () => {
    const escena = EscenaVoxelSchema.parse(scene('panaderia').escena);
    const placed = montar(escena).colocados;
    expect(placed.find((c) => c.objeto.id === 'pan1')!.base[1]).toBe(8);
    const dentist = montar(EscenaVoxelSchema.parse(scene().escena)).colocados.find((c) => c.objeto.id === 'diente1')!;
    expect(dentist.local.min[0]).toBe(-dentist.local.max[0]);
  });
});

describe('guion voxel', () => {
  const plan = () => ({ titulo: 'T', escenas: [scene(), scene('logistica')] });

  it('pide escenas como datos, con un esquema estricto asumible, y las convierte', () => {
    const { system } = planPrompt(context());
    expect(system).toMatch(/BIBLIOTECA[\s\S]*MODELOS NUEVOS[\s\S]*CÁMARA/);
    const schema = JSON.stringify(planJsonSchema(context()));
    expect(schema).not.toMatch(/oneOf|"const"|prefixItems|\$ref/);
    expect(schema.match(/"enum":\[[^\]]*\]/g)!.reduce((n, e) => n + e.split(',').length, 0)).toBeLessThan(1000);
    const result = parsePlan(plan(), context());
    expect(result.ok && result.plan.escenas.map((s) => s.componente)).toEqual(['escena_voxel', 'escena_voxel']);
    // El plan guardado se vuelve a leer igual.
    if (result.ok) expect(parsePlan(result.plan, context()).ok).toBe(true);
    // Ni escenas voxel en un diseño 2D ni escenas 2D en uno voxel.
    expect(parsePlan(plan(), context({ voxel: undefined })).ok).toBe(false);
    expect(parsePlan({ titulo: 'T', escenas: [{ componente: 'titular', props: { texto: 'a' }, duracionS: 3 }] }, context()).ok).toBe(false);
  });

  it('monta el spec con el ambiente del diseño y sonidos en las etiquetas', () => {
    const result = parsePlan(plan(), context());
    if (!result.ok) throw new Error(result.errors.join());
    const design = parseLoose({ ...raw(), audio: { recursosExtra: [{ src: 'audio/pop.wav' }] } });
    const spec = assembleSpec({ plan: result.plan, design, durationS: 10, voice: null, music: false, subtitles: false, media: [], asset: (p) => `http://127.0.0.1:1/${p}` });
    expect(spec.voxel).toBe('estudio_claro');
    expect(spec.audio.efectos).toHaveLength(4);
    expect(validateSpec(spec).ok).toBe(true);
  });

  it('admite series (portada de imagen) sin roles 2D', () => {
    const ctx: SeriesContext = { ...context(), type: 'historia', total: 1, format: 'imagen', roles: ['portada'] };
    const result = parseSeries({ titulo: 'T', piezas: [{ tipo: 'imagen', escenas: [scene('panaderia')] }] }, { ...ctx, voxel: { ...lienzo, estilo: 'portada' } }, [1]);
    expect(result.ok).toBe(true);
  });
});

let tmp: string | undefined;
let running: { server: http.Server; videos: VideoService } | undefined;
afterEach(async () => {
  if (running) {
    running.server.closeAllConnections();
    running.server.close();
    await running.videos.shutdown();
  }
  if (tmp) rmSync(tmp, { recursive: true, force: true });
  running = tmp = undefined;
});

async function launch() {
  tmp = realPathSync(mkdtempSync(path.join(os.tmpdir(), 'studio-voxel-')));
  const designs = path.join(tmp, 'disenos');
  mkdirSync(path.join(designs, 'mi-voxel-claro'), { recursive: true });
  writeFileSync(path.join(designs, 'mi-voxel-claro', 'diseno.json'), JSON.stringify(raw()));
  const config = new ConfigStore(path.join(tmp, 'config'));
  config.update({ designsDir: designs });
  const secrets = new SecretStore(config.dir);
  secrets.set('openai', 'sk-prueba-openai-0000000000');
  secrets.set('elevenlabs', 'prueba-voz-0000000000');
  const rendered: VideoSpec[] = [];
  const planner = { plan: vi.fn<Planner['plan']>(async () => ({ titulo: 'T', escenas: [{ ...scene(), narracion: 'uno dos tres cuatro' }, { ...scene('logistica'), narracion: 'cinco seis siete ocho' }] })) };
  const voice = {
    list: vi.fn<VoiceProvider['list']>(async () => []),
    speak: vi.fn<VoiceProvider['speak']>(async ({ text }) => ({ audio: Buffer.from('mp3'), words: text.split(' ').map((palabra, i) => ({ palabra, inicio: i, fin: i + 0.8 })) })),
  };
  const renderer = {
    render: vi.fn<Renderer['render']>(async ({ spec, outputPath }) => (rendered.push(spec), writeFileSync(outputPath, 'mp4'))),
    still: vi.fn<Renderer['still']>(async ({ outputPath }) => writeFileSync(outputPath, 'png')),
  };
  let port = 0;
  const token = 'token-de-prueba-0123456789';
  const app = createApp({ config, secrets, token, port: () => port, webDir: tmp, appRoot: path.join(tmp, 'app'), providers: { planner, voice, renderer } });
  const server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  port = (server.address() as { port: number }).port;
  const videos = app.locals.videos as VideoService;
  videos.start();
  running = { server, videos };
  const base = `http://127.0.0.1:${port}`;
  const call = async (method: string, url: string, body?: unknown) => {
    const res = await fetch(`${base}/api${url}`, { method, headers: { 'x-studio-token': token, origin: base, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    await videos.idle();
    return { status: res.status, json: res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text };
  };
  return { call, planner, voice, renderer, rendered, config, designs };
}

describe('vista previa y rehacer', () => {
  it('enseña los fotogramas antes de la voz, rehace una sola escena y monta al aprobar', async () => {
    const app = await launch();
    const { json } = await app.call('POST', '/projects', { encargo: 'Un vídeo de prueba', diseno: 'mi-voxel-claro', voz: { id: 'voz_prueba' } });
    const id = json.id as string;
    const get = async () => (await app.call('GET', `/projects/${id}`)).json;
    await app.call('POST', `/projects/${id}/generate`);
    expect(await get()).toMatchObject({ estado: 'revision', error: null, vista: [{ n: 1 }, { n: 2 }] });
    expect(app.renderer.still).toHaveBeenCalledTimes(2);
    expect(app.voice.speak).not.toHaveBeenCalled();
    expect(app.renderer.render).not.toHaveBeenCalled();
    expect((await app.call('GET', `/projects/${id}/scenes/1/preview`)).json).toBe('png');
    expect((await app.call('GET', `/projects/${id}/scenes/9/preview`)).status).toBe(404);

    // Respuesta inválida y luego válida: se reintenta con los errores.
    const bad = scene('gimnasio') as any;
    bad.escena.objetos[0].x = bad.escena.objetos[1].x;
    bad.escena.objetos[0].z = bad.escena.objetos[1].z;
    app.planner.plan.mockResolvedValueOnce({ escenas: [bad] });
    app.planner.plan.mockResolvedValueOnce({ escenas: [{ ...scene('gimnasio'), narracion: 'otra cosa' }] });
    expect((await app.call('POST', `/projects/${id}/scenes/2/redo`, { instrucciones: 'un gimnasio' })).status).toBe(202);
    expect(app.planner.plan.mock.calls[2]![0].user).toMatch(/no era válido[\s\S]*se solapan/);
    expect(await get()).toMatchObject({ estado: 'revision', vista: [{ n: 1, file: 'escena-01-v1.png' }, { n: 2, file: 'escena-02-v2.png' }] });
    expect(app.renderer.still).toHaveBeenCalledTimes(3);
    const plan = JSON.parse(readFileSync(path.join(app.designs, '_proyectos', id, 'plan.json'), 'utf8'));
    expect(plan.escenas[1].narracion).toBe('cinco seis siete ocho');
    expect(plan.escenas[1].props.titular).toBe('Tu clase en dos toques');
    expect(plan.escenas[0].props.titular).toBe('Que no se olvide la revisión');

    await app.call('POST', `/projects/${id}/approve`);
    expect(await get()).toMatchObject({ estado: 'completado', salidas: ['video-v1.mp4'] });
    expect(app.rendered[0]!.escenas.map((e) => e.componente)).toEqual(['escena_voxel', 'escena_voxel']);
    expect(app.voice.speak).toHaveBeenCalledTimes(1);
    expect(app.planner.plan).toHaveBeenCalledTimes(3);
    expect((await app.call('POST', `/projects/${id}/approve`)).status).toBe(409);

    // Tras rehacer, el vídeo anterior se conserva y la voz no se vuelve a pagar.
    app.planner.plan.mockResolvedValueOnce({ escenas: [scene('inmobiliaria')] });
    await app.call('POST', `/projects/${id}/scenes/1/redo`, {});
    await app.call('POST', `/projects/${id}/approve`);
    expect((await get()).salidas).toEqual(['video-v1.mp4', 'video-v2.mp4']);
    expect(app.voice.speak).toHaveBeenCalledTimes(1);
    expect(existsSync(path.join(app.designs, '_proyectos', id, 'salidas', 'video-v1.mp4'))).toBe(true);
  });

  it('si rehacer falla, se descarta el cambio y se puede montar lo revisado', async () => {
    const app = await launch();
    const id = (await app.call('POST', '/projects', { encargo: 'Un vídeo de prueba', diseno: 'mi-voxel-claro' })).json.id as string;
    await app.call('POST', `/projects/${id}/generate`);
    app.planner.plan.mockResolvedValue({ escenas: [] });
    await app.call('POST', `/projects/${id}/scenes/2/redo`, {});
    const project = (await app.call('GET', `/projects/${id}`)).json;
    expect(project).toMatchObject({ estado: 'revision', rehacerEscena: null, error: expect.stringMatching(/No se ha podido rehacer la escena 2/) });
    expect(project.vista).toHaveLength(2);
    await app.call('POST', `/projects/${id}/approve`);
    expect((await app.call('GET', `/projects/${id}`)).json).toMatchObject({ estado: 'completado', error: null });
    expect(app.rendered[0]!.escenas).toHaveLength(2);
  });

  it('guarda cómo dibujar el 3D', async () => {
    const app = await launch();
    expect((await app.call('GET', '/settings')).json.graficos).toBe('software');
    expect((await app.call('PUT', '/settings/graphics', { graficos: 'gpu' })).json.graficos).toBe('gpu');
    expect((await app.call('PUT', '/settings/graphics', { graficos: 'x' })).status).toBe(400);
    expect(app.config.read().graficos).toBe('gpu');
  });
});

describe('gráficos de Chrome', () => {
  it('sin GPU usa SwANGLE; con GPU, ANGLE según el sistema; el 2D no cambia', async () => {
    const { glDe, opcionesChrome } = await import('@studio-local/engine/node');
    expect(glDe('software')).toBe('swangle');
    expect(glDe('gpu', 'linux')).toBe('angle-egl');
    expect(glDe('gpu', 'win32')).toBe('angle');
    expect(glDe('gpu', 'darwin')).toBe('angle');
    expect(opcionesChrome({ escenas: [{ componente: 'titular' }] } as VideoSpec, 'gpu')).toEqual({});
    expect(ESTILOS_VOXEL).toHaveLength(5);
  });
});
