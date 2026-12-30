// Carga y validación de un diseño (formato tixora-diseno/1). La carpeta son datos: nada se importa ni se ejecuta.
import {
  AudioSchema,
  EstiloPropioSchema,
  FormatoSchema,
  LogoSchema,
  SubtitulosSchema,
  TemaSchema,
  TransicionSchema,
  ZonasSegurasSchema,
} from '@studio-local/engine/spec';
import { readdir, realpath } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { DesignFileError, type FileKind, readDesignFile, resolveDesignFile } from './design-files.js';
import { isInside } from './paths.js';
import { ProductSchema } from './product-schema.js';
import { sanitizeSvg, SvgError } from './svg.js';

export const DESIGN_FILE = 'diseno.json';
export const DESIGN_FORMAT = 'tixora-diseno/1';
const MAX_ERRORS = 8;
const MAX_SAMPLES = 24;
/** Un diseño real no pasa de unos pocos niveles; recorrerlo es recursivo. */
const MAX_DEPTH = 32;

export const DesignSchema = z.object({
  esquema: z.literal(DESIGN_FORMAT),
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/, 'solo minúsculas, números y guiones'),
  nombre: z.string().trim().min(1).max(100),
  descripcion: z.string().max(2000).default(''),
  formato: FormatoSchema,
  producto: ProductSchema,
  zonasSeguras: ZonasSegurasSchema.prefault({}),
  tema: TemaSchema,
  logo: LogoSchema.prefault({}),
  transicion: TransicionSchema.prefault({}),
  estructura: z.record(z.string(), z.unknown()).default({}),
  subtitulos: SubtitulosSchema.prefault({}),
  // `recursosExtra`: sonidos disponibles sin momento fijo (p. ej. ding o error); sus rutas se comprueban aparte.
  audio: AudioSchema.extend({
    recursosExtra: z.array(z.object({ src: z.string(), uso: z.string().optional() })).max(32).default([]),
  }).prefault({}),
  recursos: z.record(z.string(), z.unknown()).default({}),
  /** El diseño pinta gráficos sobre un vídeo del usuario hablando a cámara. */
  videoPropio: EstiloPropioSchema.optional(),
});
export type Design = z.infer<typeof DesignSchema>;

export interface LoadedDesign {
  /** Nombre de la carpeta. */
  folder: string;
  /** Ruta real; null si la carpeta no se puede usar. */
  dir: string | null;
  /** null si el diseño no es válido. Sus rutas siguen siendo relativas: leer solo con `resolveDesignFile`. */
  design: Design | null;
  errors: string[];
  samples: string[];
}

export type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);

interface FileRef {
  where: string;
  relative: string;
  kind: FileKind;
  optional?: boolean;
}

/**
 * Localiza las rutas de ficheros y las sustituye por una URL de relleno: el esquema del motor exige URLs locales
 * (las que usará el render) y diseno.json solo puede traer rutas relativas.
 */
function extractFiles(raw: Json): { data: Json; refs: FileRef[]; restore: (design: Design) => void } {
  const data = structuredClone(raw);
  const refs: FileRef[] = [];
  const originals = new Map<string, string>();
  const take = (holder: unknown, key: string, where: string, kind: FileKind) => {
    if (!isObject(holder) || typeof holder[key] !== 'string') return;
    const url = `http://127.0.0.1:1/f${originals.size}`;
    originals.set(url, holder[key]);
    refs.push({ where: `${where}.${key}`, relative: holder[key], kind });
    holder[key] = url;
  };
  const list = (value: unknown): unknown[] => (Array.isArray(value) ? value.slice(0, 200) : []);

  const { tema, logo, audio, recursos } = data;
  if (isObject(tema)) list(tema.fuentes).forEach((f, i) => take(f, 'src', `tema.fuentes.${i}`, 'fuente'));
  for (const key of ['srcClaro', 'srcOscuro', 'iconoClaro', 'iconoOscuro']) take(logo, key, 'logo', 'imagen');
  if (isObject(audio)) {
    take(audio.voz, 'src', 'audio.voz', 'audio');
    take(audio.musica, 'src', 'audio.musica', 'audio');
    list(audio.efectos).forEach((e, i) => take(e, 'src', `audio.efectos.${i}`, 'audio'));
    // Solo se comprueban las rutas: se usan por nombre de fichero (ding, error…).
    list(audio.recursosExtra).forEach((e, i) => {
      if (isObject(e) && typeof e.src === 'string') {
        refs.push({ where: `audio.recursosExtra.${i}.src`, relative: e.src, kind: 'audio' });
      }
    });
  }
  const clip = isObject(recursos) ? recursos.clipFondo : undefined;
  if (isObject(clip)) {
    for (const key of ['src', 'srcOpcional']) {
      const relative = clip[key];
      if (typeof relative === 'string') {
        refs.push({ where: `recursos.clipFondo.${key}`, relative, kind: 'video', optional: key === 'srcOpcional' });
      }
    }
  }

  // Deshace el relleno en el resultado ya validado.
  const restore = (value: unknown): void => {
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      const original = typeof child === 'string' ? originals.get(child) : undefined;
      if (original === undefined) restore(child);
      else (value as Json)[key] = original;
    }
  };
  return { data, refs, restore };
}

z.config(z.locales.es());

function describe(error: z.ZodError): string[] {
  return error.issues.map((issue) => `${issue.path.join('.') || DESIGN_FILE}: ${issue.message}`);
}

