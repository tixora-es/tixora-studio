// Editor de diseños y «diseño libre» con proveedores simulados: sin red ni créditos.
import { realPathSync } from '../src/paths.js';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { ConfigStore } from '../src/config-store.js';
import { contrast, defaultDraft, draftToRaw, slugify } from '../src/design-draft.js';
import { SecretStore } from '../src/secrets.js';
import { openAiPlanner } from '../src/video/openai.js';
import { engineRenderer } from '../src/video/renderer.js';
import type { VideoService } from '../src/video/service.js';
import { PipelineError, type Planner, type PlanRequest, type Renderer, type VoiceProvider } from '../src/video/types.js';

const TOKEN = 'token-de-prueba-0123456789';
const PNG = Buffer.concat([Buffer.from([0x89]), Buffer.from('PNG\r\n'), Buffer.alloc(64)]);

let tmp: string;
let designs: string;
let config: ConfigStore;
let secrets: SecretStore;
const running: { server: http.Server; videos: VideoService }[] = [];

beforeEach(() => {
  tmp = realPathSync(mkdtempSync(path.join(os.tmpdir(), 'studio-editor-')));
  designs = path.join(tmp, 'disenos');
  mkdirSync(designs);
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
  vi.restoreAllMocks();
});

const goodStyle = {
  nombre: 'Marea Viva',
  descripcion: 'Estilo fresco para una escuela de surf.',
  colores: { fondo: '#f4fbfc', secundario: '#d9eef2', acento: '#0b6e8a', acento2: '#f2a541', texto: '#0d2a33' },
  tipografias: { titulos: 'Questrial', texto: 'Figtree' },
  estilo: { radio: 'pildora', boton: 'solido', corchetes: false, esquinasL: false, transicion: 'fundido' },
};

/** Responde según lo que se pida: un estilo, o el guion de un vídeo o de una serie. */
function answer(request: PlanRequest, style: object = goodStyle): unknown {
  if (request.system.includes('Propones el estilo visual')) return { ...style, formato: '1:1' };
  const redo = /nueva pieza (\d+) de (\d+)/.exec(request.system);
  const serie = /Exactamente (\d+) piezas/.exec(request.system);
  const scene = { componente: 'titular', props: { texto: 'Hola' }, narracion: '', duracionS: 3 };
  if (serie || redo) {
    const total = redo ? 1 : Number(serie![1]);
    const closing = { ...scene, componente: 'cierre_cta', props: { titular: 'Fin', boton: 'web' } };
    const carousel = request.system.includes('carrusel de diapositivas') && total > 1;
    return {
      titulo: 'Serie',
      piezas: Array.from({ length: total }, (_, i) => ({ tipo: 'imagen', resumen: 'x', escenas: [carousel && i === total - 1 ? closing : scene] })),
    };
  }
  return { titulo: 'Vídeo', escenas: [scene, { ...scene, componente: 'cierre_cta', props: { titular: 'Fin', boton: 'web' } }] };
}

function fakes() {
  const planner = { plan: vi.fn<Planner['plan']>(async (request) => answer(request)) };
  const voice = { list: vi.fn<VoiceProvider['list']>(async () => []), speak: vi.fn<VoiceProvider['speak']>() };
  const renderer = {
    render: vi.fn<Renderer['render']>(async ({ outputPath }) => void writeFileSync(outputPath, 'mp4-falso')),
    still: vi.fn<Renderer['still']>(async ({ outputPath }) => void writeFileSync(outputPath, PNG)),
  };
  return { planner, voice, renderer };
}

