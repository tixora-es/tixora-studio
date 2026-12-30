// Transcripción con marcas de tiempo por palabra, puntuación y correcciones del usuario.
import { providerJson, type HttpOptions } from '../http.js';
import { PipelineError, type Word } from '../types.js';

export const TRANSCRIBE_MODEL = 'whisper-1';

export interface Transcriber {
  transcribe(request: { apiKey: string; audio: Buffer; signal: AbortSignal }): Promise<Word[]>;
}

const clean = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Las marcas por palabra llegan sin puntuación: se recupera del texto completo, en orden. */
export function punctuate(text: string, words: Word[]): Word[] {
  const tokens = text.split(/\s+/).filter(clean);
  let from = 0;
  return words.map((word) => {
    const key = clean(word.palabra);
    // Ventana corta: si no encaja, se deja la palabra como llegó.
    for (let i = from; key && i < Math.min(tokens.length, from + 6); i++) {
      if (clean(tokens[i]!) === key) {
        from = i + 1;
        return { ...word, palabra: tokens[i]!.slice(0, 80) };
      }
    }
    return word;
  });
}

export function parseTranscription(json: unknown): Word[] {
  const data = (json ?? {}) as { text?: unknown; words?: { word?: unknown; start?: unknown; end?: unknown }[] };
  const words = (data.words ?? []).flatMap((w) => {
    const palabra = String(w.word ?? '').trim();
    const inicio = Number(w.start);
    const fin = Number(w.end);
    if (!palabra || !Number.isFinite(inicio) || !Number.isFinite(fin) || inicio < 0) return [];
    return [{ palabra: palabra.slice(0, 80), inicio, fin: Math.max(fin, inicio + 0.05) }];
  });
  return punctuate(String(data.text ?? ''), words);
}

export function openAiTranscriber(options: HttpOptions & { baseUrl?: string } = {}): Transcriber {
  const base = options.baseUrl ?? 'https://api.openai.com';
  return {
    async transcribe({ apiKey, audio, signal }) {
      const form = new FormData();
      form.set('file', new Blob([new Uint8Array(audio)], { type: 'audio/mpeg' }), 'audio.mp3');
      form.set('model', TRANSCRIBE_MODEL);
      form.set('response_format', 'verbose_json');
      form.append('timestamp_granularities[]', 'word');
      form.append('timestamp_granularities[]', 'segment');
      const json = await providerJson('OpenAI', `${base}/v1/audio/transcriptions`, { method: 'POST', headers: { authorization: `Bearer ${apiKey}` }, body: form, signal }, options);
      return parseTranscription(json);
    },
  };
}

export const NO_SPEECH = 'No se oye a nadie hablar en el vídeo. Sube uno en el que hables a cámara.';

export function assertSpeech(words: Word[]): Word[] {
  if (words.length < 3) throw new PipelineError(NO_SPEECH);
  return words;
}

export interface Phrase {
  texto: string;
  inicio: number;
  fin: number;
}

function group(words: Word[]): Word[][] {
  const out: Word[][] = [];
  let current: Word[] = [];
  for (const word of words) {
    const last = current.at(-1);
    if (last && (/[.!?…]$/.test(last.palabra) || word.inicio - last.fin > 0.6 || current.length >= 14)) {
      out.push(current);
      current = [];
    }
    current.push(word);
  }
  if (current.length) out.push(current);
  return out;
}

/** Frases para revisar en pantalla. */
export const phrases = (words: Word[]): Phrase[] =>
  group(words).map((g) => ({ texto: g.map((w) => w.palabra).join(' '), inicio: g[0]!.inicio, fin: g.at(-1)!.fin }));

/**
 * Aplica las frases corregidas. Con el mismo número de palabras se conservan los tiempos exactos;
 * si cambia, el tramo de la frase se reparte según la longitud de cada palabra.
 */
export function applyCorrections(words: Word[], texts: string[]): Word[] | null {
  const groups = group(words);
  if (texts.length !== groups.length) return null;
  return groups.flatMap((old, i) => {
    const tokens = texts[i]!.split(/\s+/).filter(Boolean).map((t) => t.slice(0, 80));
    if (tokens.length === old.length) return old.map((w, j) => ({ ...w, palabra: tokens[j]! }));
    const start = old[0]!.inicio;
    const span = old.at(-1)!.fin - start;
    const total = tokens.reduce((n, t) => n + t.length, 0);
    let done = 0;
    return tokens.map((palabra) => {
      const inicio = start + (span * done) / total;
      done += palabra.length;
      return { palabra, inicio: round(inicio), fin: round(start + (span * done) / total) };
    });
  });
}

const round = (n: number) => Math.round(n * 1000) / 1000;
