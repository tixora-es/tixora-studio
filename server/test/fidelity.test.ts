// Fidelidad 2D: maquetas, bucle, sonidos, continuidad y ajustes de estilo. Sin render ni proveedores.
import { COMPONENTES_META, eventosDe, MAQUETAS, salidaBucle, validateSpec } from '@studio-local/engine/spec';
import { describe, expect, it } from 'vitest';
import { parseLoose, type Design } from '../src/design.js';
import { assemblePiece, duckingEnvelope, type PieceInput } from '../src/video/assemble.js';
import { strictify } from '../src/video/json-schema.js';
import { planJsonSchema } from '../src/video/plan.js';
import type { Piece } from '../src/video/series-plan.js';

const type = (bucle: object | null, mecanismos: string[] = []) => ({
  pieza: { admite: ['animacion', 'imagen'], ancho: 1080, alto: 1920, aspecto: '9:16', duracionS: 15 },
  zonasSeguras: { top: 200, bottom: 260, left: 60, right: 60, franjaLibreY: { desde: 1330, hasta: 1600 } },
  piezas: { min: 1, max: 10, observado: { min: 1, max: 10 } },
  roles: [], serie: null,
  continuidad: { mecanismos: mecanismos.map((id) => ({ id, descripcion: id === 'desliza' ? 'texto y pestaña' : id, origen: 'estimado' })) },
  voz: { presente: false, admitida: false, nota: '' },
  salida: ['mp4', 'png'], bucle, origen: 'estimado', estimado: [],
});

const design: Design = parseLoose({
  esquema: 'tixora-diseno/1', id: 'prueba', nombre: 'Prueba',
  formato: { ancho: 1080, alto: 1920, fps: 30, duracionFrames: 450 },
  producto: {
    esquema: 'tixora-producto/1', tiposAdmitidos: ['historia', 'carrusel'],
    porTipo: {
      historia: type({ periodoS: 5, repeticiones: 3, perfecto: true }),
      carrusel: type(null, ['desliza', 'etiqueta-superior']),
    },
  },
  tema: {},
  logo: { modo: 'todas', iconoClaro: 'marca/s.png', iconoOscuro: 'marca/s.png' },
  audio: {
    efectos: [{ tipo: 'clic', src: 'audio/tick.wav', enS: 1, volumen: 0.3 }],
    recursosExtra: [{ src: 'audio/ding.wav' }],
  },
});

const piece: Piece = {
  tipo: 'animacion',
  resumen: '',
  etiqueta: 'Guía',
  escenas: [{
    componente: 'checklist', props: { items: ['Uno', 'Dos', 'Tres'] }, adornos: { pista: 'Desliza' },
    narracion: '', duracionS: 4, fondo: 'fondo', medios: [],
  }],
};

const input = (extra: Partial<PieceInput> = {}): PieceInput => ({
  type: 'historia', piece, n: 1, total: 1, role: null, numbering: false, durationS: 15, design,
  voice: null, music: true, subtitles: false, media: [], asset: (p) => `http://127.0.0.1:1/${p}`, ...extra,
});