async function launch(providers: Parameters<typeof createApp>[0]['providers'] = fakes()) {
  let port = 0;
  const app = createApp({ config, secrets, token: TOKEN, port: () => port, webDir: path.join(tmp, 'web'), appRoot: path.join(tmp, 'app'), providers });
  const server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  port = (server.address() as { port: number }).port;
  const videos = app.locals.videos as VideoService;
  videos.start();
  running.push({ server, videos });
  const base = `http://127.0.0.1:${port}`;
  const call = async (method: string, url: string, body?: unknown, binary?: Buffer) => {
    const res = await fetch(`${base}/api${url}`, {
      method,
      headers: {
        'x-studio-token': TOKEN,
        origin: base,
        ...(binary ? { 'content-type': 'application/octet-stream' } : body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: binary ? new Uint8Array(binary) : body === undefined ? undefined : JSON.stringify(body),
    });
    const bytes = Buffer.from(await res.arrayBuffer());
    const json = res.headers.get('content-type')?.includes('json') ? JSON.parse(bytes.toString()) : null;
    return { status: res.status, bytes, json };
  };
  return { videos, call };
}

const draft = (edit: (d: any) => void = () => {}) => {
  const d = defaultDraft();
  d.nombre = 'Mi estilo';
  edit(d);
  return { draft: d };
};
const projectFile = (id: string) => JSON.parse(readFileSync(path.join(designs, '_proyectos', id, 'proyecto.json'), 'utf8'));

describe('sin diseños', () => {
  it('la carpeta vacía es usable: el listado trae el diseño libre con los límites de cada producto', async () => {
    const app = await launch();
    const { json } = await app.call('GET', '/designs');
    expect(json.designs).toEqual([]);
    expect(json.libre.info).toMatchObject({ nombre: 'Diseño libre', video: { voz: true } });
    expect(json.libre.info.series.carrusel).toMatchObject({ min: 2, max: 10, ancho: 1080, alto: 1350 });
    expect(json.libre.info.series.historia).toMatchObject({ min: 1, max: 10, voz: true });
  });
});

describe('editor de diseños', () => {
  it('crea un diseño válido con sus tipografías incluidas y su licencia, y aparece en la biblioteca', async () => {
    const app = await launch();
    const created = await app.call('POST', '/designs', draft());
    expect(created.status).toBe(201);
    expect(created.json).toMatchObject({ folder: 'mi-estilo', ok: true, info: { nombre: 'Mi estilo' } });
    expect(readdirSync(path.join(designs, 'mi-estilo', 'fuentes')).sort()).toEqual([
      'LICENSE-figtree.txt', 'figtree-latin-400-normal.woff2', 'figtree-latin-600-normal.woff2',
    ]);
    expect(readdirSync(designs).filter((n) => n.startsWith('.'))).toEqual([]);
    expect((await app.call('GET', '/designs')).json.designs).toHaveLength(1);
    // Mismo nombre: carpeta distinta, nunca se pisa.
    expect((await app.call('POST', '/designs', draft())).json.folder).toBe('mi-estilo-2');
  });

  it('rechaza lo que no valida y no deja nada a medias', async () => {
    const app = await launch();
    const bad = async (edit: (d: any) => void) => (await app.call('POST', '/designs', draft(edit))).status;
    expect(await bad((d) => (d.colores.texto = '#fafafa'))).toBe(400);
    expect(await bad((d) => (d.colores.fondo = 'rojo'))).toBe(400);
    expect(await bad((d) => (d.tipografias.titulos = 'Papyrus'))).toBe(400);
    expect(await bad((d) => (d.tipos = []))).toBe(400);
    expect(await bad((d) => (d.logo.claro = '../fuera.svg'))).toBe(400);
    expect(await bad((d) => (d.logo.claro = '/etc/passwd'))).toBe(400);
    expect(await bad((d) => (d.logo.claro = 'marca/no-existe.png'))).toBe(400);
    expect(await bad((d) => (d.musica = 'https://x.test/a.mp3'))).toBe(400);
    expect(await bad((d) => (d.extra = 1))).toBe(400);
    expect(readdirSync(designs)).toEqual([]);
  });

  it('edita conservando lo que el editor no gestiona y cambia el lienzo solo si se pide', async () => {
    const app = await launch();
    const { json } = await app.call('POST', '/designs', draft());
    const file = path.join(designs, json.folder, 'diseno.json');
    const raw = JSON.parse(readFileSync(file, 'utf8'));
    raw.estructura = { final: { duracionS: 3 } };
    raw.tema.escalaTexto = 1.2;
    writeFileSync(file, JSON.stringify(raw));
    const { draft: current } = (await app.call('GET', `/designs/${json.folder}/draft`)).json;
    current.nombre = 'Renombrado';
    current.colores.acento = '#aa3300';
    const saved = await app.call('PUT', `/designs/${json.folder}`, { draft: current });
    expect(saved.status).toBe(200);
    const after = JSON.parse(readFileSync(file, 'utf8'));
    expect(after).toMatchObject({ id: 'mi-estilo', nombre: 'Renombrado', estructura: { final: { duracionS: 3 } }, tema: { escalaTexto: 1.2, colores: { acento: '#aa3300' } } });
    expect(after.formato).toMatchObject({ ancho: 1080, alto: 1920 });
    current.formato = '4:5';
    await app.call('PUT', `/designs/${json.folder}`, { draft: current });
    expect(JSON.parse(readFileSync(file, 'utf8')).producto.porTipo.carrusel.pieza).toMatchObject({ ancho: 1080, alto: 1350 });
  });

  it('un diseño con errores no se puede editar pero sí borrar', async () => {
    const app = await launch();
    mkdirSync(path.join(designs, 'roto'));
    writeFileSync(path.join(designs, 'roto', 'diseno.json'), '{');
    expect((await app.call('GET', '/designs/roto/draft')).status).toBe(400);
    expect((await app.call('DELETE', '/designs/roto')).status).toBe(200);
    expect(existsSync(path.join(designs, 'roto'))).toBe(false);
  });

  it('duplica y borra; no borra enlaces ni diseños en uso', async () => {
    const f = fakes();
    const app = await launch(f);
    const { json } = await app.call('POST', '/designs', draft());
    const copy = await app.call('POST', `/designs/${json.folder}/duplicate`, {});
    expect(copy.json).toMatchObject({ folder: 'mi-estilo-copia', info: { nombre: 'Mi estilo (copia)' } });
    expect(JSON.parse(readFileSync(path.join(designs, 'mi-estilo-copia', 'diseno.json'), 'utf8')).id).toBe('mi-estilo-copia');

    f.renderer.still.mockImplementation(({ signal }) => new Promise((_r, reject) => signal.addEventListener('abort', () => reject(new Error('x')), { once: true })));
    const busy = app;
    const id = (await busy.call('POST', '/projects', { encargo: 'Encargo de prueba', diseno: 'mi-estilo', producto: 'historia', piezas: 1, formato: 'imagen' })).json.id;
    await busy.call('POST', `/projects/${id}/generate`);
    await vi.waitFor(() => expect(projectFile(id).estado).toBe('renderizando'), { timeout: 5000 });
    expect((await app.call('DELETE', '/designs/mi-estilo')).json.error.code).toBe('IN_USE');
    await busy.call('POST', `/projects/${id}/cancel`);
    await busy.videos.idle();
    expect((await app.call('DELETE', '/designs/mi-estilo')).status).toBe(200);
    expect((await app.call('DELETE', '/designs/mi-estilo')).status).toBe(404);
  });

  it.skipIf(process.platform === 'win32')('no borra a través de un enlace simbólico', async () => {
    const app = await launch();
    const outside = path.join(tmp, 'otro');
    mkdirSync(outside);
    writeFileSync(path.join(outside, 'importante.txt'), 'x');
    symlinkSync(outside, path.join(designs, 'enlace'));
    expect((await app.call('DELETE', '/designs/enlace')).status).toBe(404);
    expect(existsSync(path.join(outside, 'importante.txt'))).toBe(true);
  });

  it('sube tipografías, logo y música confinados, con su contenido comprobado', async () => {
    const app = await launch();
    const { json } = await app.call('POST', '/designs', draft());
    const up = (kind: string, name: string, body: Buffer) => app.call('PUT', `/designs/${json.folder}/files?kind=${kind}&name=${encodeURIComponent(name)}`, undefined, body);
    const font = await up('fuente', 'Mi Fuente Ñ.woff2', Buffer.concat([Buffer.from('wOF2'), Buffer.alloc(32)]));
    expect(font.json.path).toBe('fuentes/mi-fuente-n.woff2');
    expect(existsSync(path.join(designs, json.folder, font.json.path))).toBe(true);
    expect((await up('fuente', 'x.woff2', Buffer.from('<html>no soy una fuente</html>'))).json.error.code).toBe('BAD_CONTENT');
    expect((await up('fuente', 'x.exe', Buffer.alloc(32))).json.error.code).toBe('BAD_TYPE');
    expect((await up('fuente', '../../escape.woff2', Buffer.concat([Buffer.from('wOF2'), Buffer.alloc(8)]))).json.path).toBe('fuentes/escape.woff2');
    expect((await up('fuente', 'grande.woff2', Buffer.concat([Buffer.from('wOF2'), Buffer.alloc(6 * 1024 * 1024)]))).status).toBe(413);
    expect((await up('otra', 'x.png', PNG)).json.error.code).toBe('BAD_TYPE');
    expect((await up('musica', 'tema.mp3', Buffer.from('ID3\u0004000000'))).json.path).toBe('audio/tema.mp3');

    const evil = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1" onload="x()"><script>alert(1)</script><rect width="1" height="1"/></svg>';
    const logo = await up('logo', 'logo.svg', Buffer.from(evil));
    const stored = readFileSync(path.join(designs, json.folder, logo.json.path), 'utf8');
    expect(stored).toContain('<rect');
    expect(stored).not.toMatch(/script|onload/);
    expect(readdirSync(path.join(designs, json.folder, 'marca')).filter((n) => n.startsWith('.'))).toEqual([]);

    // Lo subido se puede usar en el diseño.
    const { draft: current } = (await app.call('GET', `/designs/${json.folder}/draft`)).json;
    current.logo = { ...current.logo, claro: logo.json.path, modo: 'todas' };
    current.fuentes = [{ familia: 'Mi Fuente', peso: 400, src: font.json.path }];
    current.tipografias.titulos = 'Mi Fuente';
    current.musica = 'audio/tema.mp3';
    expect((await app.call('PUT', `/designs/${json.folder}`, { draft: current })).status).toBe(200);
    expect((await app.call('GET', `/designs/${json.folder}/asset?path=${encodeURIComponent(font.json.path)}`)).bytes.subarray(0, 4).toString()).toBe('wOF2');
    expect((await app.call('GET', `/designs/${json.folder}/asset?path=${encodeURIComponent('../diseno.json')}`)).status).toBe(404);
    expect((await app.call('GET', `/designs/${json.folder}/asset?path=${encodeURIComponent('audio/tema.mp3')}`)).status).toBe(404);
  });

  it('describir el estilo con palabras: la IA rellena el borrador; si no es legible, se le devuelve el error', async () => {
    const f = fakes();
    f.planner.plan
      .mockResolvedValueOnce({ ...goodStyle, formato: '9:16', colores: { ...goodStyle.colores, texto: '#e0f0f4' } })
      .mockImplementation(async (request) => answer(request));
    const app = await launch(f);
    const res = await app.call('POST', '/designs/suggest', { descripcion: 'Una escuela de surf, luminosa y divertida' });
    expect(res.status).toBe(200);
    expect(res.json.draft).toMatchObject({ nombre: 'Marea Viva', formato: '1:1', incluidas: ['Questrial', 'Figtree'], tipos: ['video', 'historia', 'carrusel'] });
    expect(f.planner.plan).toHaveBeenCalledTimes(2);
    expect(f.planner.plan.mock.calls[1]![0].user).toMatch(/apenas se lee/);
    // Lo que propone la IA se puede guardar tal cual.
    expect((await app.call('POST', '/designs', { draft: res.json.draft })).status).toBe(201);
    expect((await app.call('POST', '/designs/suggest', { descripcion: 'ab' })).status).toBe(400);
  });

  it('vista previa con el motor simulado: PNG, una a la vez y sin escribir en la carpeta', async () => {
    const f = fakes();
    const app = await launch(f);
    const res = await app.call('POST', '/designs/preview', { ...draft(), escena: 'cierre' });
    expect(res.status).toBe(200);
    expect(res.bytes.subarray(1, 4).toString()).toBe('PNG');
    const { spec } = f.renderer.still.mock.calls[0]![0];
    expect(spec.escenas[0]!.componente).toBe('cierre_cta');
    expect(spec.tema.colores.acento).toBe('#528cbb');
    expect(readdirSync(designs)).toEqual([]);
    expect((await app.call('POST', '/designs/preview', { draft: { nombre: '' } })).status).toBe(400);
  });
});

describe('diseño libre', () => {
  const create = (app: Awaited<ReturnType<typeof launch>>, extra: object = {}) =>
    app.call('POST', '/projects', { encargo: 'Vídeo para una escuela de surf', diseno: '_libre', duracionS: 20, ...extra });

  it('la IA propone el estilo como datos, se usa en el render y se guarda en el proyecto', async () => {
    const f = fakes();
    const app = await launch(f);
    const id = (await create(app)).json.id as string;
    await app.call('POST', `/projects/${id}/generate`);
    await app.videos.idle();
    expect(projectFile(id)).toMatchObject({ estado: 'completado', diseno: '_libre', libre: { nombre: 'Marea Viva', guardado: null } });
    expect(f.planner.plan).toHaveBeenCalledTimes(2);
    expect(f.planner.plan.mock.calls[0]![0].system).toContain('Propones el estilo visual');
    // El vídeo libre es vertical aunque la IA hable de otro formato; los colores y la tipografía son los propuestos.
    const { spec } = f.renderer.render.mock.calls[0]![0];
    expect(spec.formato).toMatchObject({ ancho: 1080, alto: 1920 });
    expect(spec.tema.colores).toMatchObject({ acento: '#0b6e8a', texto: '#0d2a33' });
    expect(spec.tema.tipografias.titulos).toBe('Questrial');
    expect(existsSync(path.join(designs, '_proyectos', id, 'diseno-libre', 'diseno.json'))).toBe(true);
    // No aparece como diseño de la biblioteca hasta que se guarda.
    expect((await app.call('GET', '/designs')).json.designs).toEqual([]);
  });

  it('un carrusel libre usa el lienzo 4:5 y un reintento no vuelve a pedir el estilo', async () => {
    const f = fakes();
    const app = await launch(f);
    const id = (await create(app, { producto: 'carrusel', piezas: 2, formato: 'imagen' })).json.id as string;
    await app.call('POST', `/projects/${id}/generate`);
    await app.videos.idle();
    expect(f.renderer.still.mock.calls[0]![0].spec.formato).toMatchObject({ ancho: 1080, alto: 1350 });
    const styleCalls = () => f.planner.plan.mock.calls.filter(([r]) => r.system.includes('Propones el estilo visual')).length;
    expect(styleCalls()).toBe(1);
    await app.call('POST', `/projects/${id}/pieces/2/redo`, {});
    await app.videos.idle();
    expect(styleCalls()).toBe(1);
  });

  it('respeta los límites del producto antes de gastar y falla con claridad si la IA no da un estilo válido', async () => {
    const f = fakes();
    const app = await launch(f);
    expect((await create(app, { producto: 'carrusel', piezas: 1, formato: 'imagen' })).json.error.code).toBe('BAD_PIECES');
    expect((await create(app, { producto: 'carrusel', piezas: 11, formato: 'imagen' })).status).toBe(400);
    expect((await create(app, { producto: 'carrusel', piezas: 3, formato: 'imagen', voz: { id: 'voz_prueba' } })).json.error.code).toBe('VOICE_NOT_ALLOWED');
    expect(f.planner.plan).not.toHaveBeenCalled();
    f.planner.plan.mockResolvedValue({ ...goodStyle, tipografias: { titulos: 'Papyrus', texto: 'Figtree' } });
    const id = (await create(app)).json.id as string;
    await app.call('POST', `/projects/${id}/generate`);
    await app.videos.idle();
    expect(projectFile(id).estado).toBe('error');
    expect(f.renderer.render).not.toHaveBeenCalled();
    expect(existsSync(path.join(designs, '_proyectos', id, 'diseno-libre'))).toBe(false);
  });

  it('guardar como diseño: copia, aparece en la biblioteca y no se duplica', async () => {
    const f = fakes();
    const app = await launch(f);
    const id = (await create(app)).json.id as string;
    expect((await app.call('POST', `/projects/${id}/save-design`, { nombre: 'Surf' })).json.error.code).toBe('NO_FREE_DESIGN');
    await app.call('POST', `/projects/${id}/generate`);
    await app.videos.idle();
    expect((await app.call('POST', `/projects/${id}/save-design`, { nombre: ' ' })).status).toBe(400);
    const saved = await app.call('POST', `/projects/${id}/save-design`, { nombre: 'Escuela de surf' });
    expect(saved.json.libre).toMatchObject({ guardado: 'escuela-de-surf' });
    const list = (await app.call('GET', '/designs')).json.designs;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ folder: 'escuela-de-surf', ok: true, info: { nombre: 'Escuela de surf', tipos: ['video', 'historia', 'carrusel'] } });
    expect((await app.call('POST', `/projects/${id}/save-design`, { nombre: 'Otra' })).json.error.code).toBe('ALREADY_SAVED');
    // El diseño guardado ya se puede usar como cualquier otro.
    expect((await app.call('POST', '/projects', { encargo: 'Otro vídeo distinto', diseno: 'escuela-de-surf', duracionS: 20 })).status).toBe(201);
  });
});

