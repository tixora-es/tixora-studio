// Lectura y preparación del vídeo del usuario con el ffmpeg que trae el motor.
import { PipelineError } from '../types.js';

/** Máximo de un vídeo propio, en segundos (el mismo que admite el motor). */
export const MAX_SOURCE_S = 90;
export const MIN_SOURCE_S = 4;
export const MAX_SOURCE_BYTES = 600 * 1024 * 1024;

export interface Probe {
  duracionS: number;
  /** Tal como se ve: con la rotación de los metadatos ya aplicada. */
  ancho: number;
  alto: number;
  audio: boolean;
  /** HLG o PQ (iPhone en HDR): hay que convertirlo a color normal. */
  hdr: boolean;
}

export interface Media {
  probe(file: string, signal?: AbortSignal): Promise<Probe>;
  /** Vídeo 1080×1920 H.264 a 30 fps, derecho y con el audio nivelado. */
  normalize(source: string, output: string, probe: Probe, signal: AbortSignal): Promise<void>;
  /** Pista de voz para el render (`.m4a`) y copia ligera para transcribir (`.mp3`). */
  audio(video: string, voice: string, forTranscription: string, signal: AbortSignal): Promise<void>;
  /** ¿Se oye algo? Evita pagar por transcribir silencio. */
  audible(video: string, durationS: number, signal: AbortSignal): Promise<boolean>;
  /** Fotogramas pequeños para que la IA localice la cara. */
  frames(video: string, outputs: { atS: number; file: string }[], signal: AbortSignal): Promise<void>;
}

interface FfStream {
  codec_type?: string;
  width?: number;
  height?: number;
  duration?: string;
  color_transfer?: string;
  tags?: { rotate?: string };
  side_data_list?: { rotation?: number }[];
  disposition?: { attached_pic?: number };
}

export function parseProbe(json: string): Probe | null {
  const data = JSON.parse(json) as { streams?: FfStream[]; format?: { duration?: string } };
  const video = data.streams?.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  if (!video?.width || !video.height) return null;
  const rotation = Number(video.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? video.tags?.rotate ?? 0);
  const turned = Math.abs(rotation) % 180 === 90;
  const duracionS = Number(data.format?.duration ?? video.duration);
  if (!Number.isFinite(duracionS)) return null;
  return {
    duracionS,
    ancho: turned ? video.height : video.width,
    alto: turned ? video.width : video.height,
    audio: data.streams!.some((s) => s.codec_type === 'audio'),
    hdr: video.color_transfer === 'arib-std-b67' || video.color_transfer === 'smpte2084',
  };
}

/** Motivo en lenguaje llano por el que el vídeo no sirve, o null. */
export function sourceProblem(p: Probe): string | null {
  if (!p.audio) return 'El vídeo no tiene sonido. Tu voz es la que manda: grábalo con el micrófono activado.';
  if (p.alto < p.ancho * 1.2) return 'El vídeo es horizontal o cuadrado. Grábalo en vertical, con el móvil de pie.';
  if (p.duracionS > MAX_SOURCE_S + 0.5) return `El vídeo dura ${Math.round(p.duracionS)} s y el máximo son ${MAX_SOURCE_S} s. Recórtalo y vuelve a subirlo.`;
  if (p.duracionS < MIN_SOURCE_S) return `El vídeo es demasiado corto: necesita al menos ${MIN_SOURCE_S} s.`;
  return null;
}

/** Cubre 1080×1920 recortando el sobrante por el centro. */
export function videoFilter(p: Probe): string {
  const scale = Math.max(1080 / p.ancho, 1920 / p.alto);
  const even = (n: number) => Math.ceil(n / 2) * 2;
  const tonemap = p.hdr ? 'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,' : '';
  return `${tonemap}scale=${even(p.ancho * scale)}:${even(p.alto * scale)},crop=1080:1920,format=yuv420p`;
}

export const UNREADABLE = 'No se puede leer este vídeo. Expórtalo como MP4 (H.264) y vuelve a subirlo.';

export function engineMedia(): Media {
  async function run(tool: 'ffmpeg' | 'ffprobe', args: string[], signal?: AbortSignal) {
    const { ejecutarBinario } = await import('@studio-local/engine/node');
    return ejecutarBinario(tool, args, signal);
  }
  /** Los fallos de ffmpeg se registran y salen como un mensaje llano. */
  async function ff(args: string[], signal: AbortSignal | undefined, message: string) {
    try {
      return await run('ffmpeg', ['-hide_banner', '-nostdin', '-y', ...args], signal);
    } catch (error) {
      if (signal?.aborted) throw error;
      console.error('Fallo de ffmpeg:', error instanceof Error ? error.message.slice(-300) : 'desconocido');
      throw new PipelineError(message);
    }
  }
  return {
    async probe(file, signal) {
      try {
        const { stdout } = await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file], signal);
        const found = parseProbe(stdout);
        if (found) return found;
      } catch (error) {
        if (signal?.aborted) throw error;
      }
      throw new PipelineError(UNREADABLE);
    },
    async normalize(source, output, probe, signal) {
      await ff(
        [
          '-i', source, '-map', '0:v:0', '-map', '0:a:0', '-vf', videoFilter(probe), '-r', '30',
          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-g', '30',
          '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '48000', '-ac', '2', '-c:a', 'aac', '-b:a', '192k',
          '-t', String(MAX_SOURCE_S), '-map_metadata', '-1', '-movflags', '+faststart', output,
        ],
        signal,
        UNREADABLE,
      );
    },
    async audio(video, voice, forTranscription, signal) {
      await ff(['-i', video, '-vn', '-c:a', 'copy', '-f', 'mp4', voice], signal, 'No se ha podido sacar el audio del vídeo.');
      await ff(['-i', video, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'libmp3lame', '-b:a', '64k', forTranscription], signal, 'No se ha podido sacar el audio del vídeo.');
    },
    async audible(video, durationS, signal) {
      const { stderr } = await ff(['-i', video, '-vn', '-af', 'silencedetect=noise=-45dB:d=1', '-c:a', 'pcm_s16le', '-f', 'wav', process.platform === 'win32' ? 'NUL' : '/dev/null'], signal, UNREADABLE);
      const silent = [...stderr.matchAll(/silence_duration: ([\d.]+)/g)].reduce((n, m) => n + Number(m[1]), 0);
      return silent < durationS * 0.95;
    },
    async frames(video, outputs, signal) {
      for (const { atS, file } of outputs) {
        await ff(['-ss', atS.toFixed(2), '-i', video, '-frames:v', '1', '-vf', 'scale=360:640', ...(file.endsWith('.png') ? ['-pix_fmt', 'rgb24'] : ['-q:v', '5']), file], signal, UNREADABLE);
      }
    },
  };
}
