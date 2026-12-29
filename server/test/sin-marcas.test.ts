import { describe, expect, it } from 'vitest';
import { sinMarcas } from '../src/video/generate.js';

describe('sinMarcas', () => {
  it('quita las llaves y asteriscos de marcado en todos los textos', () => {
    expect(sinMarcas({ escenas: [{ titular: 'Pan de {{masa madre}} **hoy**', n: 2, x: null }] })).toEqual({
      escenas: [{ titular: 'Pan de masa madre hoy', n: 2, x: null }],
    });
  });
});
