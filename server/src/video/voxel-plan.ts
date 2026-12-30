// Guion de las escenas voxel: lo que se le pide a la IA y cómo se convierte en escenas del vídeo. Solo datos.
import {
  COLORES_VOXEL,
  ESTILOS_VOXEL,
  EscenaVoxelSchema,
  LIBRERIA,
  LIMITES,
  POSES,
  validarEscena,
  type EstiloVoxel,
} from '@studio-local/engine/spec';
import { z } from 'zod';
import type { Design } from '../design.js';

export interface VoxelContext {
  estilo: EstiloVoxel;
  ancho: number;
  alto: number;
}

export const MAX_VOXEL_SCENES = 6;
export const VOXEL_MAX_TOKENS = 30_000;

/**
 * Familia voxel de un diseño: `estructura.voxel.estilo` o, si no, un diseño cuyo id o nombre diga «voxel»
 * (se deduce el ambiente de las palabras portada, oscuro, maqueta, presentador o móvil).
 */
export function voxelStyleOf(design: Design): EstiloVoxel | null {
  const declared = (design.estructura.voxel as { estilo?: unknown } | undefined)?.estilo;
  const known = ESTILOS_VOXEL.find((e) => e === declared);
  if (known) return known;
  const name = `${design.id} ${design.nombre}`.toLowerCase();
  if (!name.includes('voxel')) return null;
  if (name.includes('portada')) return 'portada';
  if (name.includes('oscuro')) return 'estudio_oscuro';
  if (name.includes('maqueta')) return 'maqueta';
  if (/presentador|m[oó]vil/.test(name)) return 'presentador_movil';
  return 'estudio_claro';
}

const AMBIENCE: Record<EstiloVoxel, string> = {
  estudio_claro: 'estudio blanco y azul muy claro: un presentador que señala pantallas y paneles flotantes con interfaz, con etiquetas.',
  estudio_oscuro: 'sala oscura con luz de neón: un robot o una pantalla central, pasos numerados, luces de acento y haces que unen elementos.',
  maqueta: 'maqueta cálida sobre una peana: edificios, casas, documentos, lupa, monedas y personajes; la cámara pasa de un objeto a otro.',
  presentador_movil: 'fondo en degradado suave: un presentador de pie a la izquierda señalando un móvil grande a la derecha con la interfaz.',
  portada: 'portada de imagen fija: una composición pequeña y compacta (un personaje y uno o dos objetos), con titular y tarjeta-dato.',
};

/** Campos de una escena tal y como los devuelve la IA. */
export const VoxelSceneItem = z.object({
  narracion: z.string().max(600).default(''),
  duracionS: z.number().min(1).max(15),
  etiqueta: z.string().max(40).optional().describe('Rótulo pequeño sobre el titular'),
  titular: z.string().max(80).optional().describe('Titular en pantalla (se oculta si hay subtítulos)'),
  destacadas: z.array(z.string().max(40)).max(4).default([]),
  tarjeta: z.object({ titulo: z.string().max(28), cifra: z.string().max(10).optional(), texto: z.string().max(48).optional() }).optional(),
  escena: EscenaVoxelSchema,
});

export const voxelItemJsonSchema = () => z.toJSONSchema(VoxelSceneItem, { io: 'input' }) as Record<string, unknown>;

const CON_TEXTO = new Set(['pantalla', 'movil', 'panel', 'documento']);

/** Recorta por palabras; una palabra más larga que el hueco se corta. */
function acortar(texto: string, max: number): string {
  const limpio = texto.trim();
  if (limpio.length <= max) return limpio;
  const corte = limpio.slice(0, max + 1);
  const espacio = corte.lastIndexOf(' ');
  return (espacio > 0 ? corte.slice(0, espacio) : limpio.slice(0, max)).trim();
}

