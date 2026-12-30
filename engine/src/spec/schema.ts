import { z } from "zod";
import { ANIMACIONES_TEXTO, COMPONENTES_META } from "./componentes";
import { EPS, duracionDeEscenas, duracionExtraFinalS, resolverTransicion } from "./tiempos";
import { DICTADOS_NUMEROS } from "./numeros";
import { PropioSchema } from "./propio";
import { HexColor, LocalUrl } from "./urls";
import { ESTILOS_VOXEL } from "./voxel/schema";

export const SPEC_VERSION = 1 as const;
export const MAX_DURACION_S = 60;

/** Lienzo de diseño: el lado corto siempre mide 1080. La resolución final se aplica con `scale` al renderizar. */
export const FORMATOS = {
  "9:16": { ancho: 1080, alto: 1920 },
  "16:9": { ancho: 1920, alto: 1080 },
  "1:1": { ancho: 1080, alto: 1080 },
  "1:1-1200": { ancho: 1200, alto: 1200 },
  "4:5": { ancho: 1080, alto: 1350 },
  "21:9": { ancho: 2520, alto: 1080 },
} as const;
export type Orientacion = keyof typeof FORMATOS;
export const ESCALA_RESOLUCION = { "720p": 2 / 3, "1080p": 1 } as const;

// ---------------------------------------------------------------- formato
export const FormatoSchema = z
  .object({
    ancho: z.number().int(),
    alto: z.number().int(),
    fps: z.union([z.literal(24), z.literal(30), z.literal(60)]).default(30),
    duracionFrames: z.number().int().min(1).max(MAX_DURACION_S * 60),
    /** Escala de render: 720p → 2/3 (0.667), 1080p → 1. Se pasa a `renderMedia({ scale })`. */
    escala: z.number().min(0.25).max(1).default(1),
  })
  .superRefine((f, ctx) => {
    const ok = Object.values(FORMATOS).some((x) => x.ancho === f.ancho && x.alto === f.alto);
    if (!ok) {
      const lista = Object.entries(FORMATOS).map(([k, v]) => `${k} = ${v.ancho}×${v.alto}`).join(", ");
      ctx.addIssue({ code: "custom", message: `formato ${f.ancho}×${f.alto} no admitido (${lista})` });
    }
  });

// ---------------------------------------------------------------- tema
export const ColoresSchema = z.object({
  fondo: HexColor.default("#fafbfc"),
  secundario: HexColor.default("#e6eff6"),
  acento: HexColor.default("#528cbb"),
  acento2: HexColor.default("#b1eaf2"),
  texto: HexColor.default("#111111"),
  textoSec: HexColor.default("#4a5560"),
  /** Color de los botones (CTA) y de la caja de los subtítulos. Sin valor: acento / acento2 según el estilo de botón. */
  boton: HexColor.optional(),
  linea: HexColor.default("#9ebed8"),
  /** Semánticos: solo para cifras y gráficas. */
  bueno: HexColor.default("#2f9e7a"),
  aviso: HexColor.default("#e0873a"),
  malo: HexColor.default("#d4503f"),
});

const Familia = z.string().min(1).max(60).regex(/^[\p{L}\p{N} _.\-]+$/u, "nombre de familia con caracteres no válidos");
export const TipografiasSchema = z.object({
  titulos: Familia.default("Figtree"),
  subtitulos: Familia.default("Figtree"),
  texto: Familia.default("Figtree"),
  etiqueta: Familia.default("Space Mono"),
});

export const FuenteSchema = z.object({
  familia: Familia,
  peso: z.number().int().min(100).max(900).default(400),
  estilo: z.enum(["normal", "italic"]).default("normal"),
  src: LocalUrl,
});

export const FormasSchema = z.object({
  radio: z.enum(["cuadrado", "suave", "redondeado", "pildora"]).default("cuadrado"),
  boton: z.enum(["solido", "contorno", "flecha", "texto"]).default("flecha"),
  corchetes: z.boolean().default(true),
  bordePx: z.number().min(0).max(6).default(2),
  sombra: z.enum(["ninguna", "suave", "elevada", "bloque"]).default("ninguna"),
  esquinasL: z.boolean().default(true),
  simbolos: z.boolean().default(false),
  marcoDispositivo: z.enum(["movil", "navegador", "tablet", "ninguno"]).default("movil"),
  /** Forma de las etiquetas (chips): fondo sólido, solo contorno, píldora, cuadrado o sin fondo. */
  chip: z.enum(["solido", "contorno", "pildora", "cuadrado", "sin_fondo"]).default("solido"),
  /** Color de la sombra dura (`sombra: bloque`) de las tarjetas. */
  sombraColor: HexColor.optional(),
});

