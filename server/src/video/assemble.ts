// Plan + diseño + voz -> VideoSpec. Determinista.
import {
  duracionTotalS,
  encadenarEscenas,
  FinalSchema,
  instantesWhoosh,
  MAX_DURACION_S,
  parseSpecOrThrow,
  type VideoSpec,
} from '@studio-local/engine/spec';
import type { Design } from '../design.js';
import type { Plan } from './plan.js';
import type { Role, SeriesType } from './product.js';
import type { Piece } from './series-plan.js';
import { NarrationTooLongError, type Word } from './types.js';

export interface AssembleInput {
  plan: Plan;
  design: Design;
  durationS: number;
  voice: { src: string; words: Word[] } | null;
  music: boolean;
  subtitles: boolean;
  media: { src: string; type: 'imagen' | 'video' }[];
  /** URL local de un fichero del diseño (ruta relativa de diseno.json). */
  asset: (relative: string) => string;
}

const round = (n: number) => Math.round(n * 1000) / 1000;
export const normalizeNarration = (text: string) => text.normalize('NFC').replace(/\s+/g, ' ').trim();

type Timing = { desdeS: number; hastaS: number };

/** Sin voz: las duraciones pedidas, escaladas a la duración elegida. */
function timingFromPlan(plan: Pick<Plan, 'escenas'>, design: Design, target: number): Timing[] {
  const sum = plan.escenas.reduce((n, s) => n + s.duracionS, 0);
  const items = plan.escenas.map((s) => ({ duracionS: Math.max(1.5, (s.duracionS * target) / sum) }));
  const total = items.reduce((n, s) => n + s.duracionS, 0);
  if (total > target) items.forEach((s) => (s.duracionS *= target / total));
  return encadenarEscenas(items, design.transicion).escenas.map((s) => ({ desdeS: round(s.desdeS), hastaS: round(s.hastaS) }));
}

/** Con voz: cada escena empieza cuando se dice su primera palabra. */
function timingFromVoice(plan: Pick<Plan, 'escenas'>, design: Design, words: Word[]): Timing[] {
  const starts: number[] = [];
  let index = 0;
  for (const scene of plan.escenas) {
    const word = words[Math.min(index, words.length - 1)]!;
    const previous = starts.at(-1);
    starts.push(previous === undefined ? 0 : round(Math.max(previous + 0.5, word.inicio - 0.1)));
    index += normalizeNarration(scene.narracion).split(' ').length;
  }
  const end = round(Math.max(words.at(-1)!.fin + 0.4, starts.at(-1)! + 1));
  const { activa, tipo, duracionS } = design.transicion;
  return starts.map((desdeS, i) => {
    const next = starts[i + 1];
    if (next === undefined) return { desdeS, hastaS: end };
    const shortest = Math.min(next - desdeS, (starts[i + 2] ?? end) - next);
    const overlap = activa && tipo !== 'corte' ? Math.min(duracionS, 0.45 * shortest) : 0;
    return { desdeS, hastaS: round(next + overlap) };
  });
}

/** La música baja a la cuarta parte (-12 dB) mientras habla la voz. */
export function duckingEnvelope(words: Word[], volume: number): { t: number; vol: number }[] {
  const spans: [number, number][] = [];
  for (const { inicio, fin } of words) {
    const last = spans.at(-1);
    if (last && inicio - last[1] < 0.6) last[1] = Math.max(last[1], fin);
    else spans.push([inicio, fin]);
  }
  const low = round(volume * 0.25);
  return spans.flatMap(([from, to]) => [
    { t: round(Math.max(0, from - 0.08)), vol: from <= 0.08 ? low : volume },
    { t: round(from), vol: low },
    { t: round(to), vol: low },
    { t: round(to + 0.35), vol: volume },
  ]);
}

/** Del diseño solo se toma el aspecto del cierre; los textos son los del plan. */
function closing(input: AssembleInput) {
  const { plan, design } = input;
  const raw = (design.estructura.final ?? {}) as Record<string, unknown>;
  const style = FinalSchema.safeParse({
    duracionS: raw.duracionS,
    elemento: raw.elemento,
    fondo: raw.fondo,
    fundidoFinal: raw.fundidoFinal,
    fundidoColor: raw.fundidoColor,
  });
  const base = style.success ? style.data : FinalSchema.parse({});
  if (!plan.cierre || plan.escenas.at(-1)!.componente === 'cierre_cta') {
    return { ...base, tipo: 'ninguno' as const, estaticoS: 0.5 };
  }
  return { ...base, tipo: 'cta' as const, estaticoS: 0, textoCta: plan.cierre.titular, contacto: { url: plan.cierre.boton, redes: [] } };
}

export function assembleSpec(input: AssembleInput): VideoSpec {
  const { plan, design, voice, asset } = input;
  let final = closing(input);
  // Sin voz, el cierre no puede comerse el tiempo de las escenas.
  if (!voice) {
    final = { ...final, duracionS: Math.max(1, Math.min(final.duracionS, input.durationS - 1.5 * plan.escenas.length)) };
  }
  const extra = () => duracionTotalS({ escenas: [{ desdeS: 0, hastaS: 0 }], final });
  const times = voice
    ? timingFromVoice(plan, design, voice.words)
    : timingFromPlan(plan, design, Math.min(input.durationS, MAX_DURACION_S) - extra());
  const end = times.at(-1)!.hastaS;
  if (end > MAX_DURACION_S) throw new NarrationTooLongError(end);
  if (end + extra() > MAX_DURACION_S) final = { ...final, tipo: 'ninguno', estaticoS: 0 };

  return buildSpec(input, plan.escenas, times, final, design.formato);
}

