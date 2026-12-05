import { z } from "zod";
import { ESPECIALES, PANORAMA_META } from "./especiales";
import { MAQUETAS } from "./maquetas";
import { EscenaVoxelProps } from "./voxel/schema";

/**
 * Catálogo de componentes SIN React: id, metadatos y `propsSchema` (Zod).
 * Lo consumen el backend (validación + catálogo) y el engine (registro con el componente React).
 * Para añadir un componente: ver README.md del engine.
 */
export type ComponenteCategoria = "texto" | "datos" | "medios" | "cierre";
export type ComponenteEstado = "existente" | "nuevo";

export interface ComponenteMeta {
  id: string;
  nombre: string;
  categoria: ComponenteCategoria;
  estado: ComponenteEstado;
  descripcion: string;
  /** Nº mínimo de elementos en `escena.medios` que el componente necesita. */
  minMedios: number;
  propsSchema: z.ZodType;
}

export const ANIMACIONES_TEXTO = [
  "reveal",
  "scramble",
  "palabra_a_palabra",
  "maquina_escribir",
  "desenfoque",
  "deslizar",
  "escala_muelle",
  "mascara",
  "letra_a_letra",
  "rebote",
  "ola",
  "sin_animacion",
] as const;
export type AnimacionTexto = (typeof ANIMACIONES_TEXTO)[number];

const txt = (max = 200) => z.string().min(1).max(max);
const opt = (max = 200) => z.string().max(max).optional();
const num = z.number().finite();
const Tono = z.enum(["acento", "acento2", "texto", "bueno", "aviso", "malo"]);
const esEjemplo = z.boolean().default(false).describe("Muestra el rótulo «Datos de ejemplo» (cifras ilustrativas)");

export const TitularProps = z.object({
  texto: txt(240).describe("Titular. Las palabras de `destacadas` se resaltan"),
  destacadas: z.array(z.string().max(40)).max(6).default([]).describe("Palabras del titular a resaltar (sin distinguir mayúsculas)"),
  etiqueta: opt(40).describe("Etiqueta tipo [ SERVICIOS ] sobre el titular"),
  numero: opt(6).describe("Número de sección, p. ej. 01 (se pinta como [01])"),
  subtitulo: opt(240),
  alineacion: z.enum(["izquierda", "centro"]).default("izquierda"),
  animacion: z.enum(ANIMACIONES_TEXTO).optional().describe("Sustituye a la animación del tema"),
});

export const CifraGiganteProps = z.object({
  valor: num.describe("Valor final de la cuenta"),
  desde: num.default(0).describe("Valor inicial de la cuenta"),
  decimales: z.number().int().min(0).max(3).default(0),
  prefijo: opt(6),
  sufijo: opt(12).describe("Unidad: %, h, €, x…"),
  etiqueta: opt(60).describe("Etiqueta corta sobre la cifra"),
  texto: opt(200).describe("Frase bajo la cifra"),
  tono: Tono.default("texto"),
  esEjemplo,
});

export const AnilloProgresoProps = z.object({
  valor: z.number().min(0).max(100).describe("Porcentaje final del anillo"),
  desde: z.number().min(0).max(100).default(0),
  etiqueta: opt(40),
  texto: opt(200),
  sufijo: z.string().max(4).default("%"),
  tono: Tono.default("acento"),
  esEjemplo,
});

const Barra = z.object({ etiqueta: txt(24), valor: z.number().min(0).max(1e9), texto: opt(20).describe("Texto mostrado junto a la barra; por defecto el valor") });
export const BarrasAntesDespuesProps = z.object({
  titulo: opt(80),
  etiqueta: opt(40),
  antes: Barra,
  despues: Barra,
  unidad: z.string().max(8).default(""),
  mejorSiBaja: z.boolean().default(true).describe("true: «después» menor es mejor (horas, errores); false: mayor es mejor"),
  esEjemplo,
});

export const ImagenPantallaCompletaProps = z.object({
  titulo: opt(120),
  subtitulo: opt(200),
  oscurecer: z.number().min(0).max(0.9).default(0.35).describe("Velo oscuro (0–0.9) para que se lea el texto"),
  posicionTexto: z.enum(["abajo", "centro", "arriba"]).default("abajo"),
  medio: z.number().int().min(0).max(9).default(0).describe("Índice en `escena.medios`; el movimiento (ken_burns, zoom_zona…) y la zona salen de ese medio"),
});