export const ESTILOS_GRAFICO = ["editorial", "solido", "contorno", "degradado"] as const;
export const ANIMACIONES_GRAFICO = ["automatica", "sin_animacion", "barrido", "rebote"] as const;
/** Aspecto y animación de los gráficos de datos (cifra, anillo, barras, KPI, tabla). */
export const GraficosSchema = z.object({
  estilo: z.enum(ESTILOS_GRAFICO).default("editorial"),
  animacion: z.enum(ANIMACIONES_GRAFICO).default("automatica"),
});

export const EFECTOS_TEXTO = [
  "sombra_suave",
  "sombra_dura",
  "sombra_bloque",
  "contorno",
  "contorno_grueso",
  "glow",
  "glow_neon",
  "caja_resalte",
  "subrayado",
  "tachado",
  "degradado",
  "fondo_texto",
  "fondo_cristal",
  "cursiva_clave",
] as const;
export const OTROS_EFECTOS = ["zoom_lento", "paneo", "grano", "vineta", "particulas", "parallax", "simbolo_giratorio", "desenfoque_movimiento", "banda_lectura"] as const;

/** Ajustes de un rol tipográfico. Sin valor, el motor usa los del componente. */
export const RolTipograficoSchema = z.object({
  peso: z.number().int().min(100).max(900).optional(),
  /** Interletraje en em. */
  tracking: z.number().min(-0.1).max(0.3).optional(),
  interlineado: z.number().min(0.8).max(2).optional(),
  /** Tamaño máximo en px de diseño (lado corto 1080). Solo titulares. */
  tamanoPx: z.number().min(16).max(320).optional(),
});
const Bezier = z.tuple([z.number().min(0).max(1), z.number().min(-1).max(2), z.number().min(0).max(1), z.number().min(-1).max(2)]);
export const CURVAS = ["editorial", "power2", "power3", "expo", "lineal"] as const;
export const AMBIENTES = ["auto", "ninguno", "luces", "cielo", "noche"] as const;

export const TemaSchema = z.object({
  tipografia: z.object({ titulos: RolTipograficoSchema.optional(), subtitulos: RolTipograficoSchema.optional(), texto: RolTipograficoSchema.optional(), etiqueta: RolTipograficoSchema.optional() }).prefault({}),
  /** Curva de las entradas: nombre o los cuatro puntos de un cubic-bezier. */
  curva: z.union([z.enum(CURVAS), Bezier]).default("editorial"),
  /** Relleno exacto del degradado de texto y cajas. */
  degradado: z.object({ angulo: z.number().min(0).max(360).default(100), paradas: z.array(z.object({ color: HexColor, en: z.number().min(0).max(100) })).min(2).max(6) }).optional(),
  /** Fondo animado de las escenas claras. `auto` lo decide según el estilo. */
  ambiente: z.enum(AMBIENTES).default("auto"),
  colores: ColoresSchema.prefault({}),
  tipografias: TipografiasSchema.prefault({}),
  fuentes: z.array(FuenteSchema).max(24).default([]),
  escalaTexto: z.number().min(0.75).max(1.5).default(1),
  formas: FormasSchema.prefault({}),
  graficos: GraficosSchema.prefault({}),
  efectosTexto: z.array(z.enum(EFECTOS_TEXTO)).max(8).default(["caja_resalte"]),
  animacionTexto: z.array(z.enum(ANIMACIONES_TEXTO)).max(4).default(["reveal"]),
  velocidadAnimacion: z.enum(["lenta", "normal", "rapida"]).default("normal"),
  intensidadAnimacion: z.enum(["sutil", "marcada"]).default("sutil"),
  otrosEfectos: z.array(z.enum(OTROS_EFECTOS)).max(8).default([]),
});

// ---------------------------------------------------------------- zonas seguras / audio / subtítulos / logo / flujo
export const ZonasSegurasSchema = z.object({
  top: z.number().min(0).max(1200).default(0),
  bottom: z.number().min(0).max(1200).default(0),
  left: z.number().min(0).max(1200).default(0),
  right: z.number().min(0).max(1200).default(0),
});

