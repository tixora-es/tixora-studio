import { unirVacias } from "./subtitulos";
/**
 * «Vídeo propio»: gráficos sobre un vídeo del usuario hablando a cámara.
 * Contrato del spec (lo monta el backend) y geometría pura de las composiciones.
 */
import { z } from "zod";
import { HexColor, LocalUrl } from "./urls";

export const MAX_PROPIO_S = 90;

export const ICONOS = [
  "ok", "no", "estrella", "rayo", "reloj", "chat", "calendario", "dinero", "idea", "herramienta",
  "enlace", "persona", "documento", "grafico", "candado", "corazon", "campana", "lupa", "cohete", "chispa",
] as const;
export type Icono = (typeof ICONOS)[number];

/** Aspecto que declara un diseño de vídeo propio (`videoPropio` en diseno.json). Los colores base salen de `tema`. */
export const EstiloPropioSchema = z.object({
  /** editorial: condensada + serif cursiva · impacto: mayúsculas enormes · limpio: sans con subrayado · revista: sans apretada + cursiva de color. */
  titular: z.enum(["editorial", "impacto", "limpio", "revista"]).default("editorial"),
  tarjeta: z.enum(["ventana", "borde", "suave"]).default("ventana"),
  /** palabra: una palabra suelta · pildora: palabra en píldora · lineas: dos líneas con la palabra resaltada. */
  subtitulos: z.enum(["palabra", "pildora", "lineas"]).default("lineas"),
  fondoPantalla: z.enum(["liso", "manchas", "rejilla"]).default("liso"),
  /** Texto y palabra resaltada cuando van directamente sobre el vídeo. */
  tinta: HexColor.default("#ffffff"),
  resalte: HexColor.default("#ffd93d"),
  /** Color del velo que separa el texto del vídeo. */
  velo: HexColor.default("#000000"),
  /** Acercamientos suaves alternos entre momentos. */
  zoom: z.boolean().default(true),
});
export type EstiloPropio = z.infer<typeof EstiloPropioSchema>;

const Caja = z.object({ arriba: z.number().min(0).max(1), abajo: z.number().min(0).max(1), izquierda: z.number().min(0).max(1), derecha: z.number().min(0).max(1) });
export type CajaCara = z.infer<typeof Caja>;

/** Posiciones de la cara que puede elegir el usuario (fracciones del encuadre). */
export const CARAS = {
  arriba: { arriba: 0.18, abajo: 0.48, izquierda: 0.28, derecha: 0.72 },
  centro: { arriba: 0.32, abajo: 0.6, izquierda: 0.28, derecha: 0.72 },
} as const satisfies Record<string, CajaCara>;

const Item = z.object({ icono: z.enum(ICONOS).default("ok"), texto: z.string().max(48), detalle: z.string().max(80).optional() });
export type ItemPropio = z.infer<typeof Item>;

const Base = {
  desdeS: z.number().min(0).max(MAX_PROPIO_S),
  hastaS: z.number().min(0).max(MAX_PROPIO_S + 1),
  /** Apartado numerado al que pertenece (contador 01/05). */
  apartado: z.object({ n: z.number().int().min(1).max(9), total: z.number().int().min(2).max(9), nombre: z.string().max(40) }).optional(),
};

export const MomentoPropioSchema = z.discriminatedUnion("tipo", [
  /** Vídeo a pantalla completa con un titular grande fuera de la cara. */
  z.object({ ...Base, tipo: z.literal("titular"), antes: z.string().max(40).default(""), clave: z.string().min(1).max(28), despues: z.string().max(40).default("") }),
  /** Ventana en el tercio inferior. */
  z.object({
    ...Base,
    tipo: z.literal("tarjeta"),
    titulo: z.string().max(48).default(""),
    contenido: z.enum(["lista", "captura", "calendario", "galeria", "cifra"]),
    items: z.array(z.string().max(48)).max(4).default([]),
    /** Índices de `adjuntos` (captura y galería). */
    adjuntos: z.array(z.number().int().min(0).max(7)).max(3).default([]),
    /** Días marcados del calendario. */
    dias: z.array(z.number().int().min(1).max(30)).max(12).default([]),
    cifra: z.string().max(10).default(""),
  }),
  /** Iconos con etiqueta flotando a los lados de la cabeza. */
  z.object({ ...Base, tipo: z.literal("etiquetas"), items: z.array(Item).min(1).max(4) }),
  /** Gráfico arriba y la persona abajo en una tarjeta. */
  z.object({ ...Base, tipo: z.literal("dividida"), titulo: z.string().max(48).default(""), items: z.array(Item).min(1).max(4) }),
  /** Corte a gráfico a pantalla completa; la voz sigue. */
  z.object({
    ...Base,
    tipo: z.literal("pantalla"),
    titulo: z.string().max(48).default(""),
    esquema: z.enum(["flujo", "comparacion", "tarjetas", "cifra"]),
    items: z.array(Item).max(4).default([]),
    cifra: z.string().max(10).default(""),
  }),
]);
export type MomentoPropio = z.infer<typeof MomentoPropioSchema>;
export type TipoMomentoPropio = MomentoPropio["tipo"];

