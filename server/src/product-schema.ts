// Bloque `producto` (formato tixora-producto/1) de un diseno.json.
import { z } from 'zod';

export const PRODUCT_TYPES = ['video', 'historia', 'carrusel'] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

const origin = z.enum(['trabajos', 'estimado', 'mixto']);
const int = z.number().int();
const margin = z.number().min(0);
const note = z.strictObject({ id: z.string(), descripcion: z.string(), origen: origin });

const perType = z.strictObject({
  pieza: z.strictObject({
    admite: z.array(z.enum(['animacion', 'imagen'])).min(1),
    ancho: int,
    alto: int,
    aspecto: z.string(),
    fps: z.number().optional(),
    duracionS: z.number().optional(),
  }),
  zonasSeguras: z.strictObject({
    top: margin,
    bottom: margin,
    left: margin,
    right: margin,
    franjaLibreY: z.strictObject({ desde: z.number(), hasta: z.number() }).optional(),
    costuraSinTextoPx: z.number().optional(),
  }),
  piezas: z.strictObject({ min: int.min(1), max: int.max(10), observado: z.strictObject({ min: int, max: int }) }),
  roles: z.array(note),
  serie: z
    .strictObject({ descripcion: z.string(), origen: z.string(), patronDia: z.record(z.string(), z.string()).optional() })
    .nullable(),
  continuidad: z.strictObject({ mecanismos: z.array(note) }).nullable(),
  voz: z.strictObject({ presente: z.boolean(), admitida: z.boolean(), nota: z.string() }),
  salida: z.array(z.enum(['mp4', 'png'])).min(1),
  bucle: z.strictObject({ periodoS: z.number(), repeticiones: int, perfecto: z.boolean() }).nullable(),
  origen: origin,
  estimado: z.array(z.string()),
});

export const ProductSchema = z.strictObject({
  esquema: z.literal('tixora-producto/1'),
  tiposAdmitidos: z.array(z.enum(PRODUCT_TYPES)).min(1),
  porTipo: z.partialRecord(z.enum(PRODUCT_TYPES), perType),
});
export type Product = z.infer<typeof ProductSchema>;
