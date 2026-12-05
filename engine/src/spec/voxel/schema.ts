// Escena voxel como DATOS: modelos de bloques y primitivas, objetos, cámara, luces, etiquetas. Sin código ni colores libres.
import { z } from "zod";

/** Colores de la paleta del diseño y materiales fijos. */
export const COLORES_DISENO = ["fondo", "secundario", "acento", "acento2", "texto", "textoSec", "linea", "bueno", "aviso", "malo"] as const;
export const MATERIALES = {
  blanco: "#f2f3f1", negro: "#15181c", gris: "#9aa3ab", gris_oscuro: "#3a4149", madera: "#a77d55", madera_oscura: "#5a3f2e",
  piel: "#e0ac87", pelo: "#3a2a1e", planta: "#3b7a4c", metal: "#c9cfd4", cristal: "#a9d8e6", agua: "#4fa3c7",
  tierra: "#8a6446", arena: "#dcc7a1", terracota: "#b8643f", dorado: "#d9a93c", rojo: "#d4503f", amarillo: "#f2c744",
} as const;
export const COLORES_VOXEL = [...COLORES_DISENO, ...(Object.keys(MATERIALES) as (keyof typeof MATERIALES)[])] as const;
export type ColorVoxel = (typeof COLORES_VOXEL)[number];
const Color = z.enum(COLORES_VOXEL);

export const LIBRERIA_IDS = [
  "persona", "robot", "mesa", "escritorio", "silla", "sofa", "mostrador", "estanteria", "cama", "lampara", "planta", "arbol",
  "casa", "edificio", "tienda", "coche", "furgoneta", "caja", "monedas", "pantalla", "movil", "panel", "documento", "lupa",
] as const;
export type LibreriaId = (typeof LIBRERIA_IDS)[number];
export const POSES = ["de_pie", "saluda", "senala", "brazos_arriba", "pensando", "telefono", "camina", "sentado"] as const;
export type Pose = (typeof POSES)[number];

export const LIMITES = { objetos: [3, 24], modelos: 8, partes: 40, partesGrupo: 12, bloques: 12_000, etiquetas: 4, planos: 5, textoEtiqueta: 24, lineas: 4, textoLinea: 18 } as const;

const entero = (min: number, max: number) => z.number().int().min(min).max(max);
const Pos = z.object({ x: entero(-40, 40), y: entero(-8, 48), z: entero(-40, 40) });
const Tam = z.object({ x: entero(1, 40), y: entero(1, 40), z: entero(1, 40) });
const mod = {
  repetir: z.object({ veces: entero(2, 16), paso: Pos }).optional(),
  /** Duplica la parte reflejada respecto al plano x=0 (o z=0) del modelo. */
  espejo: z.enum(["x", "z"]).optional(),
};
const Caja = z.object({ tipo: z.literal("caja"), pos: Pos, tam: Tam, color: Color, ...mod });
const Cilindro = z.object({ tipo: z.literal("cilindro"), pos: Pos, radio: entero(1, 14), alto: entero(1, 40), color: Color, ...mod });
const Esfera = z.object({ tipo: z.literal("esfera"), pos: Pos, radio: entero(1, 10), color: Color, ...mod });
const Tejado = z.object({ tipo: z.literal("tejado"), pos: Pos, tam: Tam, color: Color, ...mod });
const Primitiva = z.discriminatedUnion("tipo", [Caja, Cilindro, Esfera, Tejado]);
const Grupo = z.object({ tipo: z.literal("grupo"), pos: Pos, partes: z.array(Primitiva).min(1).max(LIMITES.partesGrupo), ...mod });
export const ParteSchema = z.discriminatedUnion("tipo", [Caja, Cilindro, Esfera, Tejado, Grupo]);
export type Parte = z.infer<typeof ParteSchema>;