export const PropioSchema = z.object({
  video: z.object({ src: LocalUrl, duracionS: z.number().min(1).max(MAX_PROPIO_S) }),
  cara: Caja.default(CARAS.arriba),
  estilo: EstiloPropioSchema.prefault({}),
  momentos: z.array(MomentoPropioSchema).max(40).default([]),
  adjuntos: z.array(LocalUrl).max(8).default([]),
  cabecera: z.object({ chip: z.string().max(16), nombre: z.string().max(36) }).optional(),
  cierre: z.object({ palabra: z.string().min(1).max(16), texto: z.string().max(70).default(""), desdeS: z.number().min(0).max(MAX_PROPIO_S) }).optional(),
  /** Palabras que se resaltan en los subtítulos. */
  claves: z.array(z.string().max(40)).max(60).default([]),
  subtitulos: z.boolean().default(true),
});
export type Propio = z.infer<typeof PropioSchema>;
export type PropioInput = z.input<typeof PropioSchema>;

// ---------------------------------------------------------------- geometría (lienzo 1080×1920)
export const LIENZO = { w: 1080, h: 1920 } as const;
export interface ZonaPropia {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const cajaCara = (c: CajaCara): ZonaPropia => ({
  x: c.izquierda * LIENZO.w,
  y: c.arriba * LIENZO.h,
  w: (c.derecha - c.izquierda) * LIENZO.w,
  h: (c.abajo - c.arriba) * LIENZO.h,
});

const MARGEN = 60;
/** Bajo este borde quedan los botones de las redes sociales. */
export const FONDO_UTIL = 1700;

/** Dónde va el titular: encima de la cara y, si no cabe, debajo de la barbilla. */
export function zonaTitular(c: CajaCara, conCabecera: boolean): ZonaPropia & { debajo: boolean } {
  const cara = cajaCara(c);
  const y = conCabecera ? 180 : 110;
  const libre = cara.y - 24 - y;
  if (libre >= 210) return { x: MARGEN, y, w: LIENZO.w - 2 * MARGEN, h: Math.min(libre, 440), debajo: false };
  const abajo = Math.min(cara.y + cara.h + 40, FONDO_UTIL - 420);
  return { x: MARGEN, y: abajo, w: LIENZO.w - 2 * MARGEN, h: 300, debajo: true };
}

/** Ventana del tercio inferior: siempre por debajo de la cara y con sitio para el subtítulo encima. */
export function zonaTarjeta(c: CajaCara): ZonaPropia {
  const cara = cajaCara(c);
  // Entre la barbilla y la tarjeta cabe el subtítulo de dos líneas.
  const y = Math.min(Math.max(cara.y + cara.h + 240, 1080), 1300);
  return { x: MARGEN, y, w: LIENZO.w - 2 * MARGEN, h: FONDO_UTIL - y };
}

/** Columnas a los lados de la cabeza. Si la cara ocupa casi todo el ancho, las etiquetas bajan. */
export function zonasEtiquetas(c: CajaCara, n: number): ZonaPropia[] {
  const cara = cajaCara(c);
  const ancho = 232;
  const alto = 210;
  const aLosLados = cara.x >= ancho + 36 && LIENZO.w - cara.x - cara.w >= ancho + 36;
  return Array.from({ length: n }, (_, i) => {
    const derecha = i % 2 === 1;
    const fila = Math.floor(i / 2);
    const y = aLosLados ? Math.max(240, cara.y - 30) + fila * (alto + 40) : Math.min(cara.y + cara.h + 90, FONDO_UTIL - 2 * alto - 30) + fila * (alto + 30);
    return { x: derecha ? LIENZO.w - ancho - 32 : 32, y, w: ancho, h: alto };
  });
}

/** Tarjeta de la persona en pantalla partida. */
export const ZONA_PERSONA: ZonaPropia = { x: 40, y: 1130, w: 1000, h: 750 };

/** Centro vertical del subtítulo según lo que haya en pantalla. */
export function ySubtitulo(c: CajaCara, tipo: TipoMomentoPropio | null): number {
  const cara = cajaCara(c);
  const barbilla = cara.y + cara.h;
  // En su propio carril, entre los gráficos y la tarjeta: encima de la tarjeta taparía la boca.
  if (tipo === "dividida") return ZONA_PERSONA.y - 75;
  if (tipo === "pantalla") return 1540;
  // Pegado encima de la tarjeta, sin llegar a tocarla aunque ocupe dos líneas.
  if (tipo === "tarjeta") return zonaTarjeta(c).y - 90;
  return Math.min(Math.max(barbilla + 170, 1360), 1540);
}

/** Cómo se coloca el vídeo (9:16) dentro de un marco, manteniendo la cara centrada a la altura `alturaCara` (0–1 del marco). */
export function encuadre(marco: ZonaPropia, c: CajaCara, zoom: number, alturaCara: number): { w: number; h: number; x: number; y: number } {
  const escala = Math.max(marco.w / LIENZO.w, marco.h / LIENZO.h) * zoom;
  const w = LIENZO.w * escala;
  const h = LIENZO.h * escala;
  const cx = (c.izquierda + c.derecha) / 2;
  const cy = (c.arriba + c.abajo) / 2;
  const acota = (v: number, min: number) => Math.min(0, Math.max(min, v));
  return { w, h, x: acota(marco.w / 2 - cx * w, marco.w - w), y: acota(alturaCara * marco.h - cy * h, marco.h - h) };
}

export const seSolapan = (a: ZonaPropia, b: ZonaPropia) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** MomentoPropio visible en el segundo `t`. */
export const momentoEn = <T extends { desdeS: number; hastaS: number }>(momentos: T[], t: number): T | null =>
  momentos.find((m) => t >= m.desdeS && t < m.hastaS) ?? null;

// ---------------------------------------------------------------- subtítulos
export interface PalabraPropia {
  palabra: string;
  inicio: number;
  fin: number;
}
export interface BloquePropio {
  palabras: PalabraPropia[];
  inicio: number;
  fin: number;
}

const FINAL_SUELTO = /^(el|la|los|las|lo|un|una|de|del|al|a|en|y|e|o|u|ni|que|con|por|para|sin|su|sus|tu|tus|mi|mis)$/i;

/** Bloques de subtítulo: corta en puntuación, en pausas y al llenarse. */
export function bloquesPropio(palabras: PalabraPropia[], estilo: EstiloPropio["subtitulos"]): BloquePropio[] {
  const maxPalabras = estilo === "lineas" ? 7 : 1;
  const maxLetras = estilo === "lineas" ? 38 : 24;
  const bloques: PalabraPropia[][] = [];
  let actual: PalabraPropia[] = [];
  for (const p of palabras) {
    const previa = actual.at(-1);
    const letras = actual.reduce((n, x) => n + x.palabra.length + 1, 0) + p.palabra.length;
    if (previa && (actual.length >= maxPalabras || letras > maxLetras || p.inicio - previa.fin > 0.5 || /[.!?…:]$/.test(previa.palabra))) {
      bloques.push(actual);
      actual = [];
    }
    actual.push(p);
  }
  if (actual.length) bloques.push(actual);
  const unidos = unirVacias(bloques);
  // Ninguna línea acaba en artículo o conjunción: esa palabra abre la siguiente.
  for (let i = 0; i + 1 < unidos.length; i++) {
    const b = unidos[i]!, sig = unidos[i + 1]!;
    while (b.length > 1 && sig[0]!.inicio - b.at(-1)!.fin <= 0.5 && FINAL_SUELTO.test(b.at(-1)!.palabra)) sig.unshift(b.pop()!);
  }
  return unidos.map((b, i) => {
    const sig = unidos[i + 1]?.[0]?.inicio;
    const fin = b.at(-1)!.fin;
    // Se mantiene hasta el siguiente si el hueco es corto: sin parpadeos.
    return { palabras: b, inicio: b[0]!.inicio, fin: sig !== undefined && sig - fin < 0.6 ? sig : fin + 0.3 };
  });
}
