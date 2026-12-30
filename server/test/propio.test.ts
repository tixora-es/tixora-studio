// Vídeo propio y reglas de maquetación: proveedores simulados, sin red ni créditos.
import { realPathSync } from '../src/paths.js';
import {
  CARAS, bloquesPropio, cajaCara, contraste, luminancia, margenesInterfaz, recortarPalabras, seSolapan, agruparPalabras,
  tiempoLecturaS, veloMinimo, ySubtitulo, ZONA_PERSONA, zonaTarjeta, zonaTitular, zonasEtiquetas, type VideoSpec,
} from '@studio-local/engine/spec';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { ConfigStore } from '../src/config-store.js';
import type { Design } from '../src/design.js';
import { SecretStore } from '../src/secrets.js';
import { parseProbe, sourceProblem, videoFilter, type Media, type Probe } from '../src/video/propio/media.js';
import { clip, unsaid, parsePropio, propioJsonSchema, savedPlan, type PropioContext } from '../src/video/propio/plan.js';
import { applyCorrections, phrases, punctuate, type Transcriber } from '../src/video/propio/transcript.js';
import { pngLuminance, sourceWarnings } from '../src/video/propio/warnings.js';
import type { VideoService } from '../src/video/service.js';
import type { Planner, Renderer, VoiceProvider, Word } from '../src/video/types.js';

const speech = (n: number, step = 0.5): Word[] =>
  Array.from({ length: n }, (_, i) => ({ palabra: `p${i}`, inicio: i * step, fin: i * step + 0.4 }));

// Los textos del guion de prueba constan en las indicaciones: un gráfico no puede decir otra cosa.
const SAID = 'ahorra pasos uno dos preparar idea lanzar cómo va hecho guía Palabra extraordinariamente larguísima y muchas más palabras detrás de ella Electroencefalografistasdesproporcionadísimos';

const context = (extra: Partial<PropioContext> = {}): PropioContext => ({
  design: { nombre: 'Prueba' } as Design, prompt: SAID, words: speech(60), durationS: 30, images: [], face: 'arriba', ...extra,
});

const PLAN = {
  titulo: 'Prueba',
  momentos: [
    { tipo: 'titular', desde: 0, hasta: 5, clave: 'Ahorra' },
    { tipo: 'tarjeta_lista', desde: 8, hasta: 16, titulo: 'Pasos', items: ['Uno', 'Dos'], apartado: 'Preparar' },
    { tipo: 'etiquetas', desde: 18, hasta: 24, items: [{ icono: 'idea', texto: 'Idea' }], apartado: 'Lanzar' },
    { tipo: 'pantalla', desde: 30, hasta: 38, titulo: 'Cómo va', esquema: 'flujo', items: [{ icono: 'ok', texto: 'Hecho' }] },
  ],
  claves: ['p1'],
  cierre: { palabra: '"GUIA"', desde: 55 },
};

