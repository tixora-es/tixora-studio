// Avisos sobre el vídeo del usuario: no impiden montarlo, se cuentan en lenguaje llano.
import { inflateSync } from 'node:zlib';
import { luminancia } from '@studio-local/engine/spec';
import type { Word } from '../types.js';

/** Luminancia media (0–1) de un PNG de 8 bits sin entrelazar, o null si no se entiende. */
export function pngLuminance(buffer: Buffer): number | null {
  let at = 8;
  let width = 0;
  let height = 0;
  let channels = 0;
  const data: Buffer[] = [];
  while (at + 8 <= buffer.length) {
    const size = buffer.readUInt32BE(at);
    const type = buffer.toString('ascii', at + 4, at + 8);
    const body = buffer.subarray(at + 8, at + 8 + size);
    if (type === 'IHDR') {
      [width, height] = [body.readUInt32BE(0), body.readUInt32BE(4)];
      channels = body[8] === 8 && body[12] === 0 ? (body[9] === 2 ? 3 : body[9] === 6 ? 4 : 0) : 0;
    }
    if (type === 'IDAT') data.push(body);
    at += size + 12;
  }
  if (!channels || !data.length) return null;
  const raw = inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const px = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!;
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? px[y * stride + i - channels]! : 0;
      const b = y ? px[(y - 1) * stride + i]! : 0;
      const c = y && i >= channels ? px[(y - 1) * stride + i - channels]! : 0;
      const p = a + b - c;
      const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      px[y * stride + i] = (raw[y * (stride + 1) + 1 + i]! + [0, a, b, (a + b) >> 1, paeth][filter]!) & 255;
    }
  }
  let total = 0;
  for (let i = 0; i < px.length; i += channels) total += luminancia(px[i]!, px[i + 1]!, px[i + 2]!);
  return total / (width * height);
}

/** Por debajo, la imagen se ve apagada en un móvil. */
const DARK = 0.04;
const LONG_PAUSE_S = 3;

export function sourceWarnings(o: { words: Word[]; durationS: number; luminance: number[] }): string[] {
  const out: string[] = [];
  if (o.luminance.length && o.luminance.reduce((a, b) => a + b, 0) / o.luminance.length < DARK) {
    out.push('El vídeo se ve muy oscuro. Los textos se leerán, pero quedará mejor si lo grabas con más luz.');
  }
  const edges = [{ fin: 0 }, ...o.words, { inicio: o.durationS }] as Partial<Word>[];
  const pause = Math.max(0, ...edges.slice(1).map((w, i) => w.inicio! - edges[i]!.fin!));
  if (pause >= LONG_PAUSE_S) out.push(`Hay un silencio de ${Math.round(pause)} s. Si no es a propósito, recórtalo antes de subir el vídeo.`);
  return out;
}