describe('errores de la IA con mensaje claro', () => {
  const KEY = 'sk-prueba-openai-0000000000';
  /** OpenAI simulado con la red: responde `status` y un cuerpo que, como a veces pasa, repite la clave. */
  const openai = (status: number, error: object) =>
    openAiPlanner({
      sleep: async () => {},
      fetch: (async () => new Response(JSON.stringify({ error: { message: `Incorrect API key provided: ${KEY}`, ...error } }), { status })) as typeof fetch,
    });
  const cases: [string, Planner, RegExp][] = [
    ['sin saldo', openai(429, { code: 'insufficient_quota', type: 'insufficient_quota' }), /no queda saldo/],
    ['clave rechazada', openai(401, { code: 'invalid_api_key' }), /no reconoce la clave/],
    ['límite de uso', openai(429, { code: 'rate_limit_exceeded' }), /demasiadas peticiones/],
    ['sin conexión', openAiPlanner({ sleep: async () => {}, fetch: (async () => { throw new TypeError(`fetch failed ${KEY}`); }) as typeof fetch }), /No se ha podido conectar con OpenAI/],
  ];

  it.each(cases)('describir un estilo: %s', async (_name, planner, message) => {
    const app = await launch({ ...fakes(), planner });
    const res = await app.call('POST', '/designs/suggest', { descripcion: 'Una escuela de surf luminosa' });
    expect(res.status).toBe(502);
    expect(res.json.error).toEqual({ code: 'PROVIDER', message: expect.stringMatching(message) });
    expect(res.bytes.toString()).not.toContain(KEY);
    expect(res.bytes.toString()).not.toMatch(/error interno/i);
  });

  it.each(cases)('diseño libre: %s llega al proyecto', async (_name, planner, message) => {
    const app = await launch({ ...fakes(), planner });
    const id = (await app.call('POST', '/projects', { encargo: 'Vídeo para una escuela de surf', diseno: '_libre', duracionS: 20 })).json.id as string;
    await app.call('POST', `/projects/${id}/generate`);
    await app.videos.idle();
    const project = projectFile(id);
    expect(project.estado).toBe('error');
    expect(project.error).toMatch(message);
    expect(JSON.stringify(project)).not.toContain(KEY);
  });

  it('salida inválida de la IA: mensaje claro tras los reintentos', async () => {
    const f = fakes();
    f.planner.plan.mockResolvedValue({ ...goodStyle, formato: '9:16', tipografias: { titulos: 'Papyrus', texto: 'Figtree' } });
    const app = await launch(f);
    const res = await app.call('POST', '/designs/suggest', { descripcion: 'Una escuela de surf luminosa' });
    expect(res.status).toBe(502);
    expect(res.json.error.message).toMatch(/La IA no ha dado un guion válido/);
    expect(f.planner.plan).toHaveBeenCalledTimes(3);
  });

  it('sin clave de OpenAI: aviso claro', async () => {
    secrets.delete('openai');
    const res = await (await launch()).call('POST', '/designs/suggest', { descripcion: 'Una escuela de surf luminosa' });
    expect(res.json.error).toMatchObject({ code: 'NO_KEY' });
  });

  it('vista previa: un fallo del motor no sale como error interno ni filtra detalles', async () => {
    const f = fakes();
    f.renderer.still.mockRejectedValueOnce(new Error(`chrome falló en /home/x con ${KEY}`));
    const app = await launch(f);
    const bad = await app.call('POST', '/designs/preview', draft());
    expect(bad.status).toBe(502);
    expect(bad.json.error.message).toMatch(/No se ha podido dibujar la vista previa/);
    expect(bad.bytes.toString()).not.toMatch(/chrome|home|sk-/);
    f.renderer.still.mockRejectedValueOnce(new PipelineError('Ha fallado el render. Comprueba que has ejecutado "npm run setup" y vuelve a intentarlo.'));
    expect((await app.call('POST', '/designs/preview', draft())).json.error.message).toMatch(/npm run setup/);
    // Tras un fallo se puede volver a pedir.
    expect((await app.call('POST', '/designs/preview', draft())).status).toBe(200);
  });
});

