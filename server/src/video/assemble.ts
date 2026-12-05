// Plan + diseño + voz -> VideoSpec. Determinista.
import {
  duracionTotalS,
  encadenarEscenas,
  eventosDe,
  FinalSchema,
  instantesWhoosh,
  MAX_DURACION_S,
  parseSpecOrThrow,
  type VideoSpec,
} from '@studio-local/engine/spec';
import type { Design } from '../design.js';
import type { Plan } from './plan.js';
import type { Role, SeriesType } from './product.js';
import { backgroundClip } from './special.js';
import { voxelStyleOf } from './voxel-plan.js';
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
  /** Salida con canal alfa. */
  transparent?: boolean;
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
export function duckingEnvelope(
  words: Word[],
  volume: number,
  levels?: { hablando: number; huecos: number },
): { t: number; vol: number }[] {
  const spans: [number, number][] = [];
  for (const { inicio, fin } of words) {
    const last = spans.at(-1);
    if (last && inicio - last[1] < 0.6) last[1] = Math.max(last[1], fin);
    else spans.push([inicio, fin]);
  }
  const high = levels?.huecos ?? volume;
  const low = levels?.hablando ?? round(volume * 0.25);
  return spans.flatMap(([from, to]) => [
    { t: round(Math.max(0, from - 0.08)), vol: from <= 0.08 ? low : high },
    { t: round(from), vol: low },
    { t: round(to), vol: low },
    { t: round(to + 0.35), vol: high },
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
  // Con alfa es un bucle para superponer: sin cierre ni fotograma fijo.
  if (input.transparent) final = { ...final, tipo: 'ninguno', estaticoS: 0, fundidoFinal: false };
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

  return buildSpec(input, plan.escenas, times, final, design.formato, { transparent: input.transparent });
}

type SpecInput = Pick<AssembleInput, 'design' | 'voice' | 'music' | 'subtitles' | 'media' | 'asset'>;

const MAX_SOUNDS = 64;
const SOUND_VOLUME = { pop: 0.25, tick: 0.3, ding: 0.2, error: 0.15 } as const;

/** El fichero del diseño para un sonido: por su tipo o por el nombre del fichero (ding.wav, tick.wav…). */
function soundFor(design: Design, type: keyof typeof SOUND_VOLUME): { src: string; volumen: number } | null {
  const named = (src: string) => src.toLowerCase().split('/').at(-1)!.startsWith(`${type}.`);
  const { efectos, recursosExtra } = design.audio;
  const effect = efectos.find((e) => named(e.src)) ?? efectos.find((e) => e.tipo === type);
  if (effect) return { src: effect.src, volumen: effect.volumen };
  const extra = recursosExtra.find((e) => named(e.src));
  return extra ? { src: extra.src, volumen: SOUND_VOLUME[type] } : null;
}

/** Sonidos de las maquetas, en los mismos instantes en que aparecen sus elementos. */
function mockupSounds(
  design: Design,
  scenes: { componente: string; props: Record<string, unknown>; desdeS: number; hastaS: number }[],
  loop: { periodoS: number; repeticiones: number } | undefined,
) {
  return Array.from({ length: loop?.repeticiones ?? 1 }, (_, lap) =>
    scenes.flatMap((scene) =>
      eventosDe(scene.componente, scene.props, scene.hastaS - scene.desdeS).flatMap((event) => {
        const sound = soundFor(design, event.tipo);
        const enS = round(lap * (loop?.periodoS ?? 0) + scene.desdeS + event.enS);
        return sound ? [{ ...sound, tipo: event.tipo, enS }] : [];
      }),
    ),
  )
    .flat()
    .slice(0, MAX_SOUNDS);
}

/** Palabras que el guion destaca: en los subtítulos van con el peso de las claves del diseño. */
const keywords = (scenes: Plan['escenas']) =>
  scenes.flatMap((s) => (Array.isArray(s.props.destacadas) ? (s.props.destacadas as string[]) : []))
    .flatMap((x) => x.split(/\s+/))
    .slice(0, 40);

/** Parte común a vídeos y piezas de serie: diseño, medios, sonido y escenas ya cronometradas. */
function buildSpec(
  input: SpecInput,
  scenes: Plan['escenas'],
  times: Timing[],
  final: object & Pick<ReturnType<typeof closing>, 'tipo' | 'estaticoS' | 'duracionS'>,
  format: Design['formato'],
  extra: Partial<Pick<VideoSpec, 'zonasSeguras' | 'serie' | 'bucle' | 'franjaLibre'>> & { still?: boolean; sounds?: boolean; transparent?: boolean; panorama?: boolean } = {},
): VideoSpec {
  const { design, voice, asset } = input;
  const escenas = scenes.map((scene, i) => ({
    id: `e${i + 1}`,
    componente: scene.componente,
    props: scene.props,
    ...times[i]!,
    // El cielo nocturno necesita tinta y logo para fondo oscuro.
    fondo: scene.props.noche === true ? ('oscuro' as const) : extra.transparent ? ('fondo' as const) : scene.fondo,
    adornos: scene.adornos,
    medios: scene.medios.map((m) => ({
      src: input.media[m.adjunto]!.src,
      tipo: input.media[m.adjunto]!.type,
      movimiento: m.movimiento,
    })),
  }));
  const loop = extra.bucle;
  const totalS = loop ? loop.periodoS * loop.repeticiones : duracionTotalS({ escenas, final });

  const clip = extra.transparent || extra.still ? null : backgroundClip(design);
  const clipUrl = clip ? asset(clip.file) : undefined;
  const url = <T extends string | undefined>(relative: T) => (relative === undefined ? undefined : asset(relative));
  const music = input.music && !extra.transparent ? design.audio.musica : null;
  const whoosh = design.audio.efectos.find((e) => e.tipo === 'whoosh');

  return parseSpecOrThrow({
    version: 1,
    // El diseño fija lienzo y fps; la duración sale del guion.
    formato: { ...format, duracionFrames: Math.round(totalS * format.fps) },
    transparente: extra.transparent === true,
    // Sin vídeo en la carpeta del usuario, el fondo es el color del tema.
    fondoVideo: clipUrl ? { src: clipUrl, duracionS: clip!.durationS } : undefined,
    // En el panorama, cámara, viñeta o grano delatarían las costuras.
    tema: { ...design.tema, ...(extra.panorama ? { otrosEfectos: [] } : {}), fuentes: design.tema.fuentes.map((f) => ({ ...f, src: asset(f.src) })) },
    zonasSeguras: extra.zonasSeguras ?? design.zonasSeguras,
    serie: extra.serie,
    voxel: voxelStyleOf(design) ?? undefined,
    bucle: loop,
    franjaLibre: extra.franjaLibre,
    logo: {
      ...design.logo,
      // En una imagen fija, un logo «solo al principio y al final» quedaría a medias.
      // Un mismo símbolo para claro y oscuro se pinta en blanco sobre fondos oscuros.
      monocromoEnOscuro:
        design.logo.monocromoEnOscuro || (design.logo.iconoClaro !== undefined && design.logo.iconoClaro === design.logo.iconoOscuro),
      modo: extra.transparent || extra.panorama ? 'nunca' : extra.still && design.logo.modo === 'inicio_final' ? 'todas' : design.logo.modo,
      srcClaro: url(design.logo.srcClaro),
      srcOscuro: url(design.logo.srcOscuro),
      iconoClaro: url(design.logo.iconoClaro),
      iconoOscuro: url(design.logo.iconoOscuro),
    },
    transicion: extra.panorama ? { ...design.transicion, activa: false } : design.transicion,
    subtitulos: {
      ...design.subtitulos,
      activos: input.subtitles && voice !== null,
      claves: design.subtitulos.pesoClave ? keywords(scenes) : [],
    },
    audio: {
      voz: voice ? { src: voice.src, palabras: voice.words } : null,
      musica: music
        ? {
            ...music,
            src: asset(music.src),
            envolvente: voice && music.ducking ? duckingEnvelope(voice.words, music.volumen, music.niveles) : undefined,
          }
        : null,
      efectos: [
        ...(design.transicion.whoosh && whoosh && !extra.transparent
          ? instantesWhoosh(escenas, design.transicion).map((enS) => ({ ...whoosh, src: asset(whoosh.src), enS }))
          : []),
        ...(extra.still || extra.transparent || extra.sounds === false
          ? []
          : mockupSounds(design, escenas, loop).map((e) => ({ ...e, src: asset(e.src) }))),
      ].slice(0, MAX_SOUNDS),
    },
    final,
    escenas,
  });
}

/** El momento que se ve en un tramo: el suyo o, como en el dibujo, el último anterior. */
const skyAt = (vecinos: { momento?: unknown }[], i: number) =>
  vecinos.slice(0, i + 1).findLast((v) => v.momento)?.momento ?? vecinos.find((v) => v.momento)?.momento;

export interface PieceInput extends SpecInput {
  type: SeriesType;
  piece: Piece;
  n: number;
  total: number;
  role: Role;
  numbering: boolean;
  /** Duración de cada clip sin voz. */
  durationS: number;
  /** Panorama: lo que cada tramo comparte con los demás, en orden. */
  vecinos?: { cruza?: unknown; momento?: unknown }[];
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
  const mechanisms = info.continuidad?.mecanismos ?? [];
  const serie = {
    pestana: desliza && mechanisms.some((m) => /pestaña/i.test(m.descripcion)),
    puntos: design.tema.formas.radio === 'cuadrado' ? ('cuadrados' as const) : ('redondos' as const),
    etiqueta: mechanisms.some((m) => m.id.startsWith('etiqueta')) ? piece.etiqueta : undefined,
    n,
    total,
    rol: input.role,
    numeracion,
    desliza,
    // En el panorama nada de texto a menos de 90 px de una costura.
    margenX: Math.max(left, right, MIN_MARGIN, input.vecinos ? 90 : 0),
    topY,
    bottomY: format.alto - bottomEdge - MIN_MARGIN,
  };

  const voice = image ? null : input.voice;
  // Bucle del diseño: solo en clips sin voz (una locución no se puede repetir).
  const period = !image && !voice && info.bucle?.perfecto ? Math.min(30, Math.max(2, info.bucle.periodoS)) : null;
  const loop =
    period !== null && input.durationS >= period
      ? { periodoS: period, repeticiones: Math.max(1, Math.min(Math.round(input.durationS / period), Math.floor(MAX_DURACION_S / period))) }
      : undefined;
  const times = image
    ? [{ desdeS: 0, hastaS: STILL_S }]
    : voice
      ? timingFromVoice(piece, design, voice.words)
      : timingFromPlan(piece, design, loop?.periodoS ?? input.durationS);
  // Las escenas ocupan el periodo exacto.
  if (loop) times.at(-1)!.hastaS = loop.periodoS;
  const end = times.at(-1)!.hastaS;
  if (end > MAX_DURACION_S) throw new NarrationTooLongError(end);
  const final = { ...FinalSchema.parse({}), tipo: 'ninguno' as const, estaticoS: 0 };
  const escenas = input.vecinos
    ? piece.escenas.map((s) => ({
        ...s,
        fondo: skyAt(input.vecinos!, n - 1) === 'noche' ? ('oscuro' as const) : ('fondo' as const),
        props: { ...s.props, panorama: { indice: n - 1, vecinos: input.vecinos, periodoS: loop?.periodoS ?? end, quieto: image } },
      }))
    : piece.escenas;
  if (input.vecinos) serie.pestana = false;
  return buildSpec(
    { ...input, voice, music: !image && input.music },
    escenas,
    times,
    final,
    format,
    {
      zonasSeguras,
      serie,
      bucle: loop,
      franjaLibre: info.zonasSeguras.franjaLibreY,
      still: image,
      panorama: input.vecinos !== undefined,
      sounds: type !== 'carrusel',
    },
  );
}