const Palabra = z.object({ palabra: z.string().max(80), inicio: z.number().min(0), fin: z.number().min(0) });
/** Punto de la envolvente de volumen de la música (ducking ya calculado por el backend). `t` en segundos de la línea de tiempo. */
export const PuntoVolumenSchema = z.object({ t: z.number().min(0).max(MAX_DURACION_S + 30), vol: z.number().min(0).max(1) });
/** Audio que reproduce el render: voz, música (con fundidos y envolvente de volumen opcional) y efectos. Con `transparente: true` no se reproduce nada. */
export const TIPOS_EFECTO = ["whoosh", "clic", "pop", "ding", "error", "tick"] as const;
export const AudioSchema = z.object({
  voz: z.object({ src: LocalUrl, palabras: z.array(Palabra).max(4000).default([]), volumen: z.number().min(0).max(1).default(1) }).nullable().default(null),
  musica: z
    .object({
      src: LocalUrl,
      /** Volumen fijo (se usa si no hay `envolvente`). */
      volumen: z.number().min(0).max(1).default(0.25),
      ducking: z.boolean().default(true),
      fundidos: z.boolean().default(true),
      fundidoEntradaS: z.number().min(0).max(10).default(1),
      fundidoSalidaS: z.number().min(0).max(10).default(2),
      /** Volumen exacto mientras habla la voz y en los huecos (sustituye al ducking por defecto). */
      niveles: z.object({ hablando: z.number().min(0).max(1), huecos: z.number().min(0).max(1) }).optional(),
      /** Envolvente opcional `[{t, vol}]` (interpolación lineal, `t` creciente). Si existe sustituye al volumen fijo: es el ducking ya calculado. */
      envolvente: z
        .array(PuntoVolumenSchema)
        .max(2000)
        .refine((p) => p.every((x, i) => i === 0 || x.t >= p[i - 1].t), "los puntos de la envolvente deben estar ordenados por `t`")
        .optional(),
    })
    .nullable()
    .default(null),
  efectos: z
    .array(z.object({ tipo: z.enum(TIPOS_EFECTO), src: LocalUrl, enS: z.number().min(0).max(MAX_DURACION_S + 12), volumen: z.number().min(0).max(1).default(0.6) }))
    .max(64)
    .default([]),
});

export const ESTILOS_SUBTITULO = ["palabra_activa_caja", "palabra_activa_color", "karaoke", "palabra_grande", "frase", "linea_clasica"] as const;
export const SubtitulosSchema = z.object({
  /** Con `sinVoz` (sin `audio.voz.palabras`) no hay nada que subtitular: se omiten aunque `activos` sea true. */
  activos: z.boolean().default(false),
  estilo: z.enum(ESTILOS_SUBTITULO).default("palabra_activa_caja"),
  posicion: z.enum(["inferior", "centro", "superior", "zona_segura"]).default("inferior"),
  palabrasPorBloque: z.number().int().min(1).max(8).default(4),
  escala: z.number().min(0.5).max(2).default(1),
  /** texto: color base · resalte: palabra activa/relleno · caja: caja de la palabra activa (estilo caja) · fondo: barra de `linea_clasica`. Sin valor → se deducen del tema y del fondo de la escena. */
  colores: z.object({ texto: HexColor.optional(), resalte: HexColor.optional(), caja: HexColor.optional(), fondo: HexColor.optional() }).prefault({}),
  sombra: z.boolean().default(false),
  contorno: z.boolean().default(false),
  barraProgreso: z.boolean().default(false),
  /** Posición y tamaño exactos en px de diseño. */
  yPx: z.number().min(0).max(1900).optional(),
  tamanoPx: z.number().min(24).max(200).optional(),
  /** Palabras clave: se pintan con `pesoClave`. El primer bloque puede ir más grande (`escalaGancho`). */
  claves: z.array(z.string().max(40)).max(40).default([]),
  pesoClave: z.number().int().min(100).max(900).optional(),
  escalaGancho: z.number().min(1).max(1.6).default(1),
  mayusculas: z.boolean().default(false),
  /** Texto de los números en los subtítulos: `normal` (enteros 0–999 con letra: «veinte») o `cifras` («20»). Solo cambia lo que se muestra, no la voz. */
  dictadoNumeros: z.enum(DICTADOS_NUMEROS).default("normal"),
  /** Idioma de la voz (código ISO, p. ej. `es`, `en`). El dictado de números solo transforma `es` y `en`; en otro idioma el texto se deja igual. */
  idioma: z.string().min(2).max(8).default("es"),
});

