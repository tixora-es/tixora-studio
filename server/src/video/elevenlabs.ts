// Voz con ElevenLabs. Las voces son las de la cuenta del usuario.
import { wrongProvider } from '../secrets.js';
import { errorMessage, ProviderError, providerJson, type HttpOptions } from './http.js';
import { PipelineError, type VoiceCheck, type VoiceProvider, type Word } from './types.js';

export const VOICE_ID = /^[A-Za-z0-9_-]{5,60}$/;
const MODEL = 'eleven_multilingual_v2';
const UNKNOWN_VOICE = /^(voice_not_found|voice_does_not_exist|invalid_voice_id)$/;

/** El ID pegado no sirve: no existe o la cuenta no puede usarlo. */
export class VoiceRejected extends PipelineError {
  constructor(
    readonly motivo: 'VOICE_NOT_FOUND' | 'VOICE_PLAN',
    message: string,
  ) {
    super(message);
  }
}

const NOT_FOUND =
  'ElevenLabs no encuentra ninguna voz con ese ID en tu cuenta. Revísalo; si es de la Voice Library, añádela a «My Voices» en elevenlabs.io y vuelve a comprobarla.';
const PLAN = 'ElevenLabs: tu plan no permite usar esa voz por API. Elige otra voz o mejora el plan.';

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
    async lookup(apiKey, voiceId, signal): Promise<VoiceCheck> {
      assertOwnKey(apiKey);
      if (!VOICE_ID.test(voiceId)) throw new PipelineError('El ID de voz no es válido.');
      const get = (url: string) =>
        providerJson(
          'ElevenLabs',
          `${base}${url}`,
          { headers: { 'xi-api-key': apiKey }, signal: signal ?? null },
          { ...options, timeoutMs: options.timeoutMs ?? 10_000 },
          0,
        );
      /** La voz tal y como está publicada en la Voice Library, si lo está. */
      const shared = () =>
        get(`/v1/shared-voices?search=${voiceId}&page_size=5`).then(
          (json) => (json as { voices?: { voice_id?: unknown; name?: unknown }[] }).voices?.find((v) => v.voice_id === voiceId),
          () => undefined,
        );
      const tierOf = () =>
        get('/v1/user/subscription').then(
          (json) => (json as { tier?: unknown }).tier,
          () => undefined,
        );
      let voice: { name?: unknown; category?: unknown; is_owner?: unknown; sharing?: unknown };
      try {
        voice = (await get(`/v1/voices/${voiceId}`)) as typeof voice;
      } catch (error) {
        if (!(error instanceof ProviderError)) throw error;
        const { status, reason } = error;
        if (status === 404 || UNKNOWN_VOICE.test(reason.code ?? '')) {
          const found = await shared();
          signal?.throwIfAborted();
          if (!found) throw new VoiceRejected('VOICE_NOT_FOUND', NOT_FOUND);
          const name = typeof found.name === 'string' && found.name ? found.name.slice(0, 100) : voiceId;
          if ((await tierOf()) === 'free') {
            throw new VoiceRejected(
              'VOICE_PLAN',
              `«${name}» es una voz de la Voice Library y el plan gratuito de ElevenLabs no permite usarla por API. Elige una voz de tu cuenta o mejora el plan.`,
            );
          }
          return { id: voiceId, nombre: name, aviso: 'Es una voz de la Voice Library. Si falla al generar, añádela a «My Voices» en elevenlabs.io.' };
        }
        if (reason.voiceBlocked || /^(voice_access_denied|voice_not_allowed|subscription_required|paid_plan_required)$/.test(reason.code ?? '')) {
          throw new VoiceRejected('VOICE_PLAN', PLAN);
        }
        // Sin permiso de lectura, sin red o con el servicio caído no se puede saber: se avisa y se deja usar.
        const missing = reason.permission !== undefined || /_permissions$/.test(reason.code ?? '');
        if (missing || status === 0 || status === 429 || status >= 500) {
          return { id: voiceId, nombre: null, aviso: `No se ha podido verificar la voz. ${errorMessage('ElevenLabs', status, reason)}` };
        }
        throw error;
      }
      const nombre = typeof voice.name === 'string' && voice.name ? voice.name.slice(0, 100) : voiceId;
      // Voz de la Voice Library (compartida por otra persona): el plan gratuito no puede usarla por API.
      const library = Boolean(voice.sharing) && voice.is_owner !== true && voice.category !== 'premade';
      if (!library) return { id: voiceId, nombre, aviso: null };
      const tier = await tierOf();
      signal?.throwIfAborted();
      if (tier === 'free') throw new VoiceRejected('VOICE_PLAN', PLAN);
      const aviso = typeof tier === 'string' ? null : 'Es una voz de la Voice Library: con el plan gratuito no se puede usar por API.';
      return { id: voiceId, nombre, aviso };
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