/** Los ids solo admiten minúsculas, números y _; la IA escribe «Pan-Masa» o «báscula». */
const idSeguro = (id: unknown) =>
  typeof id === 'string'
    ? id.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9_]+/g, '_').slice(0, 24)
    : id;

const CAMPOS_ID = new Set(['id', 'modelo', 'sobre', 'objeto', 'de', 'a', 'desdeObjeto', 'hasta']);

/** Aplica `idSeguro` a definiciones y referencias por igual, para que sigan coincidiendo. */
export function ajustarIds(value: unknown, campo = ''): unknown {
  if (Array.isArray(value)) return value.map((v) => ajustarIds(v, campo === 'mirar' || campo === 'conexiones' ? campo : ''));
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, ajustarIds(v, k)]));
  // `desde` es una fracción numérica: idSeguro solo toca cadenas.
  return CAMPOS_ID.has(campo) || campo === 'mirar' || campo === 'conexiones' ? idSeguro(value) : value;
}

/**
 * La salida estructurada no transmite los largos máximos y la IA los incumple: los textos que sobran se
 * recortan o se quitan aquí en vez de tirar el guion entero.
 */
export function ajustarTextos(escena: unknown): unknown {
  if (!escena || typeof escena !== 'object') return escena;
  const { objetos, etiquetas } = escena as { objetos?: unknown; etiquetas?: unknown };
  const out: Record<string, unknown> = { ...escena };
  if (Array.isArray(objetos))
    out.objetos = objetos.map((o: unknown) => {
      if (!o || typeof o !== 'object' || !('lineas' in o)) return o;
      const { lineas, ...resto } = o as Record<string, unknown>;
      if (!CON_TEXTO.has(String(resto.modelo)) || !Array.isArray(lineas)) return resto;
      const cortas = lineas.map((l) => acortar(String(l), LIMITES.textoLinea)).filter(Boolean).slice(0, LIMITES.lineas);
      return cortas.length ? { ...resto, lineas: cortas } : resto;
    });
  if (Array.isArray(etiquetas))
    out.etiquetas = etiquetas.slice(0, LIMITES.etiquetas).map((e: unknown) => {
      const texto = (e as { texto?: unknown } | null)?.texto;
      return typeof texto === 'string' ? { ...(e as object), texto: acortar(texto, LIMITES.textoEtiqueta) } : e;
    });
  return out;
}

/**
 * Arregla lo que no merece tirar el guion: números fuera de rango, listas largas y objetos de un modelo que no
 * existe (con todo lo que los nombraba).
 */