export const MODOS_LOGO = ["todas", "inicio_final", "ia", "nunca"] as const;
export const LogoSchema = z.object({
  modo: z.enum(MODOS_LOGO).default("nunca"),
  posicion: z.enum(["arriba_derecha", "arriba_izquierda", "abajo_izquierda", "abajo_derecha", "arriba_centro", "abajo_centro", "centro"]).default("arriba_derecha"),
  variante: z.enum(["simbolo", "lockup", "ambos"]).default("ambos"),
  tamano: z.enum(["S", "M", "L"]).default("M"),
  opacidad: z.number().min(0).max(1).default(1),
  /** Con `true` (defecto) el logo respeta las zonas seguras y los márgenes; con `false` se pega al borde del lienzo (margen del 3 %). */
  zonaSegura: z.boolean().default(true),
  /** Logo completo (lockup). `srcClaro` = versión para fondos claros, `srcOscuro` = versión para fondos oscuros. Si solo hay una, la otra se deriva en monocromo. */
  srcClaro: LocalUrl.optional().describe("Logo para fondos claros"),
  srcOscuro: LocalUrl.optional().describe("Logo para fondos oscuros"),
  /** Símbolo/icono (kit de marca `icono`), mismas reglas claro/oscuro. */
  iconoClaro: LocalUrl.optional().describe("Símbolo para fondos claros"),
  iconoOscuro: LocalUrl.optional().describe("Símbolo para fondos oscuros"),
  /** Sobre fondos oscuros el logo se pinta en blanco. */
  monocromoEnOscuro: z.boolean().default(false),
  /** Nombre de marca para el logotipo de respaldo (si no hay imágenes). */
  nombre: z.string().max(40).optional(),
  /** Marca de agua global (visible aunque `modo` sea `nunca`): texto o el logo en pequeño. */
  marcaAgua: z.string().max(60).optional(),
  marcaAguaModo: z.enum(["texto", "logo"]).default("texto"),
});

export const TIPOS_TRANSICION = ["corte", "fundido", "cortina", "deslizar", "empujar", "cortina_lateral", "cortina_circular", "giro", "zoom", "desenfoque", "glitch", "reloj"] as const;
export const EASINGS_TRANSICION = ["editorial", "lineal", "suave", "rebote"] as const;
export const DIRECCIONES = ["izquierda", "derecha", "arriba", "abajo"] as const;

export const TransicionSchema = z.object({
  activa: z.boolean().default(false),
  tipo: z.enum(TIPOS_TRANSICION).default("fundido"),
  duracionS: z.number().min(0.2).max(1.2).default(0.55),
  easing: z.enum(EASINGS_TRANSICION).default("editorial"),
  /** El sonido lo reproduce el audio (`audio.efectos`); el flag solo sirve para que el backend lo programe (`instantesWhoosh`). */
  whoosh: z.boolean().default(false),
  /** Lado por el que entra la escena (deslizar, empujar, cortina lateral). */
  direccion: z.enum(DIRECCIONES).default("derecha"),
});
/** Override por escena: la transición de ENTRADA de esa escena (la que la une con la anterior). */
export const TransicionEscenaSchema = z.object({
  activa: z.boolean().optional(),
  tipo: z.enum(TIPOS_TRANSICION).optional(),
  duracionS: z.number().min(0.2).max(1.2).optional(),
  easing: z.enum(EASINGS_TRANSICION).optional(),
  whoosh: z.boolean().optional(),
  direccion: z.enum(DIRECCIONES).optional(),
});

export const TIPOS_INICIO = ["ninguno", "gancho", "logo", "titular", "pregunta", "cifra"] as const;
/** El inicio se dibuja SOBRE la línea de tiempo en [0, duracionS] (no añade tiempo): el planner deja libre ese tramo (la primera escena empieza en `duracionS` o debajo del inicio). */
export const InicioSchema = z.object({
  tipo: z.enum(TIPOS_INICIO).default("ninguno"),
  duracionS: z.number().min(0.5).max(5).default(2),
  /** gancho/titular/pregunta: texto. En `gancho`, si falta se usa la primera frase de `audio.voz.palabras`. */
  texto: z.string().max(140).optional(),
  /** titular: línea pequeña sobre el titular; cifra: etiqueta bajo la cifra. */
  etiqueta: z.string().max(60).optional(),
  /** cifra: la cifra tal cual se muestra, p. ej. «87 %», «3x», «+120». */
  cifra: z.string().max(14).optional(),
  fondo: z.enum(["fondo", "secundario", "acento", "acento2", "oscuro"]).default("fondo"),
});