export const CapturaMovilProps = z.object({
  titulo: opt(120),
  texto: opt(240),
  etiqueta: opt(40),
  puntos: z.array(txt(60)).max(4).default([]).describe("Hasta 4 puntos junto al móvil"),
  dispositivo: z.enum(["movil", "tablet"]).optional().describe("Por defecto según `tema.formas.marcoDispositivo`"),
  cambiosS: z.array(z.number().min(0).max(60)).max(8).default([]).describe("Instantes (s, locales a la escena) en que se funde a la siguiente captura de `medios`"),
});

export const CapturaNavegadorProps = z.object({
  titulo: opt(120),
  texto: opt(240),
  etiqueta: opt(40),
  url: opt(80).describe("Texto de la barra de direcciones, p. ej. tuweb.com"),
  cambiosS: z.array(z.number().min(0).max(60)).max(8).default([]),
});

export const ListaNumeradaProps = z.object({
  titulo: opt(120),
  items: z.array(z.object({ texto: txt(120), detalle: opt(160) })).min(1).max(6),
  esquema: z.enum(["corchetes", "numeros"]).default("corchetes"),
});

export const CitaTestimonioProps = z.object({
  cita: txt(320),
  autor: txt(60),
  cargo: opt(60),
  empresa: opt(60),
  animacion: z.enum(ANIMACIONES_TEXTO).optional(),
});

export const KpiDeltaProps = z.object({
  etiqueta: txt(50),
  valor: num,
  decimales: z.number().int().min(0).max(3).default(0),
  prefijo: opt(6),
  sufijo: opt(12),
  delta: num.describe("Variación; signo = dirección de la flecha"),
  deltaTexto: opt(40).describe("p. ej. «vs. mes anterior»"),
  sentido: z.enum(["sube_bueno", "baja_bueno"]).default("sube_bueno").describe("Define si la subida es verde o roja"),
  tendencia: z.array(num).min(2).max(24).optional().describe("Serie para la línea de tendencia"),
  esEjemplo,
});

export const TablaAnimadaProps = z
  .object({
    titulo: opt(100),
    columnas: z.array(txt(30)).min(2).max(5),
    filas: z.array(z.array(z.string().max(40))).min(1).max(8),
    resaltarFila: z.number().int().min(0).max(7).optional(),
    esEjemplo,
  })
  .superRefine((v, ctx) => {
    v.filas.forEach((f, i) => {
      if (f.length !== v.columnas.length) ctx.addIssue({ code: "custom", path: ["filas", i], message: `la fila tiene ${f.length} celdas y hay ${v.columnas.length} columnas` });
    });
    if (v.resaltarFila !== undefined && v.resaltarFila >= v.filas.length) ctx.addIssue({ code: "custom", path: ["resaltarFila"], message: "fila a resaltar fuera de rango" });
  });

export const CierreCtaProps = z.object({
  kicker: opt(80).describe("Frase sobre el titular, p. ej. «¿Quieres verlos tuyos?»"),
  titular: txt(120).default("Hablemos"),
  destacadas: z.array(z.string().max(40)).max(4).default([]),
  boton: txt(40).default("tuweb.com"),
  pasos: z.array(txt(60)).max(3).default([]),
  contacto: opt(80).describe("Email, teléfono o web bajo los pasos"),
  elemento: z.enum(["simbolo_girando", "ninguno"]).default("ninguno").describe("Símbolo decorativo giratorio (usa tema.formas.simbolos)"),
});

const meta = (m: ComponenteMeta) => m;

