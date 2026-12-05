// Fixtures sintéticos: ningún material real entra en el repositorio.
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { relativePathError } from '../src/design-files.js';
import { loadDesign } from '../src/design.js';
import { assertLocalPath } from '../src/folders.js';
import { DesignLibrary } from '../src/library.js';
import { realPathSync } from '../src/paths.js';
import { MAX_SVG_INPUT, sanitizeSvg } from '../src/svg.js';

let tmp: string;
let root: string;
beforeEach(() => {
  tmp = realPathSync(mkdtempSync(path.join(os.tmpdir(), 'studio-ds-')));
  root = path.join(tmp, 'disenos');
  mkdirSync(root);
});
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1" onload="x()"><script>alert(1)</script><rect width="1" height="1"/></svg>';

function sample(id: string) {
  return {
    esquema: 'tixora-diseno/1',
    id,
    nombre: 'Estilo de prueba',
    formato: { ancho: 1080, alto: 1920, fps: 30, duracionFrames: 300 },
    producto: {
      esquema: 'tixora-producto/1',
      tiposAdmitidos: ['video'],
      porTipo: {
        video: {
          pieza: { admite: ['animacion'], ancho: 1080, alto: 1920, aspecto: '9:16' },
          zonasSeguras: { top: 0, bottom: 0, left: 0, right: 0 },
          piezas: { min: 1, max: 1, observado: { min: 1, max: 1 } },
          roles: [], serie: null, continuidad: null,
          voz: { presente: false, admitida: true, nota: '' },
          salida: ['mp4'], bucle: null, origen: 'estimado', estimado: [],
        },
      },
    },
    tema: { colores: { fondo: '#ffffff' }, fuentes: [{ familia: 'Prueba', src: 'fuentes/a.woff2' }] },
    logo: { srcClaro: 'marca/logo.svg' },
    audio: { efectos: [{ tipo: 'pop', src: 'audio/pop.wav', enS: 1 }] },
    recursos: { clipFondo: { srcOpcional: 'clip/fondo.mp4' } },
  };
}

function write(id: string, edit: (d: any) => void = () => {}) {
  const dir = path.join(root, id);
  for (const sub of ['fuentes', 'marca', 'audio', 'muestras']) mkdirSync(path.join(dir, sub), { recursive: true });
  writeFileSync(path.join(dir, 'fuentes', 'a.woff2'), 'x');
  writeFileSync(path.join(dir, 'audio', 'pop.wav'), 'x');
  writeFileSync(path.join(dir, 'marca', 'logo.svg'), SVG);
  writeFileSync(path.join(dir, 'muestras', 'm1.jpg'), 'jpg');
  writeFileSync(path.join(dir, 'muestras', 'nota.html'), '<script></script>');
  const data = sample(id);
  edit(data);
  writeFileSync(path.join(dir, 'diseno.json'), JSON.stringify(data));
  return dir;
}
const errorsOf = async (id: string) => (await loadDesign(root, id)).errors.join('\n');