export const TIPOS_FINAL = ["ninguno", "cta", "logo_url", "resumen", "congelado"] as const;
export const ContactoSchema = z.object({
  url: z.string().max(80).optional(),
  email: z.string().max(80).optional(),
  telefono: z.string().max(30).optional(),
  redes: z.array(z.string().max(40)).max(4).default([]),
});
/**
 * El final se AÑADE tras la última escena: `duracionS` (cta/logo_url/resumen) + `estaticoS` (la pantalla de cierre, o el último fotograma
 * de la última escena en `congelado`/`ninguno`, se mantiene fija). Duración total = fin de escenas + eso (ver `duracionTotalS`).
 */
export const FinalSchema = z.object({
  tipo: z.enum(TIPOS_FINAL).default("ninguno"),
  estaticoS: z.number().min(0).max(10).default(0),
  /** Duración de la animación de cierre (cta/logo_url/resumen). Ignorada en `congelado`/`ninguno`. */
  duracionS: z.number().min(1).max(10).default(3),
  /** cta: titular del cierre («Cuéntanos tu problema» por defecto). */
  textoCta: z.string().max(80).optional(),
  kicker: z.string().max(80).optional(),
  pasos: z.array(z.string().min(1).max(60)).max(3).default([]),
  /** resumen: líneas `[01] …`. */
  resumen: z.array(z.string().min(1).max(80)).max(5).default([]),
  contacto: ContactoSchema.prefault({}),
  pieLegal: z.string().max(160).optional(),
  elemento: z.enum(["simbolo_girando", "logo", "nada"]).default("nada"),
  fondo: z.enum(["fondo", "secundario", "acento", "acento2", "oscuro"]).default("fondo"),
  fundidoFinal: z.boolean().default(false),
  fundidoColor: z.enum(["negro", "blanco"]).default("negro"),
});

// ---------------------------------------------------------------- escenas
export const FONDOS_ESCENA = ["fondo", "secundario", "acento", "acento2", "oscuro", "transparente"] as const;

const Zona = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), w: z.number().min(0.02).max(1), h: z.number().min(0.02).max(1) });
export const COMO_MEDIO = ["pantalla_completa", "marco_movil", "marco_navegador", "marco_tablet", "tarjeta_flotante", "fondo_desenfocado", "recorte_circular", "recorte_cuadrado", "lado_a_lado", "ninguno"] as const;
export const MOVIMIENTOS_MEDIO = ["ninguno", "zoom_lento", "ken_burns", "paneo", "zoom_zona", "scroll", "parallax"] as const;
export const ENTRADAS_MEDIO = ["ninguna", "fundido", "abajo", "deslizar", "pop"] as const;
export const TIPOS_ANOTACION = ["recuadro", "flecha", "circulo", "subrayado", "resaltado", "numero", "etiqueta", "texto", "difuminar", "pixelar"] as const;

/** Anotación sobre la imagen. `zona` en fracciones 0–1 de la imagen (no de la caja). `difuminar`/`pixelar` equivalen a `ocultar`. */
export const AnotacionSchema = z.object({
  tipo: z.enum(TIPOS_ANOTACION),
  zona: Zona,
  texto: z.string().max(80).optional(),
  color: HexColor.optional(),
  /** Segundos desde que aparece el medio. Por defecto escalonado (0.4 s + 0.35 s por anotación). */
  desdeS: z.number().min(0).max(MAX_DURACION_S).optional(),
});
/** Zona a tapar. Se aplica EN EL RENDER sobre los píxeles de la imagen/vídeo (copia filtrada recortada a la zona); el fotograma exportado no conserva el contenido original. */
export const OcultarSchema = z.object({ zona: Zona, modo: z.enum(["difuminar", "pixelar"]).default("difuminar") });