export const COMPONENTES_META: Record<string, ComponenteMeta> = Object.fromEntries(
  [
    meta({ id: "titular", nombre: "Titular", categoria: "texto", estado: "existente", minMedios: 0, descripcion: "Titular grande con palabras resaltadas (caja, subrayado o color según el tema), etiqueta [01] opcional y subtítulo.", propsSchema: TitularProps }),
    meta({ id: "cifra_gigante", nombre: "Cifra gigante con cuenta", categoria: "datos", estado: "existente", minMedios: 0, descripcion: "Cifra enorme que cuenta de un valor a otro con dígitos de ancho fijo; etiqueta y frase opcionales.", propsSchema: CifraGiganteProps }),
    meta({ id: "anillo_progreso", nombre: "Anillo de progreso", categoria: "datos", estado: "existente", minMedios: 0, descripcion: "Anillo (gauge) que se llena hasta un porcentaje con el valor contando en el centro.", propsSchema: AnilloProgresoProps }),
    meta({ id: "barras_antes_despues", nombre: "Barras antes / después", categoria: "datos", estado: "existente", minMedios: 0, descripcion: "Cifra que pasa del valor «antes» al «después» con dos barras comparativas (verde si mejora).", propsSchema: BarrasAntesDespuesProps }),
    meta({ id: "imagen_pantalla_completa", nombre: "Imagen a pantalla completa", categoria: "medios", estado: "nuevo", minMedios: 1, descripcion: "Imagen o vídeo a pantalla completa con Ken Burns o zoom a una zona, velo y titular opcional.", propsSchema: ImagenPantallaCompletaProps }),
    meta({ id: "captura_movil", nombre: "Captura en marco de móvil", categoria: "medios", estado: "existente", minMedios: 1, descripcion: "Captura(s) dentro de un marco de móvil (o tablet) con fundido entre capturas, titular y puntos.", propsSchema: CapturaMovilProps }),
    meta({ id: "captura_navegador", nombre: "Captura en marco de navegador", categoria: "medios", estado: "nuevo", minMedios: 1, descripcion: "Captura(s) dentro de un marco de navegador con barra de direcciones, titular y texto.", propsSchema: CapturaNavegadorProps }),
    meta({ id: "lista_numerada", nombre: "Lista numerada", categoria: "texto", estado: "nuevo", minMedios: 0, descripcion: "Lista de 1 a 6 elementos que entran uno a uno con numeración [01] o 1.", propsSchema: ListaNumeradaProps }),
    meta({ id: "cita_testimonio", nombre: "Cita / testimonio", categoria: "texto", estado: "nuevo", minMedios: 0, descripcion: "Cita destacada con autor, cargo y empresa.", propsSchema: CitaTestimonioProps }),
    meta({ id: "kpi_delta", nombre: "KPI con delta", categoria: "datos", estado: "existente", minMedios: 0, descripcion: "Indicador con valor que cuenta, variación ▲▼ con color semántico y línea de tendencia opcional.", propsSchema: KpiDeltaProps }),
    meta({ id: "tabla_animada", nombre: "Tabla animada", categoria: "datos", estado: "existente", minMedios: 0, descripcion: "Tabla de hasta 5 columnas y 8 filas cuyas filas entran en cascada; fila resaltable.", propsSchema: TablaAnimadaProps }),
    meta({ id: "cierre_cta", nombre: "Cierre con CTA", categoria: "cierre", estado: "existente", minMedios: 0, descripcion: "Cierre de marca: titular con palabra resaltada, botón CTA con flecha, pasos y contacto.", propsSchema: CierreCtaProps }),
  ].map((m) => [m.id, m]),
);

for (const m of [...MAQUETAS, ...ESPECIALES, PANORAMA_META]) COMPONENTES_META[m.id] = m;
/** Escena 3D de bloques. No forma parte del catálogo 2D que se ofrece a la IA: tiene su propio guion. */
COMPONENTES_META.escena_voxel = { id: "escena_voxel", nombre: "Escena voxel", categoria: "texto", estado: "nuevo", minMedios: 0, descripcion: "Escena 3D de bloques descrita como datos.", propsSchema: EscenaVoxelProps };

export const COMPONENTE_IDS = Object.keys(COMPONENTES_META);

export type PropsDe = {
  titular: z.infer<typeof TitularProps>;
  cifra_gigante: z.infer<typeof CifraGiganteProps>;
  anillo_progreso: z.infer<typeof AnilloProgresoProps>;
  barras_antes_despues: z.infer<typeof BarrasAntesDespuesProps>;
  imagen_pantalla_completa: z.infer<typeof ImagenPantallaCompletaProps>;
  captura_movil: z.infer<typeof CapturaMovilProps>;
  captura_navegador: z.infer<typeof CapturaNavegadorProps>;
  lista_numerada: z.infer<typeof ListaNumeradaProps>;
  cita_testimonio: z.infer<typeof CitaTestimonioProps>;
  kpi_delta: z.infer<typeof KpiDeltaProps>;
  tabla_animada: z.infer<typeof TablaAnimadaProps>;
  cierre_cta: z.infer<typeof CierreCtaProps>;
};