describe('bucle y sonidos', () => {
  it('repite el periodo del diseño y coloca los sonidos en cada vuelta', () => {
    const spec = assemblePiece(input());
    expect(spec.bucle).toEqual({ periodoS: 5, repeticiones: 3 });
    expect(spec.formato.duracionFrames).toBe(450);
    expect(spec.escenas.at(-1)!.hastaS).toBe(5);
    expect(spec.franjaLibre).toEqual({ desde: 1330, hasta: 1600 });
    expect(spec.escenas[0]!.adornos).toEqual({ pista: 'Desliza' });
    // 3 marcas (tick) y un cierre (ding) por vuelta; el ding sale de `recursosExtra`.
    expect(spec.audio.efectos).toHaveLength(12);
    const dings = spec.audio.efectos.filter((e) => e.tipo === 'ding');
    expect(dings.map((e) => Math.round((e.enS % 5) * 10))).toEqual([38, 38, 38]);
    expect(dings[0]!.src).toContain('ding.wav');
    expect(spec.logo.monocromoEnOscuro).toBe(true);
  });

  it.each([2, 3])('con %i escenas, cada maqueta reparte sus eventos dentro de la suya y se desvanece al final de la vuelta', (n) => {
    const scene = { ...piece.escenas[0]!, props: { items: ['Uno', 'Dos', 'Tres', 'Cuatro'] } };
    const spec = assemblePiece(input({ piece: { ...piece, escenas: Array.from({ length: n }, () => scene) } }));
    expect(spec.escenas).toHaveLength(n);
    // Por vuelta y escena: 4 marcas y un cierre, en los instantes que dibuja el motor.
    const expected = [0, 1, 2].flatMap((lap) =>
      spec.escenas.flatMap((s) =>
        eventosDe(s.componente, s.props, s.hastaS - s.desdeS).map((e) => {
          expect(e.enS).toBeLessThan(s.hastaS - s.desdeS);
          return lap * 5 + s.desdeS + e.enS;
        }),
      ),
    );
    expect(expected).toHaveLength(3 * n * 5);
    expect(spec.audio.efectos).toHaveLength(expected.length);
    spec.audio.efectos.forEach((e, i) => expect(e.enS).toBeCloseTo(expected[i]!, 2));
    const last = spec.escenas.at(-1)!;
    expect(salidaBucle(5, last.desdeS, last.hastaS - last.desdeS)).toBe(0);
    expect(salidaBucle(5, last.desdeS, 0)).toBe(1);
  });

  it('sin bucle en imágenes, con voz o si la duración no llega a un periodo', () => {
    expect(assemblePiece(input({ piece: { ...piece, tipo: 'imagen' } })).bucle).toBeUndefined();
    expect(assemblePiece(input({ durationS: 3 })).bucle).toBeUndefined();
    const words = [{ palabra: 'hola', inicio: 0, fin: 1 }];
    const voiced = { ...piece, escenas: [{ ...piece.escenas[0]!, narracion: 'hola' }] };
    expect(assemblePiece(input({ piece: voiced, voice: { src: 'http://127.0.0.1:1/v', words } })).bucle).toBeUndefined();
  });

  it('el bucle exige escenas de un periodo exacto', () => {
    const spec = assemblePiece(input());
    expect(validateSpec({ ...spec, bucle: { periodoS: 6, repeticiones: 2 } }).ok).toBe(false);
  });

  it('el carrusel lleva pestaña, puntos cuadrados, etiqueta y ningún sonido de maqueta', () => {
    const spec = assemblePiece(input({ type: 'carrusel', piece: { ...piece, tipo: 'imagen' }, n: 2, total: 4, numbering: true }));
    expect(spec.serie).toMatchObject({ pestana: true, puntos: 'cuadrados', etiqueta: 'Guía', desliza: true });
    expect(spec.audio.efectos).toEqual([]);
  });

  it('el ducking admite niveles exactos', () => {
    const points = duckingEnvelope([{ palabra: 'a', inicio: 1, fin: 2 }], 0.5, { hablando: 0.42, huecos: 0.62 });
    expect(points.map((p) => p.vol)).toEqual([0.62, 0.42, 0.42, 0.62]);
  });
});

describe('maquetas', () => {
  it('están en el catálogo y en el esquema estricto del plan', () => {
    const schema = JSON.stringify(planJsonSchema({ media: [] } as never));
    for (const m of MAQUETAS) {
      expect(COMPONENTES_META[m.id]).toBe(m);
      expect(schema).toContain(`"${m.id}"`);
    }
    expect(strictify({ type: 'object', properties: {} })).toMatchObject({ additionalProperties: false });
  });

  it('sus eventos caben en la escena, también en periodos cortos', () => {
    const many = Array.from({ length: 6 }, () => 'x');
    const props = { items: many, mensajes: many, citas: many, resultados: many, frases: many, errores: many, campos: many, pasos: many, despues: many, confirmacion: 'ok', resultado: 'ok' };
    for (const { id } of MAQUETAS) {
      for (const seconds of [2, 5, 15]) {
        for (const e of eventosDe(id, props, seconds)) expect(e.enS).toBeLessThan(seconds);
      }
    }
  });
});
