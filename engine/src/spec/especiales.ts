/**
 * Piezas especiales (SIN React): tramos de panorama ilustrado, clips de curso (cortinilla, cartel de pausa, diagrama)
 * y objetos 3D. Todo son datos: la IA elige de listas cerradas y el motor decide la colocación para que nada se tape.
 */
import { z } from "zod";
import type { ComponenteMeta } from "./componentes";

const txt = (max: number) => z.string().min(1).max(max);
const opt = (max: number) => z.string().max(max).optional();

export const ILUSTRACIONES = ["ciudad", "tienda", "portatil", "calendario", "movil", "documentos", "reloj", "paquetes", "grafico", "sobre", "lista"] as const;
export const CRUCES = ["burbuja", "nube", "sol", "luna", "avion_papel", "flecha", "papeles", "engranaje"] as const;
export const MOMENTOS = ["amanecer", "mediodia", "tarde", "atardecer", "noche"] as const;
export type Ilustracion = (typeof ILUSTRACIONES)[number];
export type Cruce = (typeof CRUCES)[number];
export type Momento = (typeof MOMENTOS)[number];

/** Lo que escribe la IA para una diapositiva del panorama. */
export const TramoShape = {
  titulo: txt(34).describe("Titular muy corto del tramo"),
  destacada: opt(20).describe("Palabra del titular que va en caja de color"),
  texto: opt(80),
  etiqueta: opt(22).describe("p. ej. Paso 1, 09:00"),
  ilustracion: z.enum(ILUSTRACIONES).optional().describe("Dibujo central"),
  rotulo: opt(16).describe("Texto dentro del dibujo (p. ej. nombre del cartel de la tienda)"),
  aviso: opt(46).describe("Tarjeta o bocadillo sobre el dibujo"),
  cruza: z.enum(CRUCES).optional().describe("Objeto partido entre esta diapositiva y la siguiente"),
  momento: z.enum(MOMENTOS).optional().describe("Solo si la historia recorre un día: cielo de ese momento"),
  boton: opt(24).describe("Solo la última: botón de acción"),
  guarda: opt(30).describe("Solo la última: frase bajo el botón"),
};
const Vecino = z.object({ momento: z.enum(MOMENTOS).optional(), cruza: z.enum(CRUCES).optional() });
export const PanoramaProps = z.object({
  ...TramoShape,
  /** Lo rellena quien monta la serie: dónde cae esta ventana dentro del lienzo único. */
  panorama: z
    .object({ indice: z.number().int().min(0).max(9), vecinos: z.array(Vecino).min(1).max(10), periodoS: z.number().min(1).max(60).default(5), quieto: z.boolean().default(false) })
    .optional(),
});

export const CortinillaProps = z.object({
  variante: z.enum(["modulo", "clase"]).default("modulo"),
  numero: opt(4).describe("p. ej. 05"),
  etiqueta: opt(24).describe("p. ej. Módulo 05, Clase 2"),
  titulo: txt(80),
  subtitulo: opt(90),
});
export const CartelPausaProps = z.object({
  etiqueta: txt(20).default("Pausa"),
  titulo: txt(80).describe("Qué hacer durante la pausa"),
  pasos: z.array(txt(56)).max(3).default([]),
});
export const DiagramaProps = z.object({
  tipo: z.enum(["flujo", "bucle", "capas"]).default("flujo"),
  titulo: opt(60),
  etiqueta: opt(30),
  centro: opt(12).describe("Rótulo central (bucle y capas)"),
  nodos: z.array(z.object({ nombre: txt(16), detalle: opt(44) })).min(2).max(5),
});

export const OBJETOS_3D = ["robot", "globo", "movil", "portatil", "engranaje", "documento", "escudo", "mazo"] as const;
export const Objeto3dProps = z.object({
  objetos: z
    .array(z.object({ tipo: z.enum(OBJETOS_3D), color: z.enum(["acento", "acento2", "blanco", "oscuro"]).default("acento") }))
    .min(1)
    .max(3)
    .describe("El primero es el principal; los otros flotan arriba a los lados"),
  sombra: z.boolean().default(true),
});

const meta = (id: string, nombre: string, descripcion: string, propsSchema: z.ZodType): ComponenteMeta => ({ id, nombre, descripcion, propsSchema, categoria: "texto", estado: "nuevo", minMedios: 0 });

export const ESPECIALES: ComponenteMeta[] = [
  meta("cortinilla", "Cortinilla de módulo o clase", "Número gigante pálido, etiqueta con línea, título y subtítulo.", CortinillaProps),
  meta("cartel_pausa", "Cartel de pausa", "Recuadro con esquinas en L, icono de pausa, qué hacer y hasta 3 pasos.", CartelPausaProps),
  meta("diagrama", "Diagrama", "Cajas y flechas (flujo), ciclo (bucle) o anillos con leyenda (capas), de 2 a 5 nodos.", DiagramaProps),
  meta("objeto3d", "Objetos 3D", "De 1 a 3 objetos 3D brillantes que flotan (robot, globo de chat, móvil, portátil…). Sin texto.", Objeto3dProps),
];
/** Solo se ofrece en carruseles panorámicos. */
export const PANORAMA_META = meta("panorama", "Tramo de panorama", "Diapositiva de un lienzo continuo ilustrado.", PanoramaProps);