export function repararEscena(escena: unknown): unknown {
  if (!escena || typeof escena !== 'object') return escena;
  const out = structuredClone(escena) as Record<string, any>;
  if (Array.isArray(out.objetos)) {
    const propios = new Set((Array.isArray(out.modelos) ? out.modelos : []).map((m: any) => m?.id));
    const existe = (o: any) => Object.hasOwn(LIBRERIA, String(o?.modelo)) || propios.has(o?.modelo);
    const fuera = new Set(out.objetos.filter((o: any) => !existe(o)).map((o: any) => o?.id));
    if (fuera.size && out.objetos.length - fuera.size >= LIMITES.objetos[0]) {
      const vive = (id: unknown) => !fuera.has(id);
      out.objetos = out.objetos.filter((o: any) => vive(o?.id)).map((o: any) => (o?.sobre && !vive(o.sobre) ? { ...o, sobre: undefined } : o));
      if (Array.isArray(out.camara)) out.camara = out.camara.map((p: any) => (Array.isArray(p?.mirar) ? { ...p, mirar: p.mirar.filter(vive) } : p));
      if (Array.isArray(out.etiquetas)) out.etiquetas = out.etiquetas.filter((e: any) => vive(e?.objeto));
      if (Array.isArray(out.conexiones)) out.conexiones = out.conexiones.filter((c: any) => vive(c?.de) && vive(c?.a));
      if (Array.isArray(out.luces?.acentos)) out.luces.acentos = out.luces.acentos.filter((a: any) => vive(a?.objeto));
    } else if (fuera.size) {
      // Con tan pocos objetos no se puede quitar ninguno: se sustituye por un mueble neutro de la biblioteca.
      out.objetos = out.objetos.map((o: any) => (fuera.has(o?.id) ? { ...o, modelo: 'mostrador' } : o));
    }
  }
  // Cámara, etiquetas, haces y luces que nombran un objeto que no está: se quitan esas referencias.
  if (Array.isArray(out.objetos)) {
    const ids = new Set(out.objetos.map((o: any) => o?.id));
    const vive = (id: unknown) => ids.has(id);
    if (Array.isArray(out.camara)) out.camara = out.camara.map((p: any) => (Array.isArray(p?.mirar) ? { ...p, mirar: p.mirar.filter(vive) } : p));
    if (Array.isArray(out.etiquetas)) out.etiquetas = out.etiquetas.filter((e: any) => vive(e?.objeto));
    if (Array.isArray(out.conexiones)) out.conexiones = out.conexiones.filter((c: any) => vive(c?.de) && vive(c?.a));
    if (Array.isArray(out.luces?.acentos)) out.luces.acentos = out.luces.acentos.filter((l: any) => vive(l?.objeto));
  }
  const check = EscenaVoxelSchema.safeParse(out);
  if (check.success) return out;
  for (const issue of check.error.issues as any[]) {
    if (issue.code !== 'too_big' && issue.code !== 'too_small') continue;
    const last = issue.path.at(-1);
    const parent = issue.path.slice(0, -1).reduce((node: any, key: any) => node?.[key], out);
    if (last === undefined || !parent) continue;
    const value = parent[last];
    if (typeof value === 'number') parent[last] = issue.code === 'too_big' ? issue.maximum : issue.minimum;
    else if (Array.isArray(value) && issue.code === 'too_big') parent[last] = value.slice(0, Number(issue.maximum));
  }
  return out;
}

/** Convierte una escena de la IA en una escena del guion; lo que ya viene convertido (plan guardado) pasa igual. */
export function fromVoxelScene(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || 'componente' in raw || !('escena' in raw)) return raw;
  const { narracion, duracionS, escena, etiqueta, titular, destacadas, tarjeta } = raw as Record<string, unknown>;
  const props = Object.fromEntries(Object.entries({ escena: repararEscena(ajustarTextos(ajustarIds(escena))), etiqueta, titular, destacadas, tarjeta }).filter(([, v]) => v !== undefined));
  const segundos = typeof duracionS === 'number' ? Math.min(15, Math.max(1, duracionS)) : duracionS;
  return { componente: 'escena_voxel', props, narracion, duracionS: segundos, fondo: 'fondo', medios: [] };
}

/**
 * Defectos de aspecto (roces, textos algo tapados, objetos en el aire). Se le devuelven a la IA para que los corrija,
 * pero si no lo consigue no se tira el guion: cada escena se revisa a la vista y se puede rehacer.
 */
const SOLO_ASPECTO = /se solapan|solapados|oclusión|tapa el|texto tapado|texto ilegible|fuera del plano|en el aire|flotan|no puede flotar|«flota» y «sobre»|tapado|no se ve|punto más bajo|sin unirse/;

export function voxelSceneErrors(escena: unknown, ctx: VoxelContext, tolerante = false): string[] {
  const errors = validarEscena(escena, ctx);
  return tolerante ? errors.filter((e) => !SOLO_ASPECTO.test(e)) : errors;
}