describe('carga de diseños', () => {
  it('carga uno válido, conserva rutas relativas y solo lista imágenes', async () => {
    write('bueno');
    const loaded = await loadDesign(root, 'bueno');
    expect(loaded.errors).toEqual([]);
    expect(loaded.design!.tema.fuentes[0]!.src).toBe('fuentes/a.woff2');
    expect(loaded.design!.audio.efectos[0]!.src).toBe('audio/pop.wav');
    expect(loaded.design!.logo.srcClaro).toBe('marca/logo.svg');
    expect(loaded.samples).toEqual(['muestras/m1.jpg']);
  });

  it.each([
    ['esquema', (d: any) => (d.esquema = 'otro/9'), /esquema/],
    ['color', (d: any) => (d.tema.colores.fondo = 'red;}'), /tema\.colores\.fondo/],
    ['producto', (d: any) => (d.producto.porTipo.video.piezas.max = 11), /producto\.porTipo\.video\.piezas\.max/],
    ['campo extra en producto', (d: any) => (d.producto.codigo = 'x'), /producto/],
    ['tipo sin datos', (d: any) => d.producto.tiposAdmitidos.push('carrusel'), /porTipo\.carrusel/],
    ['id distinto', (d: any) => (d.id = 'otro'), /no coincide/],
    ['fichero que falta', (d: any) => (d.tema.fuentes[0].src = 'fuentes/no.woff2'), /no existe/],
    ['extensión', (d: any) => (d.audio.efectos[0].src = 'audio/pop.sh'), /no admitido/],
    ['..', (d: any) => (d.logo.srcClaro = '../otro/logo.svg'), /logo\.srcClaro/],
    ['URL', (d: any) => (d.tema.fuentes[0].src = 'http://evil.test/a.woff2'), /ruta relativa/],
    ['ruta absoluta', (d: any) => (d.audio.efectos[0].src = '/etc/pop.wav'), /relativa/],
  ])('explica el error: %s', async (_name, edit, message) => {
    write('malo', edit);
    const loaded = await loadDesign(root, 'malo');
    expect(loaded.design).toBeNull();
    expect(loaded.errors.join('\n')).toMatch(message);
    expect(loaded.errors.join('\n')).not.toContain(tmp);
  });

  it('JSON roto, ausente o demasiado grande', async () => {
    const dir = write('roto');
    writeFileSync(path.join(dir, 'diseno.json'), '{');
    expect(await errorsOf('roto')).toMatch(/JSON válido/);
    writeFileSync(path.join(dir, 'diseno.json'), ' '.repeat(600 * 1024));
    expect(await errorsOf('roto')).toMatch(/supera/);
    rmSync(path.join(dir, 'diseno.json'));
    expect(await errorsOf('roto')).toMatch(/no existe/);
  });

  it('rutas no admisibles', () => {
    for (const bad of ['', '..', 'a/../b', './a', 'a//b', 'C:/x', 'a\\b', '\\\\srv\\x', 'data:x', 'a\0']) {
      expect(relativePathError(bad), bad).not.toBeNull();
    }
    expect(relativePathError('fuentes/a..b.woff2')).toBeNull();
  });

  it.skipIf(process.platform === 'win32')('no sigue enlaces que salen del diseño o de la carpeta', async () => {
    const secret = path.join(tmp, 'secreto');
    mkdirSync(secret);
    writeFileSync(path.join(secret, 'a.woff2'), 'x');
    writeFileSync(path.join(secret, 'diseno.json'), '{}');
    writeFileSync(path.join(secret, 'x.jpg'), 'x');

    const dir = write('enlaces');
    rmSync(path.join(dir, 'fuentes', 'a.woff2'));
    symlinkSync(path.join(secret, 'a.woff2'), path.join(dir, 'fuentes', 'a.woff2'));
    symlinkSync(path.join(secret, 'x.jpg'), path.join(dir, 'muestras', 'z.jpg'));
    const loaded = await loadDesign(root, 'enlaces');
    expect(loaded.errors.join()).toMatch(/sale de la carpeta/);
    expect(loaded.samples).toEqual(['muestras/m1.jpg']);

    const json = write('json-fuera');
    rmSync(path.join(json, 'diseno.json'));
    symlinkSync(path.join(secret, 'diseno.json'), path.join(json, 'diseno.json'));
    expect(await errorsOf('json-fuera')).toMatch(/sale de la carpeta/);

    symlinkSync(secret, path.join(root, 'carpeta-fuera'));
    expect(await errorsOf('carpeta-fuera')).toMatch(/enlace que sale/);
  });
});

describe('un diseño hostil no tumba la biblioteca', () => {
  const nested = '['.repeat(100_000) + ']'.repeat(100_000);

  it.each(['estructura', 'clave_desconocida', 'recursos'])('JSON muy anidado en %s', async (key) => {
    write('bueno');
    const dir = write('hondo');
    const json = JSON.stringify({ ...sample('hondo'), [key]: { x: 0 } }).replace('"x":0', `"x":${nested}`);
    writeFileSync(path.join(dir, 'diseno.json'), json);
    const { designs } = await new DesignLibrary(() => root, []).list();
    expect(designs.map((d) => [d.folder, d.ok])).toEqual([['bueno', true], ['hondo', false]]);
    expect(designs[1]!.errors.join()).toMatch(/niveles/);
  });

  it('un fallo inesperado queda en su diseño', async () => {
    // Un nombre imposible provoca una excepción dentro de la carga.
    await expect(loadDesign(root, 'a\0b')).resolves.toMatchObject({ design: null });
    await expect(loadDesign(root, null as unknown as string)).resolves.toMatchObject({ design: null });
  });
});