export const AnclaMedioSchema = z
  .object({
    tipo: z.enum(["palabra", "segundo", "escena"]),
    /** «cuando diga…»: palabra de la voz. */
    palabra: z.string().max(60).optional(),
    /** Qué aparición de la palabra (1 = la primera). */
    ocurrencia: z.number().int().min(1).max(50).default(1),
    /** Segundo absoluto de la línea de tiempo. */
    segundo: z.number().min(0).max(MAX_DURACION_S).optional(),
  })
  .describe("Trazabilidad de la colocación: la resuelve el planner con `resolverAncla` y rellena desdeS/hastaS");

export const MedioSchema = z.object({
  src: LocalUrl,
  tipo: z.enum(["imagen", "video"]),
  /** Texto libre de trazabilidad («cuando diga automatiza»). El motor NO lo interpreta: usa `desdeS/hastaS`. */
  donde: z.string().max(80).optional(),
  ancla: AnclaMedioSchema.optional(),
  /** Ventana de aparición en SEGUNDOS DESDE EL INICIO DE LA ESCENA. Sin ellas: toda la escena. */
  desdeS: z.number().min(0).max(MAX_DURACION_S).optional(),
  hastaS: z.number().min(0).max(MAX_DURACION_S).optional(),
  como: z.enum(COMO_MEDIO).default("ninguno"),
  movimiento: z.enum(MOVIMIENTOS_MEDIO).default("ninguno"),
  entrada: z.enum(ENTRADAS_MEDIO).default("ninguna"),
  /** Fracciones (0–1) de la imagen visible; necesaria para `zoom_zona`. */
  zona: Zona.optional(),
  /** Zona de interés: `zoom` (acerca a ella) o `resaltado` (oscurece el resto y la enmarca). */
  zonaInteres: Zona.extend({ modo: z.enum(["zoom", "resaltado"]).default("zoom") }).optional(),
  anotaciones: z.array(AnotacionSchema).max(10).optional(),
  ocultar: z.array(OcultarSchema).max(10).optional(),
  pie: z.string().max(120).optional().describe("Pie de foto"),
  /** Solo `tipo: video`: recorte (segundos del propio vídeo) y audio (silenciado por defecto). */
  inicioS: z.number().min(0).max(3600).optional(),
  finS: z.number().min(0).max(3600).optional(),
  silenciado: z.boolean().default(true),
});

export const EscenaSchema = z.object({
  id: z.string().min(1).max(40).regex(/^[A-Za-z0-9_.-]+$/, "id con caracteres no válidos"),
  componente: z.string().min(1).max(60),
  props: z.record(z.string(), z.unknown()).default({}),
  desdeS: z.number().min(0).max(MAX_DURACION_S),
  hastaS: z.number().min(0).max(MAX_DURACION_S),
  fondo: z.enum(FONDOS_ESCENA).default("fondo"),
  medios: z.array(MedioSchema).max(10).default([]),
  /** Transición de entrada de esta escena (override de la global). */
  transicion: TransicionEscenaSchema.optional(),
  /** Con `logo.modo = "ia"`: el planner decide si el logo se ve en esta escena. */
  logo: z.boolean().optional(),
  bloqueada: z.boolean().optional(),
  /** Remates sobre la escena: pista con flecha o botón con cursor en la franja libre, y pegatina inclinada. */
  adornos: z.object({ pista: z.string().max(40).optional(), boton: z.string().max(40).optional(), pegatina: z.string().max(24).optional() }).optional(),
});

// ---------------------------------------------------------------- VideoSpec
// ---------------------------------------------------------------- serie
export const ROLES_PIEZA = ["portada", "intermedia", "cierre"] as const;
/** Continuidad de una pieza de serie. Las bandas (`topY`, `bottomY`) quedan fuera del área de contenido: las reserva quien monta el spec. */
export const SerieSchema = z.object({
  n: z.number().int().min(1).max(10),
  total: z.number().int().min(1).max(10),
  rol: z.enum(ROLES_PIEZA).nullable().default(null),
  numeracion: z.boolean().default(false),
  /** Puntos de progreso y «DESLIZA →» (carruseles). */
  desliza: z.boolean().default(false),
  /** Pestaña con chevron que asoma por el borde derecho (se omite en la última). */
  pestana: z.boolean().default(false),
  puntos: z.enum(["redondos", "cuadrados"]).default("redondos"),
  /** Rótulo arriba a la izquierda. */
  etiqueta: z.string().max(40).optional(),
  margenX: z.number().min(0).max(400),
  topY: z.number().min(0).max(1920),
  bottomY: z.number().min(0).max(1920),
});