const Id = z.string().min(1).max(24).regex(/^[a-z0-9_]+$/, "solo minúsculas, números y _");
export const ModeloSchema = z.object({ id: Id, partes: z.array(ParteSchema).min(1).max(LIMITES.partes) });

const Fraccion = z.number().min(0).max(1);
export const ANIMACIONES_VOXEL = ["aparecer", "flotar", "girar", "saltar", "latir", "mover"] as const;
const Animacion = z.object({
  tipo: z.enum(ANIMACIONES_VOXEL),
  /** Fracción de la escena en la que empieza. */
  desde: Fraccion.default(0),
  /** Solo `mover`: destino en el suelo. */
  hacia: z.object({ x: entero(-40, 40), z: entero(-40, 40) }).optional(),
});

export const ObjetoSchema = z.object({
  id: Id,
  /** Id de la biblioteca o de un modelo de `modelos`. */
  modelo: z.string().min(1).max(24),
  x: entero(-40, 40),
  z: entero(-40, 40),
  /** Altura sobre el suelo: solo con `flota`. */
  y: entero(0, 40).default(0),
  giro: entero(-180, 180).default(0),
  escala: z.number().min(0.5).max(2.5).default(1),
  sobre: Id.optional(),
  flota: z.boolean().default(false),
  pose: z.enum(POSES).optional(),
  color: Color.optional(),
  color2: Color.optional(),
  plantas: entero(2, 7).optional(),
  /** Texto de la pantalla (pantalla, movil, panel, documento). */
  lineas: z.array(z.string().min(1).max(LIMITES.textoLinea)).max(LIMITES.lineas).optional(),
  animaciones: z.array(Animacion).max(3).default([]),
});
export type Objeto = z.infer<typeof ObjetoSchema>;

export const PlanoSchema = z.object({
  desde: Fraccion.default(0),
  /** Objetos que encuadra; vacío = toda la escena. La distancia se calcula sola. */
  mirar: z.array(Id).max(8).default([]),
  giro: entero(-55, 55).default(18),
  altura: entero(6, 50).default(18),
  zoom: z.number().min(0.7).max(1.35).default(1),
});
export type Plano = z.infer<typeof PlanoSchema>;

export const EscenaVoxelSchema = z.object({
  modelos: z.array(ModeloSchema).max(LIMITES.modelos).default([]),
  objetos: z.array(ObjetoSchema).min(LIMITES.objetos[0]).max(LIMITES.objetos[1]),
  camara: z.array(PlanoSchema).min(1).max(LIMITES.planos),
  luces: z
    .object({
      intensidad: z.number().min(0.6).max(1.4).default(1),
      direccion: entero(-180, 180).default(35),
      acentos: z.array(z.object({ objeto: Id, color: Color })).max(3).default([]),
    })
    .prefault({}),
  etiquetas: z.array(z.object({ texto: z.string().min(1).max(LIMITES.textoEtiqueta), objeto: Id, color: Color.default("acento"), desde: Fraccion.default(0.2) })).max(LIMITES.etiquetas).default([]),
  /** Haces de luz que unen dos objetos. */
  conexiones: z.array(z.object({ de: Id, a: Id, color: Color.default("acento2"), desde: Fraccion.default(0.3) })).max(4).default([]),
});
export type EscenaVoxel = z.infer<typeof EscenaVoxelSchema>;

export const EscenaVoxelProps = z.object({
  escena: EscenaVoxelSchema,
  etiqueta: z.string().max(40).optional(),
  titular: z.string().max(80).optional(),
  destacadas: z.array(z.string().max(40)).max(4).default([]),
  tarjeta: z.object({ titulo: z.string().min(1).max(28), cifra: z.string().max(10).optional(), texto: z.string().max(48).optional() }).optional(),
});

export const ESTILOS_VOXEL = ["estudio_claro", "estudio_oscuro", "maqueta", "presentador_movil", "portada"] as const;
export type EstiloVoxel = (typeof ESTILOS_VOXEL)[number];
