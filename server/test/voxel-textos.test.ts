import { describe, expect, it } from 'vitest';
import { ajustarIds, ajustarTextos, repararEscena } from '../src/video/voxel-plan.js';

describe('ajustarTextos', () => {
  it('recorta las líneas largas y quita el texto de los modelos que no lo admiten', () => {
    const escena = ajustarTextos({
      objetos: [
        { id: 'a', modelo: 'pantalla', lineas: ['Pan recién hecho cada mañana'] },
        { id: 'b', modelo: 'receta', lineas: ['Harina'] },
      ],
      etiquetas: [{ texto: 'Encárgalo por WhatsApp y recógelo', objeto: 'a' }],
    }) as { objetos: { lineas?: string[] }[]; etiquetas: { texto: string }[] };
    expect(escena.objetos[0]!.lineas).toEqual(['Pan recién hecho']);
    expect(escena.objetos[1]).not.toHaveProperty('lineas');
    expect(escena.etiquetas[0]!.texto.length).toBeLessThanOrEqual(24);
  });
});

describe('ajustarIds', () => {
  it('normaliza definiciones y referencias sin tocar los números', () => {
    expect(ajustarIds({ modelos: [{ id: 'Pan-Masa' }], objetos: [{ id: 'Báscula 1', modelo: 'Pan-Masa', sobre: 'Mesa' }], camara: [{ desde: 0, mirar: ['Báscula 1'] }] })).toEqual({
      modelos: [{ id: 'pan_masa' }],
      objetos: [{ id: 'bascula_1', modelo: 'pan_masa', sobre: 'mesa' }],
      camara: [{ desde: 0, mirar: ['bascula_1'] }],
    });
  });
});

describe('repararEscena', () => {
  it('quita las referencias a objetos que no existen y los de modelos inventados', () => {
    const escena = repararEscena({
      modelos: [],
      objetos: [
        { id: 'a', modelo: 'mesa' },
        { id: 'b', modelo: 'silla' },
        { id: 'c', modelo: 'panel' },
        { id: 'd', modelo: 'nada' },
      ],
      camara: [{ desde: 0, mirar: ['a', 'd', 'zz'], zoom: 3 }],
      etiquetas: [{ texto: 'x', objeto: 'd' }],
    }) as { objetos: { id: string }[]; camara: { mirar: string[] }[]; etiquetas: unknown[] };
    expect(escena.objetos.map((o) => o.id)).toEqual(['a', 'b', 'c']);
    expect(escena.camara[0]!.mirar).toEqual(['a']);
    expect(escena.etiquetas).toEqual([]);
  });
});