describe('planificación de vídeo propio', () => {
  it('convierte índices de palabra en tiempos, sin solapes y nunca antes de que se diga', () => {
    const result = parsePropio(PLAN, context());
    if (!result.ok) throw new Error(result.errors.join());
    const { momentos, cierre } = result.plan;
    expect(momentos.map((m) => m.tipo)).toEqual(['titular', 'tarjeta', 'etiquetas', 'pantalla']);
    momentos.forEach((m, i) => {
      expect(m.hastaS).toBeGreaterThan(m.desdeS);
      if (i) expect(m.desdeS).toBeGreaterThanOrEqual(momentos[i - 1]!.hastaS);
      expect(m.hastaS).toBeLessThanOrEqual(cierre!.desdeS);
    });
    // La tarjeta se pide en la palabra 8 (4,0 s): entra como mucho 0,12 s antes.
    expect(momentos[1]!.desdeS).toBeGreaterThanOrEqual(4 - 0.121);
    expect(momentos[1]!.apartado).toEqual({ n: 1, total: 2, nombre: 'Preparar' });
    expect(cierre!.palabra).toBe('GUIA');
    expect(savedPlan(result.plan, 30)).toEqual(result.plan);
    expect(savedPlan(result.plan, 10)).toBeNull();
  });

  it('textos larguísimos se recortan sin partir palabras; una cifra nunca se altera', () => {
    const long = 'Palabra extraordinariamente larguísima y muchas más palabras detrás de ella';
    const result = parsePropio(
      {
        momentos: [
          { tipo: 'tarjeta_lista', desde: 0, hasta: 10, titulo: long, items: [long, 'Palabra larguísima', 'Electroencefalografistasdesproporcionadísimos'] },
          { tipo: 'tarjeta_cifra', desde: 20, hasta: 30, cifra: '1.234.567.890 €' },
        ],
        claves: [],
      },
      context(),
      true,
    );
    if (!result.ok) throw new Error(result.errors.join());
    expect(result.plan.momentos).toHaveLength(1);
    expect(clip(long, 34)).toBe('');
    expect(clip('Escribes lo que quieres, con tu inteligencia artificial de siempre', 30)).toBe('Escribes lo que quieres');
    expect(clip('Paso 1:', 28)).toBe('Paso 1');
    expect(clip('Escribe tu guion y el', 40)).toBe('Escribe tu guion');
    expect(recortarPalabras(long, 200)).toBe(long);
  });

  it('propuestas imposibles se descartan sin hacer fallar la generación en el último intento', () => {
    const raw = { momentos: [{ tipo: 'inventado' }, { tipo: 'tarjeta_captura', desde: 0, hasta: 9, adjunto: 3 }, PLAN.momentos[0]], claves: [] };
    expect(parsePropio(raw, context()).ok).toBe(false);
    const last = parsePropio(raw, context(), true);
    expect(last.ok && last.plan.momentos.length).toBe(1);
  });

  it('la IA no recibe tipos de imagen sin imágenes ni se le pide la cara si la elige el usuario', () => {
    const none = JSON.stringify(propioJsonSchema({ images: [], face: 'arriba' }));
    expect(none).not.toContain('tarjeta_captura');
    expect(none).not.toContain('"cara"');
    expect(JSON.stringify(propioJsonSchema({ images: ['a', 'b'], face: 'auto' }))).toContain('tarjeta_galeria');
  });
});

describe('el texto de los gráficos sale de lo dicho', () => {
  const said = ['escribes', 'lo', 'que', 'quieres', 'contar', 'y', 'la', 'voz'];
  it('acepta resúmenes con las mismas palabras y rechaza afirmaciones añadidas', () => {
    expect(unsaid('Paso 1: escribe tu voz', said)).toEqual([]);
    expect(unsaid('Sin límites de uso', said)).toEqual(['limites', 'uso']);
    expect(unsaid('Fácil para todos', said)).toEqual(['facil']);
  });
});

