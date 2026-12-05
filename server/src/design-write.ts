// Escritura de diseños: todo se prepara en una carpeta temporal junto al destino, se valida con el motor y solo
// entonces se renombra (o se sustituye diseno.json de forma atómica). Nunca queda un diseño a medias.
import { randomBytes } from 'node:crypto';
import { createWriteStream, renameSync, rmSync, writeFileSync } from 'node:fs';
import { copyFile, lstat, mkdir, mkdtemp, open, readdir, readFile, realpath, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { DESIGN_FILE, checkRaw, parseDesignJson, type Design, type Json } from './design.js';
import { KINDS, type FileKind } from './design-files.js';
import { draftToRaw, includedFiles, RESERVED, type Draft } from './design-draft.js';
import { FONT_ASSETS } from './fonts-catalog.js';
import { HttpError } from './http-error.js';
import { sanitizeSvg, MAX_SVG_INPUT, SvgError } from './svg.js';
import { safeDir, writeAtomic } from './video/store.js';

const MAX_FILES = 500;
const MAX_TOTAL = 400 * 1024 * 1024;
const MAX_COPY_DEPTH = 4;
const COPY_EXT = new Set<string>([...Object.values(KINDS).flatMap((k) => k.ext), '.txt', '.md']);

const exists = (file: string) => lstat(file).then(() => true, () => false);
const json = (raw: Json) => `${JSON.stringify(raw, null, 2)}\n`;

export function explain(errors: string[]): string {
  return `El diseño no es válido: ${errors.slice(0, 4).join(' · ')}`;
}

/** Copia solo ficheros regulares de tipos conocidos: los enlaces y lo demás se ignoran. */
export async function copyTree(source: string, target: string): Promise<void> {
  let files = 0;
  let bytes = 0;
  const walk = async (from: string, to: string, depth: number) => {
    await mkdir(to, { recursive: true });
    for (const entry of await readdir(from, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || (depth === 0 && entry.name === DESIGN_FILE)) continue;
      const a = path.join(from, entry.name);
      const b = path.join(to, entry.name);
      if (entry.isDirectory()) {
        if (depth < MAX_COPY_DEPTH) await walk(a, b, depth + 1);
      } else if (entry.isFile() && COPY_EXT.has(path.extname(entry.name).toLowerCase())) {
        const { size } = await stat(a);
        bytes += size;
        if (++files > MAX_FILES || bytes > MAX_TOTAL) throw new HttpError(413, 'TOO_LARGE', 'El diseño tiene demasiados ficheros o pesa demasiado para copiarlo.');
        await copyFile(a, b);
      }
    }
  };
  await walk(source, target, 0);
}

/** Tipografías del catálogo (y su licencia) dentro de `fuentes/`. Devuelve las que ha creado. */
export async function placeIncluded(draft: Draft, dir: string): Promise<string[]> {
  const created: string[] = [];
  const names = includedFiles(draft);
  if (!names.length) return created;
  const folder = path.join(dir, 'fuentes');
  await mkdir(folder, { recursive: true });
  for (const name of names) {
    const target = path.join(folder, name);
    if (await exists(target)) continue;
    await copyFile(path.join(FONT_ASSETS, name), target);
    created.push(target);
  }
  return created;
}

export interface Staged {
  /** Carpeta temporal con el diseño completo y ya validado. */
  dir: string;
  design: Design;
}

/**
 * Prepara un diseño en una carpeta nueva dentro de `parent` y lo valida. Lanza `HttpError` si no es válido.
 * `source`: carpeta de la que partir (copiar o editar); `existing`: su diseno.json, para conservar lo que el editor no gestiona.
 */
export async function stage(parent: string, id: string, draft: Draft, options: { source?: string; existing?: Json } = {}): Promise<Staged> {
  const dir = await realpath(await mkdtemp(path.join(parent, '.nuevo-')));
  try {
    if (options.source) await copyTree(options.source, dir);
    await placeIncluded(draft, dir);
    const raw = draftToRaw(draft, id, options.existing);
    writeFileSync(path.join(dir, DESIGN_FILE), json(raw));
    const checked = await checkRaw(dir, id, raw);
    if (!checked.design) throw new HttpError(400, 'BAD_DESIGN', explain(checked.errors));
    return { dir, design: checked.design };
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
}

/** Publica una carpeta preparada con su nombre definitivo. */
export async function publish(staged: Pick<Staged, 'dir'>, parent: string, id: string): Promise<void> {
  const target = path.join(parent, id);
  if (await exists(target)) {
    await rm(staged.dir, { recursive: true, force: true });
    throw new HttpError(409, 'EXISTS', `Ya existe un diseño con la carpeta «${id}».`);
  }
  try {
    await rename(staged.dir, target);
  } catch {
    await rm(staged.dir, { recursive: true, force: true });
    throw new HttpError(500, 'WRITE', 'No se ha podido guardar el diseño en la carpeta.');
  }
}

/** Copia un diseño entero con otro id y nombre (duplicar, o guardar un diseño libre). */
export async function copyDesign(sourceDir: string, parent: string, id: string, name: string): Promise<void> {
  const existing = await parseDesignJson(sourceDir);
  const dir = await realpath(await mkdtemp(path.join(parent, '.nuevo-')));
  try {
    await copyTree(sourceDir, dir);
    const raw: Json = { ...existing, id, nombre: name.slice(0, 100) };
    writeFileSync(path.join(dir, DESIGN_FILE), json(raw));
    const checked = await checkRaw(dir, id, raw);
    if (!checked.design) throw new HttpError(400, 'BAD_DESIGN', explain(checked.errors));
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
  await publish({ dir }, parent, id);
}

/** Edita un diseño en su sitio: solo cambia diseno.json (atómico) y se añaden las tipografías incluidas que falten. */
export async function rewrite(dir: string, id: string, draft: Draft): Promise<void> {
  const existing = await parseDesignJson(dir);
  const created = await placeIncluded(draft, dir);
  try {
    const raw = draftToRaw(draft, id, existing);
    const checked = await checkRaw(dir, id, raw);
    if (!checked.design) throw new HttpError(400, 'BAD_DESIGN', explain(checked.errors));
    writeAtomic(path.join(dir, DESIGN_FILE), json(raw));
  } catch (error) {
    for (const file of created) await rm(file, { force: true });
    throw error;
  }
}

/** Borra la carpeta de un diseño: primero se aparta con otro nombre para que nunca quede a medias. */
export async function removeDesign(root: string, folder: string): Promise<void> {
  const dir = path.join(root, folder);
  const info = await lstat(dir).catch(() => null);
  if (!info) throw new HttpError(404, 'NOT_FOUND', 'Diseño no encontrado.');
  if (info.isSymbolicLink() || !info.isDirectory()) {
    throw new HttpError(400, 'FORBIDDEN_FOLDER', 'Esa carpeta es un enlace: bórrala tú a mano. No se toca lo que hay al otro lado.');
  }
  const apart = path.join(root, `.borrado-${randomBytes(4).toString('hex')}`);
  await rename(dir, apart);
  await rm(apart, { recursive: true, force: true });
}

// ---------------------------------------------------------------- subida de ficheros del diseño
const MB = 1024 * 1024;
const at = (offset: number, text: string) => (b: Buffer) => b.subarray(offset, offset + text.length).toString('latin1') === text;
const any = (...checks: ((b: Buffer) => boolean)[]) => (b: Buffer) => checks.some((c) => c(b));

interface UploadKind {
  folder: string;
  kind: FileKind;
  exts: Record<string, (head: Buffer) => boolean>;
  max: number;
}

export const UPLOADS: Record<string, UploadKind> = {
  fuente: {
    folder: 'fuentes',
    kind: 'fuente',
    max: 5 * MB,
    exts: {
      '.woff2': at(0, 'wOF2'),
      '.woff': at(0, 'wOFF'),
      '.ttf': any((b) => b.readUInt32BE(0) === 0x00010000, at(0, 'true')),
      '.otf': at(0, 'OTTO'),
    },
  },
  logo: {
    folder: 'marca',
    kind: 'imagen',
    max: 2 * MB,
    exts: {
      '.svg': () => true,
      '.png': at(1, 'PNG'),
      '.jpg': (b) => b[0] === 0xff && b[1] === 0xd8,
      '.jpeg': (b) => b[0] === 0xff && b[1] === 0xd8,
      '.webp': at(8, 'WEBP'),
    },
  },
  musica: {
    folder: 'audio',
    kind: 'audio',
    max: 50 * MB,
    exts: {
      '.mp3': any(at(0, 'ID3'), (b) => b[0] === 0xff && ((b[1] ?? 0) & 0xe0) === 0xe0),
      '.wav': at(8, 'WAVE'),
      '.m4a': at(4, 'ftyp'),
      '.ogg': at(0, 'OggS'),
    },
  },
};

/** Nombre de fichero seguro derivado del original (que solo es una etiqueta). */
function safeName(original: string, ext: string, taken: (name: string) => Promise<boolean>): Promise<string> {
  const base =
    path
      .basename(original, path.extname(original))
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'fichero';
  return (async () => {
    const stem = RESERVED.test(base) ? `${base}-fichero` : base;
    for (let n = 1; n < 1000; n++) {
      const name = `${stem}${n === 1 ? '' : `-${n}`}${ext}`;
      if (!(await taken(name))) return name;
    }
    throw new HttpError(409, 'EXISTS', 'Demasiados ficheros con ese nombre.');
  })();
}

/** Guarda un fichero subido en la carpeta del diseño: tipo, tamaño y contenido comprobados; los SVG, saneados. */
export async function uploadFile(designDir: string, kindName: unknown, rawName: unknown, body: Readable): Promise<string> {
  const upload = typeof kindName === 'string' && Object.hasOwn(UPLOADS, kindName) ? UPLOADS[kindName]! : null;
  if (!upload) throw new HttpError(400, 'BAD_TYPE', 'Tipo de subida desconocido.');
  const original = typeof rawName === 'string' ? path.basename(rawName).replace(/[\u0000-\u001f]/g, '').slice(0, 120) : '';
  const ext = path.extname(original).toLowerCase();
  const check = Object.hasOwn(upload.exts, ext) ? upload.exts[ext]! : null;
  if (!check) throw new HttpError(400, 'BAD_TYPE', `Tipo no admitido (se admite ${Object.keys(upload.exts).join(', ')}).`);
  const folder = safeDir(designDir, upload.folder, true);
  if (!folder) throw new HttpError(400, 'FORBIDDEN_FOLDER', `«${upload.folder}» no puede ser un enlace.`);

  const max = ext === '.svg' ? MAX_SVG_INPUT : upload.max;
  const tmp = path.join(folder, `.subida-${randomBytes(6).toString('hex')}.tmp`);
  let size = 0;
  const limit = new Transform({
    transform(chunk: Buffer, _enc, done) {
      size += chunk.length;
      // Pasado el límite se sigue leyendo sin escribir: cortar la petición impediría responder.
      if (size > max) done();
      else done(null, chunk);
    },
  });
  try {
    await pipeline(body, limit, createWriteStream(tmp, { flags: 'wx' }));
    if (size > max) {
      throw new HttpError(413, 'TOO_LARGE', `El fichero supera ${max >= MB ? `${max / MB} MB` : `${max / 1024} KB`}.`);
    }
    const handle = await open(tmp);
    const head = Buffer.alloc(64);
    const { bytesRead } = await handle.read(head, 0, 64, 0).finally(() => handle.close());
    if (bytesRead < 4 || !check(head.subarray(0, bytesRead))) {
      throw new HttpError(400, 'BAD_CONTENT', 'El contenido no corresponde al tipo de fichero.');
    }
    if (ext === '.svg') {
      try {
        writeFileSync(tmp, sanitizeSvg(await readFile(tmp)));
      } catch (error) {
        if (error instanceof SvgError) throw new HttpError(400, 'BAD_CONTENT', 'El SVG no es válido o contiene elementos no admitidos.');
        throw error;
      }
    }
    const name = await safeName(original, ext, (n) => exists(path.join(folder, n)));
    renameSync(tmp, path.join(folder, name));
    return `${upload.folder}/${name}`;
  } finally {
    rmSync(tmp, { force: true });
  }
}