describe('nombres', () => {
  it('no admite caracteres de control y evita los nombres reservados de Windows', async () => {
    const app = await launch();
    expect((await app.call('POST', '/designs', draft((d) => (d.nombre = 'Uno\u0000dos')))).status).toBe(400);
    expect((await app.call('POST', '/designs', draft((d) => (d.nombre = 'CON')))).json.folder).toBe('con-diseno');
    expect(slugify('nul')).toBe('nul-diseno');
    expect(slugify('Aux 2')).toBe('aux-2');
  });
});

describe('modelo del borrador', () => {
  it('nombres de carpeta seguros y contraste', () => {
    expect(slugify('  ¡Años Dorados! / Edición 2 ')).toBe('anos-dorados-edicion-2');
    expect(slugify('***')).toBe('diseno');
    expect(slugify('a'.repeat(100))).toHaveLength(40);
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 0);
    expect(draftToRaw(defaultDraft(), 'x').id).toBe('x');
  });
});

describe.runIf(process.env.STUDIO_TEST_RENDER === '1')('render real del editor', () => {
  it('la vista previa y un diseño libre se renderizan con el motor', async () => {
    const f = { ...fakes(), renderer: engineRenderer(1) };
    const app = await launch(f);
    const res = await app.call('POST', '/designs/preview', draft());
    expect(res.status).toBe(200);
    expect(res.bytes.subarray(1, 4).toString()).toBe('PNG');
    const id = (await app.call('POST', '/projects', { encargo: 'Una pieza para una escuela de surf', diseno: '_libre', producto: 'historia', piezas: 1, formato: 'imagen' })).json.id as string;
    await app.call('POST', `/projects/${id}/generate`);
    await app.videos.idle();
    expect(projectFile(id).estado).toBe('completado');
    expect(readFileSync(path.join(designs, '_proyectos', id, 'salidas', 'pieza-01-v1.png')).subarray(1, 4).toString()).toBe('PNG');
  }, 600_000);
});