/** Instrucciones de la parte voxel: comunes a vídeos y series. */
export function voxelRules(ctx: VoxelContext): string[] {
  const [min, max] = LIMITES.objetos;
  return [
    'Cada escena es una maqueta 3D de bloques (voxel) que TÚ inventas para este encargo, descrita como datos. No escribes código.',
    `Ambiente del estilo: ${AMBIENCE[ctx.estilo]}`,
    `Fotograma: ${ctx.ancho}×${ctx.alto}.`,
    '',
    'ESPACIO. Unidad = 1 bloque. x hacia la derecha, y hacia arriba (suelo en 0), z hacia la cámara. Una persona mide unos 16 bloques.',
    'Mantén la composición compacta (x entre -24 y 24, z entre -16 y 12): el formato suele ser vertical, así que reparte en profundidad y altura, no solo en fila.',
    '',
    'BIBLIOTECA (campo `modelo` de un objeto):',
    ...Object.entries(LIBRERIA).map(([id, m]) => `- ${id}: ${m.descripcion}${m.flota ? ' [puede flotar]' : ''}`),
    `Poses de persona: ${POSES.join(', ')}.`,
    'Tamaños aproximados (ancho x alto): silla 6x11, mesa 12x6, escritorio 18x7, sofa 22x9, mostrador 22x8, estanteria 14x18, pantalla 16x14, movil 12x22, panel 18x11, documento 12x15, casa 16x16, edificio 16x(5·plantas+2), tienda 20x14, coche 17x8, furgoneta 20x11.',
    '',
    'MODELOS NUEVOS (`modelos`). Inventa en cada vídeo los objetos propios del sector (herramientas, productos, máquinas) combinando partes:',
    '- caja {pos: esquina mínima, tam, color} · cilindro {pos: centro de la base, radio, alto, color} · esfera {pos: centro, radio, color} · tejado {pos, tam, color}.',
    '- grupo {pos, partes} para reutilizar un conjunto; `repetir` {veces, paso} lo copia; `espejo` "x" o "z" lo duplica reflejado en el plano 0.',
    '- Centra cada modelo en x=0 y z=0, apoyado en y=0, y que todas sus piezas se toquen. Máximo 48 bloques por lado.',
    'La biblioteca se combina con tus modelos: no te limites a ella. Al menos un modelo nuevo por vídeo, reconocible por su silueta y sus colores.',
    `Colores (solo estos): ${COLORES_VOXEL.join(', ')}.`,
    '',
    'OBJETOS. `sobre` = id del objeto en el que apoya (la altura se calcula sola; su x,z deben caer dentro de él). `flota` + `y` para elementos en el aire.',
    '`giro` en grados (0 = de frente a la cámara). Los objetos no pueden solaparse. `lineas` = texto muy corto, SOLO en los modelos pantalla, movil, panel o documento (nunca en un modelo tuyo).',
    `TEXTOS: como mucho ${LIMITES.lineas} líneas de ${LIMITES.textoLinea} caracteres cada una; etiquetas de ${LIMITES.textoEtiqueta} caracteres.`,
    'Animaciones: aparecer, flotar, girar, saltar, latir, mover (con `hacia`). `desde` es la fracción (0-1) de la escena.',
    '',
    'CÁMARA. Planos con `desde` (el primero en 0), `mirar` (ids; vacío = todo), `giro` (-55..55), `altura` (grados) y `zoom`. La distancia se calcula sola.',
    'Ningún objeto puede quedar tapado por otro: en algún plano debe verse más de la mitad de cada uno (lo alto detrás, lo bajo delante).',
    'Cada objeto debe verse entero en algún plano y cada texto de pantalla leerse (dale un plano propio si es pequeño).',
    'ETIQUETAS: hasta 4, texto corto, ancladas a un objeto que se vea en ese momento. `conexiones`: haces entre dos objetos. `luces.acentos`: luz de color junto a un objeto.',
    '',
    `LÍMITES: de ${min} a ${max} objetos, ${LIMITES.modelos} modelos nuevos y ${LIMITES.bloques} bloques visibles por escena.`,
    'Entre escenas puedes mantener personajes y decorado (repite sus datos) para dar continuidad.',
  ];
}