describe('reglas de maquetación', () => {
  it.each(Object.entries(CARAS))('con la cara «%s» nada la pisa y los subtítulos tienen carril', (_, cara) => {
    const face = cajaCara(cara);
    const head = zonaTitular(cara, true);
    for (const zone of [head, zonaTarjeta(cara), ...zonasEtiquetas(cara, 4)]) expect(seSolapan(face, zone)).toBe(false);
    for (const type of ['titular', 'tarjeta', 'etiquetas', null] as const) expect(ySubtitulo(cara, type)).toBeGreaterThan(face.y + face.h);
    expect(ySubtitulo(cara, 'tarjeta')).toBeLessThan(zonaTarjeta(cara).y);
  });

  it('en pantalla partida los subtítulos van encima de la tarjeta de la persona, nunca sobre su cara', () => {
    expect(ySubtitulo(CARAS.arriba, 'dividida') + 60).toBeLessThan(ZONA_PERSONA.y);
    expect(ZONA_PERSONA.y + ZONA_PERSONA.h).toBeLessThanOrEqual(1920 - 40);
  });

  it('el velo garantiza contraste aunque detrás haya blanco puro', () => {
    for (const ink of [[255, 255, 255], [255, 217, 61], [200, 242, 58]] as [number, number, number][]) {
      const velo: [number, number, number] = [16, 22, 13];
      const a = veloMinimo(ink, velo);
      const mix = velo.map((v) => v * a + 255 * (1 - a)) as [number, number, number];
      expect(contraste(luminancia(...ink), luminancia(...mix))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('márgenes de la interfaz por formato y tiempo de lectura', () => {
    expect(margenesInterfaz(1080, 1920).bottom).toBeGreaterThan(margenesInterfaz(1080, 1350).bottom);
    expect(tiempoLecturaS('Sí')).toBe(1.5);
    expect(tiempoLecturaS('a '.repeat(100))).toBe(6);
  });

  it('subtítulos: una palabra o dos líneas, cortando en puntuación y pausas', () => {
    const words = [...speech(9), { palabra: 'fin.', inicio: 8, fin: 8.4 }];
    expect(bloquesPropio(words, 'palabra')).toHaveLength(10);
    const lines = bloquesPropio(words, 'lineas');
    expect(lines.every((b) => b.palabras.length <= 7)).toBe(true);
    expect(lines.at(-1)!.palabras.map((w) => w.palabra)).toEqual(['fin.']);
  });
});

describe('entrada del cliente', () => {
  const probe = (p: Partial<Probe> = {}): Probe => ({ duracionS: 20, ancho: 1080, alto: 1920, audio: true, hdr: false, ...p });

  it('lee la rotación del móvil', () => {
    const json = JSON.stringify({ streams: [{ codec_type: 'video', width: 1920, height: 1080, side_data_list: [{ rotation: -90 }] }, { codec_type: 'audio' }], format: { duration: '12' } });
    expect(parseProbe(json)).toEqual(probe({ duracionS: 12 }));
  });

  it.each([
    [{ audio: false }, 'sonido'],
    [{ ancho: 1920, alto: 1080 }, 'horizontal'],
    [{ ancho: 1080, alto: 1080 }, 'cuadrado'],
    [{ duracionS: 100 }, 'máximo'],
    [{ duracionS: 2 }, 'corto'],
  ])('explica en lenguaje llano por qué no sirve: %o', (change, word) => {
    expect(sourceProblem(probe(change))).toContain(word);
  });

  it('convierte el HDR y recorta a 9:16', () => {
    expect(sourceProblem(probe())).toBeNull();
    expect(videoFilter(probe({ hdr: true }))).toContain('tonemap');
    expect(videoFilter(probe({ ancho: 720, alto: 1280 }))).toBe('scale=1080:1920,crop=1080:1920,format=yuv420p');
  });

  it('avisa de vídeo oscuro y silencios largos, sin bloquear', () => {
    const words = speech(10);
    expect(sourceWarnings({ words, durationS: 5.2, luminance: [0.3] })).toEqual([]);
    expect(sourceWarnings({ words, durationS: 20, luminance: [0.01] })).toHaveLength(2);
    expect(pngLuminance(Buffer.from('no es un png'))).toBeNull();
    const head = Buffer.alloc(25);
    head.writeUInt32BE(13, 0);
    head.write('IHDR', 4);
    head.writeUInt32BE(1, 8);
    head.writeUInt32BE(1, 12);
    head.set([8, 2], 16);
    const data = deflateSync(Buffer.from([0, 255, 255, 255]));
    const idat = Buffer.alloc(data.length + 12);
    idat.writeUInt32BE(data.length, 0);
    idat.write('IDAT', 4);
    data.copy(idat, 8);
    expect(pngLuminance(Buffer.concat([Buffer.alloc(8), head, idat]))).toBeCloseTo(1, 3);
  });

  it('puntuación y correcciones de la transcripción conservan los tiempos', () => {
    const words = punctuate('Hola, soy yo. Adiós.', ['Hola', 'soy', 'yo', 'Adiós'].map((palabra, i) => ({ palabra, inicio: i, fin: i + 0.5 })));
    expect(words.map((w) => w.palabra)).toEqual(['Hola,', 'soy', 'yo.', 'Adiós.']);
    const fixed = applyCorrections(words, ['Hola, soy Ana.', 'Adiós.'])!;
    expect(fixed[2]).toEqual({ palabra: 'Ana.', inicio: 2, fin: 2.5 });
    expect(phrases(fixed)).toHaveLength(2);
    expect(applyCorrections(words, ['una sola'])).toBeNull();
  });
});

// ------------------------------------------------------------------ flujo completo por la API
const TOKEN = 'token-de-prueba-0123456789';
let tmp: string;
let designs: string;
let config: ConfigStore;
let secrets: SecretStore;
const running: { server: http.Server; videos: VideoService }[] = [];

beforeEach(() => {
  tmp = realPathSync(mkdtempSync(path.join(os.tmpdir(), 'studio-propio-')));
  designs = path.join(tmp, 'disenos');
  const dir = path.join(designs, 'propio');
  mkdirSync(dir, { recursive: true });
  const type = {
    pieza: { admite: ['animacion'], ancho: 1080, alto: 1920, aspecto: '9:16' },
    zonasSeguras: { top: 0, bottom: 0, left: 0, right: 0 },
    piezas: { min: 1, max: 1, observado: { min: 1, max: 1 } },
    roles: [], serie: null, continuidad: null,
    voz: { presente: false, admitida: false, nota: '' },
    salida: ['mp4'], bucle: null, origen: 'estimado', estimado: [],
  };
  writeFileSync(path.join(dir, 'diseno.json'), JSON.stringify({
    esquema: 'tixora-diseno/1', id: 'propio', nombre: 'Tu vídeo',
    formato: { ancho: 1080, alto: 1920, fps: 30, duracionFrames: 900 },
    producto: { esquema: 'tixora-producto/1', tiposAdmitidos: ['video'], porTipo: { video: type } },
    tema: { colores: { fondo: '#101010' } },
    videoPropio: {},
  }));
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

async function launch(source: Partial<Probe> = {}) {
  const info: Probe = { duracionS: 30, ancho: 1080, alto: 1920, audio: true, hdr: false, ...source };
  const rendered: VideoSpec[] = [];
  const media: Media = {
    probe: vi.fn(async () => info),
    normalize: vi.fn(async (_s, output) => writeFileSync(output, 'base')),
    audio: vi.fn(async (_v, voice, mp3) => (writeFileSync(voice, 'voz'), writeFileSync(mp3, 'mp3'))),
    audible: vi.fn(async () => true),
    frames: vi.fn(async (_v, outputs) => outputs.forEach((o: { file: string }) => writeFileSync(o.file, 'jpg'))),
  };
  const transcriber = { transcribe: vi.fn<Transcriber['transcribe']>(async () => speech(60)) };
  const planner = { plan: vi.fn<Planner['plan']>(async () => ({ ...structuredClone(PLAN), cara: { arriba: 0.2, abajo: 0.45, izquierda: 0.3, derecha: 0.7 } })) };
  const voice = { list: vi.fn<VoiceProvider['list']>(async () => []), speak: vi.fn<VoiceProvider['speak']>() };
  const renderer: Renderer = {
    render: vi.fn<Renderer['render']>(async ({ spec, outputPath }) => (rendered.push(spec), writeFileSync(outputPath, 'mp4'))),
    still: vi.fn<Renderer['still']>(),
  };
  let port = 0;
  const app = createApp({
    config, secrets, token: TOKEN, port: () => port, webDir: path.join(tmp, 'web'), appRoot: path.join(tmp, 'app'),
    providers: { media, transcriber, planner, voice, renderer },
  });
  const server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  port = (server.address() as { port: number }).port;
  const videos = app.locals.videos as VideoService;
  videos.start();
  running.push({ server, videos });
  const base = `http://127.0.0.1:${port}`;
  const call = async (method: string, url: string, body?: unknown, type = 'application/json') => {
    const res = await fetch(`${base}/api${url}`, {
      method,
      headers: { 'x-studio-token': TOKEN, origin: base, ...(body === undefined ? {} : { 'content-type': type }) },
      body: Buffer.isBuffer(body) ? new Uint8Array(body) : body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, json: await res.json().catch(() => null) };
  };
  const create = async (extra: object = {}) => (await call('POST', '/projects', { diseno: 'propio', ...extra })).json.id as string;
  // Caja «ftyp» de un MP4.
  const upload = (id: string, bytes = Buffer.from('\0\0\0\x18ftypisom\0\0\0\0', 'latin1')) =>
    call('PUT', `/projects/${id}/source?name=yo.mp4`, bytes, 'application/octet-stream');
  return { videos, call, create, upload, rendered, media, transcriber, planner, voice };
}

describe('vídeo propio por la API', () => {
  it('sube, transcribe, planifica y monta sin ElevenLabs', async () => {
    const app = await launch();
    const id = await app.create({ encargo: SAID });
    expect((await app.call('POST', `/projects/${id}/generate`)).status).toBe(409);
    expect((await app.upload(id)).status).toBeLessThan(300);
    expect((await app.call('POST', `/projects/${id}/generate`)).status).toBe(202);
    await app.videos.idle();
    const done = (await app.call('GET', `/projects/${id}`)).json;
    expect(done).toMatchObject({ estado: 'completado', salidas: ['video-v1.mp4'] });
    expect(app.voice.speak).not.toHaveBeenCalled();
    const spec = app.rendered[0]!;
    expect(spec.propio!.momentos.length).toBeGreaterThanOrEqual(3);
    expect(spec.formato.duracionFrames).toBe(900);
    expect(app.planner.plan.mock.calls[0]![0].images).toHaveLength(3);
  });

  it('con revisión: espera, corrige y monta sin volver a transcribir', async () => {
    const app = await launch();
    const id = await app.create({ revisarTexto: true, cara: 'centro' });
    await app.upload(id);
    await app.call('POST', `/projects/${id}/generate`);
    await app.videos.idle();
    expect((await app.call('GET', `/projects/${id}`)).json.estado).toBe('revision');
    expect(app.planner.plan).not.toHaveBeenCalled();
    const transcript = (await app.call('GET', `/projects/${id}/transcript`)).json;
    const texts = transcript.frases.map((f: { texto: string }) => f.texto);
    expect((await app.call('PUT', `/projects/${id}/transcript`, { frases: texts })).status).toBeLessThan(300);
    await app.videos.idle();
    expect((await app.call('GET', `/projects/${id}`)).json.estado).toBe('completado');
    expect(app.transcriber.transcribe).toHaveBeenCalledTimes(1);
  });

  it('rechaza al subir un vídeo horizontal o un fichero que no es vídeo', async () => {
    const app = await launch({ ancho: 1920, alto: 1080 });
    const id = await app.create();
    const wide = await app.upload(id);
    expect(wide.status).toBe(422);
    expect(wide.json.error.message).toContain('horizontal');
    expect((await app.upload(id, Buffer.from('esto no es un vídeo'))).status).toBeGreaterThanOrEqual(400);
    expect(existsSync(path.join(designs, '_proyectos', id, 'original.mp4'))).toBe(false);
  });
});

describe('subtítulos de una palabra', () => {
  it('nunca deja un artículo o una conjunción solos', () => {
    const w = ['El', 'vídeo', 'o', 'la', 'historia'].map((palabra, i) => ({ palabra, inicio: i * 0.3, fin: i * 0.3 + 0.25 }));
    expect(agruparPalabras(w, { palabrasPorBloque: 1, maxCaracteres: 1 }).map((b) => b.texto)).toEqual(['El vídeo', 'o la historia']);
    expect(bloquesPropio(w, 'pildora').map((b) => b.palabras.map((p) => p.palabra).join(' '))).toEqual(['El vídeo', 'o la historia']);
  });
});