const VideoSpecBase = z.object({
  version: z.literal(SPEC_VERSION),
  formato: FormatoSchema,
  /** Salida con canal alfa: sin fondos opacos de escena ni overlays de ambiente. */
  transparente: z.boolean().default(false),
  tema: TemaSchema.prefault({}),
  zonasSeguras: ZonasSegurasSchema.prefault({}),
  audio: AudioSchema.prefault({}),
  subtitulos: SubtitulosSchema.prefault({}),
  logo: LogoSchema.prefault({}),
  transicion: TransicionSchema.prefault({}),
  inicio: InicioSchema.prefault({}),
  final: FinalSchema.prefault({}),
  serie: SerieSchema.optional(),
  /** Ambiente de las escenas voxel. */
  voxel: z.enum(ESTILOS_VOXEL).optional(),
  /** Vídeo pre-renderizado detrás de todas las escenas (sin audio). Con `duracionS` se repite si es más corto. */
  fondoVideo: z.object({ src: LocalUrl, duracionS: z.number().min(0.5).max(600).optional() }).optional(),
  /** Bucle sin corte: las escenas ocupan un periodo que se repite tal cual. */
  bucle: z.object({ periodoS: z.number().min(2).max(30), repeticiones: z.number().int().min(1).max(12) }).optional(),
  /** Franja reservada para pistas y botones (px de diseño). */
  franjaLibre: z.object({ desde: z.number().min(0).max(1920), hasta: z.number().min(0).max(1920) }).optional(),
  /** Vídeo del usuario con gráficos encima: sustituye a las escenas. */
  propio: PropioSchema.optional(),
  escenas: z.array(EscenaSchema).max(40),
});