function limit(errors: string[]): string[] {
  if (errors.length <= MAX_ERRORS) return errors;
  return [...errors.slice(0, MAX_ERRORS), `… y ${errors.length - MAX_ERRORS} errores más.`];
}

const reason = (error: unknown) =>
  error instanceof DesignFileError || error instanceof SvgError ? error.message : 'no se puede leer';

/** Iterativo: la propia comprobación no puede desbordar la pila. */
function tooDeep(root: unknown): boolean {
  const pending: [unknown, number][] = [[root, 1]];
  while (pending.length) {
    const [value, depth] = pending.pop()!;
    if (!value || typeof value !== 'object') continue;
    if (depth > MAX_DEPTH) return true;
    for (const child of Object.values(value)) pending.push([child, depth + 1]);
  }
  return false;
}

export async function parseDesignJson(dir: string): Promise<Json> {
  // diseno.json pasa por el mismo confinamiento que el resto (podría ser un enlace).
  const text = (await readDesignFile(dir, DESIGN_FILE, 'datos')).toString('utf8').replace(/^\uFEFF/, '');
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new DesignFileError('no es un JSON válido');
  }
  if (!isObject(value)) throw new DesignFileError('debe ser un objeto JSON');
  if (tooDeep(value)) throw new DesignFileError(`tiene más de ${MAX_DEPTH} niveles anidados`);
  return value;
}

async function listSamples(dir: string): Promise<string[]> {
  const real = await realpath(path.join(dir, 'muestras')).catch(() => null);
  if (!real) return [];
  const names = await readdir(real).catch(() => [] as string[]);
  const samples: string[] = [];
  for (const name of names.sort()) {
    if (name.startsWith('.') || samples.length >= MAX_SAMPLES) continue;
    const relative = `muestras/${name}`;
    // Una muestra no admisible simplemente no se enseña.
    if (await resolveDesignFile(dir, relative, 'imagen').then(() => true, () => false)) samples.push(relative);
  }
  return samples;
}

/** Valida solo la forma (sin mirar ficheros): para conocer qué admite un diseño aún por crear. */
export function parseLoose(raw: Json): Design {
  const { data, restore } = extractFiles(raw);
  const parsed = DesignSchema.parse(data);
  restore(parsed);
  return parsed;
}

/** `root`: carpeta de diseños (ruta real). Nunca lanza: un diseño no puede tumbar la biblioteca. */
export async function loadDesign(root: string, folder: string): Promise<LoadedDesign> {
  try {
    return await load(root, folder);
  } catch {
    return { folder, dir: null, design: null, errors: ['No se ha podido leer este diseño.'], samples: [] };
  }
}

async function load(root: string, folder: string): Promise<LoadedDesign> {
  const result: LoadedDesign = { folder, dir: null, design: null, errors: [], samples: [] };
  const fail = (...errors: string[]) => ({ ...result, errors: limit(errors) });

  // La raíz se canoniza igual que la carpeta: no se fía de que quien llama ya lo haya hecho.
  const realRoot = await realpath(root).catch(() => null);
  const dir = await realpath(path.join(root, folder)).catch(() => null);
  if (!realRoot || !dir || !isInside(realRoot, dir)) return fail('La carpeta es un enlace que sale de la carpeta de diseños.');
  result.dir = dir;

  let raw: Json;
  try {
    raw = await parseDesignJson(dir);
  } catch (error) {
    return fail(`${DESIGN_FILE}: ${reason(error)}.`);
  }
  return checkRaw(dir, folder, raw, result);
}

/**
 * Valida el contenido de un diseno.json contra el esquema del motor y comprueba sus ficheros en `dir` (ruta real).
 * Lo usan la carga de la biblioteca y el editor antes de escribir nada.
 */
export async function checkRaw(
  dir: string,
  folder: string,
  raw: Json,
  base: LoadedDesign = { folder, dir, design: null, errors: [], samples: [] },
): Promise<LoadedDesign> {
  const result: LoadedDesign = { ...base, folder, dir };
  const fail = (...errors: string[]) => ({ ...result, errors: limit(errors) });
  if (tooDeep(raw)) return fail(`${DESIGN_FILE}: tiene más de ${MAX_DEPTH} niveles anidados.`);
  if (raw.esquema !== DESIGN_FORMAT) return fail(`esquema: se esperaba "${DESIGN_FORMAT}".`);

  const { data, refs, restore } = extractFiles(raw);
  const parsed = DesignSchema.safeParse(data);
  const errors = parsed.success ? [] : describe(parsed.error);
  if (parsed.success) {
    restore(parsed.data);
    const { id, producto } = parsed.data;
    if (id !== folder) errors.push(`id: "${id}" no coincide con el nombre de la carpeta "${folder}".`);
    for (const type of producto.tiposAdmitidos) {
      if (!producto.porTipo[type]) errors.push(`producto.porTipo.${type}: falta (está en tiposAdmitidos).`);
    }
  }
  for (const ref of refs) {
    try {
      if (ref.relative.toLowerCase().endsWith('.svg') && ref.kind === 'imagen') {
        sanitizeSvg(await readDesignFile(dir, ref.relative, ref.kind));
      } else {
        await resolveDesignFile(dir, ref.relative, ref.kind);
      }
    } catch (error) {
      if (ref.optional && error instanceof DesignFileError && error.missing) continue;
      errors.push(`${ref.where} (${ref.relative.slice(0, 100)}): ${reason(error)}.`);
    }
  }

  result.samples = await listSamples(dir);
  if (!parsed.success || errors.length) return fail(...errors);
  return { ...result, design: parsed.data };
}
