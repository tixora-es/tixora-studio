// Voz con ElevenLabs. Las voces son las de la cuenta del usuario.
import { wrongProvider } from '../secrets.js';
import { providerJson, type HttpOptions } from './http.js';
import { PipelineError, type VoiceProvider, type Word } from './types.js';

export const VOICE_ID = /^[A-Za-z0-9_-]{5,60}$/;
const MODEL = 'eleven_multilingual_v2';

/** Alineación por carácter a palabras (rachas sin espacios). */
export function charsToWords(characters: string[], starts: number[], ends: number[]): Word[] {
  const words: Word[] = [];
  let current: Word | null = null;
  for (let i = 0; i < Math.min(characters.length, starts.length, ends.length); i++) {
    const char = characters[i]!;
    if (/^\s*$/.test(char)) {
      current = null;
    } else if (current) {
      current.palabra += char;
      current.fin = Math.max(current.fin, ends[i]!);
    } else {
      current = { palabra: char, inicio: starts[i]!, fin: ends[i]! };
      words.push(current);
    }
  }
  return words;
}

export function elevenLabsVoice(options: HttpOptions & { baseUrl?: string } = {}): VoiceProvider {
  const base = options.baseUrl ?? 'https://api.elevenlabs.io';
  /** Una clave ya guardada en el campo equivocado: se explica sin enviarla a otro proveedor. */
  const assertOwnKey = (apiKey: string) => {
    const wrong = wrongProvider('elevenlabs', apiKey);
    if (wrong) throw new PipelineError(`${wrong} Cámbiala en Ajustes.`);
  };
  return {
    async check(apiKey) {
      assertOwnKey(apiKey);
      // Listar voces no gasta créditos y es justo lo que la aplicación necesita para elegir voz.
      await providerJson(
        'ElevenLabs',
        `${base}/v1/voices`,
        { headers: { 'xi-api-key': apiKey } },
        { ...options, timeoutMs: options.timeoutMs ?? 10_000 },
        0,
      );
    },
    async list(apiKey, signal) {
      assertOwnKey(apiKey);
      const json = (await providerJson(
        'ElevenLabs',
        `${base}/v1/voices`,
        { headers: { 'xi-api-key': apiKey }, signal: signal ?? null },
        { ...options, timeoutMs: options.timeoutMs ?? 30_000 },
      )) as { voices?: { voice_id?: unknown; name?: unknown }[] };
      return (json.voices ?? []).flatMap((v) =>
        typeof v.voice_id === 'string' && VOICE_ID.test(v.voice_id)
          ? [{ id: v.voice_id, nombre: String(v.name ?? v.voice_id).slice(0, 100) }]
          : [],
      );
    },
    async speak({ apiKey, voiceId, text, signal }) {
      assertOwnKey(apiKey);
      if (!VOICE_ID.test(voiceId)) throw new PipelineError('La voz elegida no es válida.');
      const json = (await providerJson(
        'ElevenLabs',
        `${base}/v1/text-to-speech/${voiceId}/with-timestamps?output_format=mp3_44100_128`,
        {
          method: 'POST',
          headers: { 'xi-api-key': apiKey, 'content-type': 'application/json' },
          body: JSON.stringify({ text, model_id: MODEL }),
          signal,
        },
        options,
        // Un reintento tras un fallo de red podría cobrar dos veces el mismo texto.
        0,
      )) as {
        audio_base64?: string;
        alignment?: { characters?: string[]; character_start_times_seconds?: number[]; character_end_times_seconds?: number[] } | null;
      };
      const a = json.alignment;
      const words = charsToWords(a?.characters ?? [], a?.character_start_times_seconds ?? [], a?.character_end_times_seconds ?? []);
      if (!json.audio_base64 || !words.length) throw new PipelineError('ElevenLabs ha devuelto una respuesta incompleta.');
      return { audio: Buffer.from(json.audio_base64, 'base64'), words };
    },
  };
}