export const VideoSpecSchema = VideoSpecBase.superRefine((spec, ctx) => {
  const add = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
  const { fps, duracionFrames } = spec.formato;
  if (spec.propio) {
    if (spec.escenas.length) add(["escenas"], "un vídeo propio no lleva escenas");
    if (spec.formato.ancho !== 1080 || spec.formato.alto !== 1920) add(["formato"], "un vídeo propio es siempre 9:16");
    if (Math.abs(duracionFrames - Math.round(spec.propio.video.duracionS * fps)) > 1) add(["formato", "duracionFrames"], "no coincide con la duración del vídeo");
    return;
  }
  if (!spec.escenas.length) add(["escenas"], "hace falta al menos una escena");

  const ids = new Set<string>();
  spec.escenas.forEach((e, i) => {
    if (ids.has(e.id)) add(["escenas", i, "id"], `id de escena duplicado: «${e.id}»`);
    ids.add(e.id);
    if (e.hastaS <= e.desdeS + EPS) add(["escenas", i, "hastaS"], `hastaS (${e.hastaS}) debe ser mayor que desdeS (${e.desdeS})`);

    const meta = COMPONENTES_META[e.componente];
    if (!meta) {
      add(["escenas", i, "componente"], `componente «${e.componente}» no existe en el registro (disponibles: ${Object.keys(COMPONENTES_META).join(", ")})`);
      return;
    }
    const r = meta.propsSchema.safeParse(e.props);
    if (!r.success) {
      r.error.issues.forEach((iss) => add(["escenas", i, "props", ...iss.path.map((p) => (typeof p === "symbol" ? String(p) : p))], `${meta.id}: ${iss.message}`));
    }
    if (e.medios.length < meta.minMedios) add(["escenas", i, "medios"], `${meta.id} necesita al menos ${meta.minMedios} medio(s) y la escena trae ${e.medios.length}`);
    const medioIdx = (e.props as { medio?: unknown }).medio;
    if (typeof medioIdx === "number" && medioIdx >= e.medios.length) add(["escenas", i, "props", "medio"], `índice de medio ${medioIdx} fuera de rango (${e.medios.length} medios)`);
    e.medios.forEach((m, j) => {
      if (m.movimiento === "zoom_zona" && !m.zona) add(["escenas", i, "medios", j, "zona"], "zoom_zona requiere `zona`");
      if (m.desdeS !== undefined && m.hastaS !== undefined && m.hastaS <= m.desdeS + EPS) add(["escenas", i, "medios", j, "hastaS"], `hastaS (${m.hastaS}) debe ser mayor que desdeS (${m.desdeS}); son segundos desde el inicio de la escena`);
      if (m.desdeS !== undefined && m.desdeS >= e.hastaS - e.desdeS - EPS) add(["escenas", i, "medios", j, "desdeS"], `desdeS (${m.desdeS}) cae fuera de la escena (dura ${(e.hastaS - e.desdeS).toFixed(2)} s); son segundos desde el inicio de la escena`);
      if (m.inicioS !== undefined && m.finS !== undefined && m.finS <= m.inicioS + EPS) add(["escenas", i, "medios", j, "finS"], `finS (${m.finS}) debe ser mayor que inicioS (${m.inicioS})`);
      if ((m.inicioS !== undefined || m.finS !== undefined || !m.silenciado) && m.tipo !== "video") add(["escenas", i, "medios", j, "tipo"], "inicioS/finS/silenciado solo aplican a medios de tipo video");
    });
  });

  const d = duracionDeEscenas(spec.escenas);
  if (d.totalS > MAX_DURACION_S + EPS) add(["escenas"], `la suma de escenas menos solapes dura ${d.totalS.toFixed(2)} s y el máximo es ${MAX_DURACION_S} s`);
  if (d.finS > MAX_DURACION_S + EPS) add(["escenas"], `la última escena termina en ${d.finS.toFixed(2)} s y el máximo es ${MAX_DURACION_S} s`);
  // Duración total = fin de escenas + final (cierre animado + final estático).
  const extra = duracionExtraFinalS(spec.final);
  if (d.finS + extra > MAX_DURACION_S + EPS) add(["final"], `escenas (${d.finS.toFixed(2)} s) + final (${extra.toFixed(2)} s) = ${(d.finS + extra).toFixed(2)} s y el máximo es ${MAX_DURACION_S} s`);
  const bucle = spec.bucle;
  if (bucle) {
    if (extra > 0) add(["final"], "un bucle no admite final");
    if (Math.abs(d.finS - bucle.periodoS) > 0.05) add(["bucle", "periodoS"], `las escenas (${d.finS.toFixed(2)} s) deben ocupar justo un periodo`);
    if (bucle.periodoS * bucle.repeticiones > MAX_DURACION_S + EPS) add(["bucle"], `el bucle supera ${MAX_DURACION_S} s`);
  }
  const esperado = Math.round((bucle ? bucle.periodoS * bucle.repeticiones : d.finS + extra) * fps);
  if (Math.abs(duracionFrames - esperado) > 1)
    add(["formato", "duracionFrames"], `duracionFrames (${duracionFrames}) no coincide con el fin de la última escena${extra > 0 ? " + final" : ""} (${esperado} frames a ${fps} fps)`);
  if (spec.inicio.tipo !== "ninguno" && spec.inicio.duracionS > d.finS + EPS) add(["inicio", "duracionS"], `el inicio (${spec.inicio.duracionS} s) dura más que las escenas (${d.finS.toFixed(2)} s)`);

  // Solapes: solo con transición efectiva (global o de la escena que entra) y no más largos que su duración.
  const ord = [...spec.escenas].sort((a, b) => a.desdeS - b.desdeS);
  ord.forEach((e, i) => {
    if (i === 0) return;
    const ov = ord[i - 1].hastaS - e.desdeS;
    if (ov > EPS) {
      const tr = resolverTransicion(spec.transicion, e.transicion);
      const max = tr.activa ? tr.duracionS : 0;
      if (ov > max + EPS) add(["escenas", spec.escenas.indexOf(e), "desdeS"], `solape de ${ov.toFixed(2)} s con la escena anterior; solo se admite hasta la duración de la transición activa (${max} s)`);
    }
  });

  if (spec.transparente) {
    const op = spec.escenas.findIndex((e) => e.fondo !== "transparente" && e.fondo !== "fondo");
    if (op >= 0) add(["escenas", op, "fondo"], "con `transparente: true` el fondo de escena debe ser «transparente» (o «fondo», que se fuerza a transparente)");
  }
});

export type VideoSpec = z.infer<typeof VideoSpecSchema>;
export type VideoSpecInput = z.input<typeof VideoSpecSchema>;
export type Tema = z.infer<typeof TemaSchema>;
export type Escena = z.infer<typeof EscenaSchema>;
export type Medio = z.infer<typeof MedioSchema>;
export type ZonasSeguras = z.infer<typeof ZonasSegurasSchema>;
export type Fuente = z.infer<typeof FuenteSchema>;