describe('SVG: coste acotado', () => {
  const fill = (unit: string) => unit.repeat(Math.floor((MAX_SVG_INPUT - 100) / unit.length));
  it.each(['url( ', 'url(" ', 'url(#a', '/* ', '/**/', 'src ', '\\a '])('CSS con %j repetido', (unit) => {
    for (const svg of [`<svg><style>${fill(unit)}</style></svg>`, `<svg><rect style='${fill(unit)}'/></svg>`]) {
      const start = performance.now();
      sanitizeSvg(svg);
      expect(performance.now() - start).toBeLessThan(1500);
    }
  });
  it('rechaza SVG grandes', () => {
    expect(() => sanitizeSvg(`<svg>${' '.repeat(MAX_SVG_INPUT)}</svg>`)).toThrow(/supera/);
  });
  it('sigue admitiendo url(#id) con y sin comillas', () => {
    for (const value of ['url(#g)', "url('#g')", 'url( "#g" )']) {
      expect(sanitizeSvg(`<svg><style>a{fill:${value}}</style></svg>`).toString()).toContain('#g');
    }
  });
});

describe('biblioteca', () => {
  const library = () => new DesignLibrary(() => root, []);

  it('lista válidos e inválidos e ignora _proyectos', async () => {
    write('uno');
    write('dos', (d) => delete d.nombre);
    mkdirSync(path.join(root, '_proyectos', 'p'), { recursive: true });
    const { designs } = await library().list();
    expect(designs.map((d) => [d.folder, d.ok])).toEqual([['dos', false], ['uno', true]]);
  });
  it('encuentra la subcarpeta disenos de un ZIP descomprimido entero', async () => {
    write('uno');
    expect((await new DesignLibrary(() => tmp, []).list()).designs).toHaveLength(1);
  });
  it('sin carpeta elegida lo dice', async () => {
    await expect(new DesignLibrary(() => undefined, []).list()).rejects.toMatchObject({ code: 'NO_DESIGNS_DIR' });
  });
  it('sirve imágenes saneadas y nada más', async () => {
    write('uno');
    const svg = await library().image('uno', 'marca/logo.svg');
    expect(svg.type).toBe('image/svg+xml');
    expect(svg.body.toString()).not.toMatch(/script|onload|alert/);
    for (const [folder, file] of [
      ['uno', 'diseno.json'], ['uno', 'marca/../diseno.json'], ['uno', 'muestras/nota.html'], ['uno', 'audio/pop.wav'],
      ['..', 'muestras/m1.jpg'], ['uno/..', 'muestras/m1.jpg'], ['uno', ['muestras/m1.jpg']],
    ] as const) {
      await expect(library().image(folder as string, file), String(file)).rejects.toMatchObject({ status: 404 });
    }
  });
});

describe('SVG: CSS troceado', () => {
  it.each([
    '<style>@imp<![CDATA[ort "http://evil.test/a.css";]]></style>',
    '<style>rect{fill:u<!-- -->rl(http://evil.test/x)}</style>',
    '<style>@imp<g/>ort "http://evil.test/a.css";</style>',
  ])('no deja pasar %s', (style) => {
    expect(sanitizeSvg(`<svg>${style}</svg>`).toString()).not.toMatch(/evil/);
  });
});

describe('rutas de red en Windows (P1)', () => {
  it.each(['\\\\localhost\\C$\\x', '\\\\?\\C:\\x', '//servidor/recurso', '\\\\.\\C:\\x'])('rechaza %s', (value) => {
    expect(() => assertLocalPath(value, 'win32')).toThrow(/red/);
  });
  it('admite rutas con unidad y no afecta a otros sistemas', () => {
    expect(() => assertLocalPath('C:\\Users\\u', 'win32')).not.toThrow();
    expect(() => assertLocalPath('//tmp/x', 'linux')).not.toThrow();
  });
});

describe('raíz no canónica (regresión Windows: nombres cortos 8.3)', () => {
  it('una carpeta de diseños dada por un enlace o ruta distinta de la real sigue cargando', async () => {
    const real = path.join(tmp, 'real-root');
    mkdirSync(path.join(real, 'ok'), { recursive: true });
    writeFileSync(path.join(real, 'ok', 'diseno.json'), '{}');
    const alias = path.join(tmp, 'alias-root');
    try {
      symlinkSync(real, alias, 'junction');
    } catch {
      return;
    }
    const { loadDesign } = await import('../src/design.js');
    const loaded = await loadDesign(alias, 'ok');
    expect(loaded.errors.join(' ')).not.toMatch(/enlace que sale/);
  });

  it('realPathSync devuelve la misma ruta que fs.promises.realpath', async () => {
    const { realpath } = await import('node:fs/promises');
    expect(realPathSync(tmp)).toBe(await realpath(tmp));
  });
});
