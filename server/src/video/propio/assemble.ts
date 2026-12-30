// Plan + diseño + vídeo preparado -> VideoSpec. Determinista.
import { parseSpecOrThrow, type VideoSpec } from '@studio-local/engine/spec';
import type { Design } from '../../design.js';
import { duckingEnvelope } from '../assemble.js';
import type { Word } from '../types.js';
import type { PlanPropio } from './plan.js';

export interface PropioInput {
  design: Design;
  plan: PlanPropio;
  words: Word[];
  durationS: number;
  videoSrc: string;
  voiceSrc: string;
  images: string[];
  music: boolean;
  subtitles: boolean;
  /** URL local de un fichero del diseño. */
  asset: (relative: string) => string;
}

/** La música acompaña por debajo de una voz grabada: más baja que con locución. */
const MUSIC = { hablando: 0.05, huecos: 0.14 };

export function assemblePropio(input: PropioInput): VideoSpec {
  const { design, plan, words, durationS, asset } = input;
  const fps = design.formato.fps;
  const duracionS = Math.floor(durationS * fps) / fps;
  const url = <T extends string | undefined>(relative: T) => (relative === undefined ? undefined : asset(relative));
  const music = input.music ? design.audio.musica : null;

  const sound = (tipo: 'pop' | 'whoosh') => design.audio.efectos.find((e) => e.tipo === tipo);
  const effects = plan.momentos.flatMap((m) => {
    const effect = sound(m.tipo === 'pantalla' || m.tipo === 'dividida' ? 'whoosh' : 'pop');
    return effect && m.desdeS > 0.3 ? [{ ...effect, src: asset(effect.src), enS: m.desdeS }] : [];
  });

  // Las palabras que pasan del final (recorte del vídeo) se descartan.
  const spoken = words.filter((w) => w.inicio < duracionS).slice(0, 4000);

  return parseSpecOrThrow({
    version: 1,
    formato: { ...design.formato, ancho: 1080, alto: 1920, duracionFrames: Math.round(duracionS * fps) },
    tema: { ...design.tema, fuentes: design.tema.fuentes.map((f) => ({ ...f, src: asset(f.src) })) },
    zonasSeguras: design.zonasSeguras,
    logo: {
      ...design.logo,
      modo: design.logo.modo === 'nunca' ? 'nunca' : 'todas',
      srcClaro: url(design.logo.srcClaro),
      srcOscuro: url(design.logo.srcOscuro),
      iconoClaro: url(design.logo.iconoClaro),
      iconoOscuro: url(design.logo.iconoOscuro),
    },
    audio: {
      voz: { src: input.voiceSrc, palabras: spoken },
      musica: music
        ? { ...music, src: asset(music.src), envolvente: duckingEnvelope(spoken, MUSIC.huecos, MUSIC).slice(0, 2000) }
        : null,
      efectos: effects.slice(0, 64),
    },
    propio: {
      video: { src: input.videoSrc, duracionS },
      cara: plan.cara,
      estilo: design.videoPropio,
      momentos: plan.momentos.filter((m) => m.desdeS < duracionS).map((m) => ({ ...m, hastaS: Math.min(m.hastaS, duracionS) })),
      adjuntos: input.images,
      cabecera: plan.cabecera,
      cierre: plan.cierre,
      claves: plan.claves,
      subtitulos: input.subtitles,
    },
    escenas: [],
  });
}
