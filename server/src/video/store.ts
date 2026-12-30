// Proyectos en `<carpeta>/_proyectos/<id>/`. La carpeta elegida es la base de datos: escritura atómica, sin índice.
import { randomBytes } from 'node:crypto';
import { lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { HttpError } from '../http-error.js';
import { isInside, realPathSync } from '../paths.js';

export const PROJECTS_DIR = '_proyectos';
export const PROJECT_ID = /^\d{8}-\d{6}-[0-9a-f]{6}$/;
const PROJECT_FILE = 'proyecto.json';

export const RUNNING = ['transcribiendo', 'planificando', 'voz', 'renderizando'] as const;
export const STATES = ['borrador', 'en_cola', ...RUNNING, 'revision', 'completado', 'error', 'cancelado'] as const;
export type ProjectState = (typeof STATES)[number];

const Attachment = z.object({
  file: z.string().regex(/^\d{1,2}\.(png|jpg|webp|mp4|webm|txt|md|csv)$/),
  name: z.string().max(120),
  type: z.enum(['imagen', 'video', 'texto']),
  size: z.number(),
});
export type Attachment = z.infer<typeof Attachment>;

const PIECE_FILE = /^pieza-\d{2}-v\d{1,4}\.(png|mp4)$/;
const Piece = z.object({
  n: z.number().int().min(1).max(10),
  tipo: z.enum(['imagen', 'animacion']),
  rol: z.enum(['portada', 'intermedia', 'cierre']).nullable(),
  /** null hasta que se renderiza. Al rehacer se conserva la anterior hasta tener la nueva. */
  salida: z.string().regex(PIECE_FILE).nullable().default(null),
});
export type ProjectPiece = z.infer<typeof Piece>;

export const ProjectSchema = z.object({
  esquema: z.literal('tixora-proyecto/1'),
  id: z.string().regex(PROJECT_ID),
  creado: z.string(),
  actualizado: z.string(),
  titulo: z.string().max(100).nullable().default(null),
  encargo: z.string().max(4000),
  diseno: z.string().max(64),
  producto: z.enum(['video', 'historia', 'carrusel']).default('video'),
  /** Vídeo: duración total. Series: duración de cada clip. */
  duracionS: z.number().min(3).max(90),
  /** Solo series. */
  serie: z
    .object({ total: z.number().int().min(1).max(10), formato: z.enum(['imagen', 'animacion', 'mixto']), numeracion: z.boolean() })
    .nullable()
    .default(null),
  piezas: z.array(Piece).max(10).default([]),
  /** Pieza que se está rehaciendo; `planificado`: su guion nuevo ya está guardado (no se vuelve a pagar). */
  rehacer: z.object({ n: z.number().int().min(1).max(10), instrucciones: z.string().max(600), planificado: z.boolean() }).nullable().default(null),
  voz: z.object({ id: z.string().max(60) }).nullable(),
  musica: z.boolean(),
  subtitulos: z.boolean(),
  adjuntos: z.array(Attachment).max(8).default([]),
  /** Voxel: un fotograma por escena para revisar antes del render. */
  vista: z.array(z.object({ n: z.number().int().min(1).max(12), file: z.string().regex(/^escena-\d{2}-v\d{1,4}\.png$/) })).max(12).default([]),
  aprobado: z.boolean().default(false),
  rehacerEscena: z.object({ n: z.number().int().min(1).max(12), instrucciones: z.string().max(600), planificado: z.boolean() }).nullable().default(null),
  /** Tope de narración tras una locución que no cupo en 60 s. */
  maxPalabras: z.number().int().min(1).optional(),
  estado: z.enum(STATES),
  progreso: z.number().min(0).max(1).default(0),
  error: z.string().nullable().default(null),
  /** Cola: equipo que lo generará, orden y veces que se ha interrumpido. */
  cola: z.object({ equipo: z.string(), desde: z.string(), interrupciones: z.number().int().default(0) }).nullable().default(null),
  salidas: z.array(z.string().regex(/^video-v\d{1,4}\.(mp4|mov|webm)$/)).default([]),
  /** Vídeo con canal alfa. */
  transparente: z.boolean().default(false),
  /** Vídeo propio: el fichero subido, dónde está la cara y si se revisa la transcripción antes de montar. */
  avisos: z.array(z.string().max(300)).max(6).default([]),
  original: z
    .object({ file: z.string().regex(/^original\.(mp4|mov|m4v|webm)$/), name: z.string().max(120), size: z.number(), duracionS: z.number(), ancho: z.number(), alto: z.number() })
    .nullable()
    .default(null),
  cara: z.enum(['auto', 'arriba', 'centro']).default('auto'),
  revisarTexto: z.boolean().default(false),
  /** «Diseño libre»: el estilo propuesto por la IA para este proyecto. */
  libre: z.object({ nombre: z.string().max(100), colores: z.array(z.string().max(9)).max(5), guardado: z.string().max(64).nullable().default(null) }).nullable().default(null),
});
export type Project = z.infer<typeof ProjectSchema>;

/** Escritura atómica; reintenta porque en Windows un sincronizador puede tener el destino abierto. */
export function writeAtomic(file: string, data: string | Buffer): void {
  const tmp = `${file}.${randomBytes(6).toString('hex')}.tmp`;
  try {
    writeFileSync(tmp, data, { flag: 'wx' });
    for (let attempt = 0; ; attempt++) {
      try {
        renameSync(tmp, file);
        return;
      } catch (error) {
        if (attempt >= 10) throw error;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
      }
    }
  } finally {
    rmSync(tmp, { force: true });
  }
}

/** Carpeta real (no un enlace) y dentro de `parent`. */
export function safeDir(parent: string, name: string, create = false): string | null {
  const dir = path.join(parent, name);
  if (create) mkdirSync(dir, { recursive: true });
  try {
    if (!lstatSync(dir).isDirectory()) return null;
    const real = realPathSync(dir);
    return isInside(realPathSync(parent), real) ? real : null;
  } catch {
    return null;
  }
}

/** Fichero regular (no un enlace) dentro de la carpeta del proyecto. */
export function safeFile(dir: string, ...parts: string[]): string | null {
  const file = path.join(dir, ...parts);
  try {
    return lstatSync(file).isFile() && isInside(dir, realPathSync(file)) ? file : null;
  } catch {
    return null;
  }
}

export class ProjectStore {
  /** `root`: carpeta de diseños elegida (ruta real). */
  constructor(readonly root: string) {}

  private base(create = false): string | null {
    const dir = safeDir(this.root, PROJECTS_DIR, create);
    if (!dir && create) throw new HttpError(400, 'FORBIDDEN_FOLDER', `"${PROJECTS_DIR}" no puede ser un enlace.`);
    return dir;
  }

  dir(id: string): string {
    const base = PROJECT_ID.test(id) ? this.base() : null;
    const dir = base && safeDir(base, id);
    if (!dir) throw new HttpError(404, 'NOT_FOUND', 'Proyecto no encontrado.');
    return dir;
  }

  create(data: Omit<Project, 'id' | 'creado' | 'actualizado' | 'esquema'>): Project {
    const now = new Date().toISOString();
    const id = `${now.slice(0, 19).replace(/[-:]/g, '').replace('T', '-')}-${randomBytes(3).toString('hex')}`;
    safeDir(this.base(true)!, id, true);
    return this.save({ ...data, esquema: 'tixora-proyecto/1', id, creado: now, actualizado: now });
  }

  read(id: string): Project {
    const file = safeFile(this.dir(id), PROJECT_FILE);
    try {
      const project = ProjectSchema.parse(JSON.parse(readFileSync(file!, 'utf8')));
      if (project.id === id) return project;
    } catch {
      // se trata abajo
    }
    throw new HttpError(404, 'NOT_FOUND', 'El proyecto no se puede leer.');
  }

  save(project: Project): Project {
    const next = { ...project, actualizado: new Date().toISOString() };
    writeAtomic(path.join(this.dir(project.id), PROJECT_FILE), `${JSON.stringify(next, null, 2)}\n`);
    return next;
  }

  update(id: string, patch: Partial<Project>): Project {
    return this.save({ ...this.read(id), ...patch });
  }

  remove(id: string): void {
    rmSync(this.dir(id), { recursive: true, force: true });
  }

  /** Los más recientes primero; los ilegibles se omiten (no se tocan). */
  list(): Project[] {
    const base = this.base();
    if (!base) return [];
    return readdirSync(base)
      .filter((name) => PROJECT_ID.test(name))
      .sort()
      .reverse()
      .flatMap((id) => {
        try {
          return [this.read(id)];
        } catch {
          return [];
        }
      });
  }
}