type SpecInput = Pick<AssembleInput, 'design' | 'voice' | 'music' | 'subtitles' | 'media' | 'asset'>;

/** Parte común a vídeos y piezas de serie: diseño, medios, sonido y escenas ya cronometradas. */
function buildSpec(
  input: SpecInput,
  scenes: Plan['escenas'],
  times: Timing[],
  final: object & Pick<ReturnType<typeof closing>, 'tipo' | 'estaticoS' | 'duracionS'>,
  format: Design['formato'],
  extra: Partial<Pick<VideoSpec, 'zonasSeguras' | 'serie'>> & { stillLogo?: boolean } = {},
): VideoSpec {
  const { design, voice, asset } = input;
  const escenas = scenes.map((scene, i) => ({
    id: `e${i + 1}`,
    componente: scene.componente,
    props: scene.props,
    ...times[i]!,
    fondo: scene.fondo,
    medios: scene.medios.map((m) => ({
      src: input.media[m.adjunto]!.src,
      tipo: input.media[m.adjunto]!.type,
      movimiento: m.movimiento,
    })),
  }));
  const totalS = duracionTotalS({ escenas, final });

  const url = <T extends string | undefined>(relative: T) => (relative === undefined ? undefined : asset(relative));
  const music = input.music ? design.audio.musica : null;
  const whoosh = design.audio.efectos.find((e) => e.tipo === 'whoosh');

  return parseSpecOrThrow({
    version: 1,
    // El diseño fija lienzo y fps; la duración sale del guion.
    formato: { ...format, duracionFrames: Math.round(totalS * format.fps) },
    tema: { ...design.tema, fuentes: design.tema.fuentes.map((f) => ({ ...f, src: asset(f.src) })) },
    zonasSeguras: extra.zonasSeguras ?? design.zonasSeguras,
    serie: extra.serie,
    logo: {
      ...design.logo,
      // En una imagen fija, un logo «solo al principio y al final» quedaría a medias.
      modo: extra.stillLogo && design.logo.modo === 'inicio_final' ? 'todas' : design.logo.modo,
      srcClaro: url(design.logo.srcClaro),
      srcOscuro: url(design.logo.srcOscuro),
      iconoClaro: url(design.logo.iconoClaro),
      iconoOscuro: url(design.logo.iconoOscuro),
    },
    transicion: design.transicion,
    subtitulos: { ...design.subtitulos, activos: input.subtitles && voice !== null },
    audio: {
      voz: voice ? { src: voice.src, palabras: voice.words } : null,
      musica: music
        ? { ...music, src: asset(music.src), envolvente: voice && music.ducking ? duckingEnvelope(voice.words, music.volumen) : undefined }
        : null,
      efectos:
        design.transicion.whoosh && whoosh
          ? instantesWhoosh(escenas, design.transicion).map((enS) => ({ ...whoosh, src: asset(whoosh.src), enS }))
          : [],
    },
    final,
    escenas,
  });
}

export interface PieceInput extends SpecInput {
  type: SeriesType;
  piece: Piece;
  n: number;
  total: number;
  role: Role;
  numbering: boolean;
  /** Duración de cada clip sin voz. */
  durationS: number;
}

/** Duración del montaje de una imagen fija; se fotografía el último fotograma, con todo ya en su sitio. */
const STILL_S = 6;
const MIN_MARGIN = 48;
/** Banda de la numeración más su separación del contenido. */
const BAND_SPACE = 72;

/** Una pieza de serie: lienzo y zonas seguras del tipo de producto, con sitio propio para la numeración. */
export function assemblePiece(input: PieceInput): VideoSpec {
  const { design, piece, type, n, total } = input;
  const info = design.producto.porTipo[type]!;
  const image = piece.tipo === 'imagen';
  const format = {
    ancho: info.pieza.ancho,
    alto: info.pieza.alto,
    fps: info.pieza.fps === 24 || info.pieza.fps === 60 ? info.pieza.fps : 30,
    duracionFrames: 1,
    escala: design.formato.escala,
  } as Design['formato'];

  const { top, bottom, left, right } = info.zonasSeguras;
  const numeracion = input.numbering && total > 1;
  const desliza = numeracion && type === 'carrusel';
  const topY = Math.max(top, MIN_MARGIN);
  const bottomEdge = Math.max(bottom, MIN_MARGIN);
  const zonasSeguras = {
    left,
    right,
    top: numeracion ? topY + BAND_SPACE : top,
    bottom: desliza ? bottomEdge + BAND_SPACE : bottom,
  };
  const serie = {
    n,
    total,
    rol: input.role,
    numeracion,
    desliza,
    margenX: Math.max(left, right, MIN_MARGIN),
    topY,
    bottomY: format.alto - bottomEdge - MIN_MARGIN,
  };

  const voice = image ? null : input.voice;
  const times = image
    ? [{ desdeS: 0, hastaS: STILL_S }]
    : voice
      ? timingFromVoice(piece, design, voice.words)
      : timingFromPlan(piece, design, input.durationS);
  const end = times.at(-1)!.hastaS;
  if (end > MAX_DURACION_S) throw new NarrationTooLongError(end);
  const final = { ...FinalSchema.parse({}), tipo: 'ninguno' as const, estaticoS: 0 };
  return buildSpec(
    { ...input, voice, music: !image && input.music },
    piece.escenas,
    times,
    final,
    format,
    { zonasSeguras, serie, stillLogo: image },
  );
}
