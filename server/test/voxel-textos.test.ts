import { describe, expect, it } from 'vitest';
import { ajustarTextos } from '../src/video/voxel-plan.js';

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
