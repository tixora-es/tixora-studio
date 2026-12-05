import { randomBytes } from 'node:crypto';
import { createWriteStream, renameSync, rmSync } from 'node:fs';
import { open } from 'node:fs/promises';
import path from 'node:path';
import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { HttpError } from '../http-error.js';
import { safeDir, type Attachment, type ProjectStore } from './store.js';

export const ATTACHMENTS_DIR = 'adjuntos';
const MAX_FILES = 8;
const MB = 1024 * 1024;
const at = (offset: number, text: string) => (b: Buffer) => b.subarray(offset, offset + text.length).toString('latin1') === text;

const KINDS: Record<string, { type: Attachment['type']; ext: string; max: number; check: (head: Buffer) => boolean }> = {
  '.png': { type: 'imagen', ext: 'png', max: 10 * MB, check: at(1, 'PNG') },
  '.jpg': { type: 'imagen', ext: 'jpg', max: 10 * MB, check: (b) => b[0] === 0xff && b[1] === 0xd8 },
  '.jpeg': { type: 'imagen', ext: 'jpg', max: 10 * MB, check: (b) => b[0] === 0xff && b[1] === 0xd8 },
  '.webp': { type: 'imagen', ext: 'webp', max: 10 * MB, check: at(8, 'WEBP') },
  '.mp4': { type: 'video', ext: 'mp4', max: 200 * MB, check: at(4, 'ftyp') },
  '.webm': { type: 'video', ext: 'webm', max: 200 * MB, check: (b) => b.readUInt32BE(0) === 0x1a45dfa3 },
  '.txt': { type: 'texto', ext: 'txt', max: MB / 4, check: (b) => !b.includes(0) },
  '.md': { type: 'texto', ext: 'md', max: MB / 4, check: (b) => !b.includes(0) },
  '.csv': { type: 'texto', ext: 'csv', max: MB / 4, check: (b) => !b.includes(0) },
};

function assertCanAttach(store: ProjectStore, id: string) {
  const project = store.read(id);
  if (project.estado !== 'borrador') throw new HttpError(409, 'NOT_DRAFT', 'Solo se pueden añadir adjuntos antes de generar.');
  if (project.adjuntos.length >= MAX_FILES) throw new HttpError(400, 'TOO_MANY', `Como máximo ${MAX_FILES} adjuntos.`);
  return project;
}

/** El nombre original solo es una etiqueta: el fichero se guarda como `<n>.<ext>`. */
export async function addAttachment(store: ProjectStore, id: string, rawName: unknown, body: Readable) {
  const name = typeof rawName === 'string' ? path.basename(rawName).replace(/[\u0000-\u001f]/g, '').slice(0, 120) : '';
  const kind = KINDS[path.extname(name).toLowerCase()];
  if (!kind) throw new HttpError(400, 'BAD_TYPE', `Tipo no admitido (se admite ${Object.keys(KINDS).join(', ')}).`);
  assertCanAttach(store, id);
  const dir = safeDir(store.dir(id), ATTACHMENTS_DIR, true);
  if (!dir) throw new HttpError(400, 'FORBIDDEN_FOLDER', 'La carpeta de adjuntos no es válida.');

  const tmp = path.join(dir, `subida-${randomBytes(6).toString('hex')}.tmp`);
  let size = 0;
  const limit = new Transform({
    transform(chunk: Buffer, _enc, done) {
      size += chunk.length;
      // Pasado el límite se sigue leyendo sin escribir: cortar la petición impediría responder.
      if (size > kind.max) done();
      else done(null, chunk);
    },
  });
  try {
    await pipeline(body, limit, createWriteStream(tmp, { flags: 'wx' }));
    if (size > kind.max) {
      const max = kind.max >= MB ? `${kind.max / MB} MB` : `${kind.max / 1024} KB`;
      throw new HttpError(413, 'TOO_LARGE', `El fichero supera ${max}.`);
    }
    const handle = await open(tmp);
    const head = Buffer.alloc(64);
    const { bytesRead } = await handle.read(head, 0, 64, 0).finally(() => handle.close());
    if (bytesRead < 4 || !kind.check(head.subarray(0, bytesRead))) {
      throw new HttpError(400, 'BAD_CONTENT', 'El contenido no corresponde al tipo de fichero.');
    }
    // Desde aquí todo es síncrono: dos subidas a la vez no pisan el número.
    const project = assertCanAttach(store, id);
    const file = `${project.adjuntos.length}.${kind.ext}`;
    renameSync(tmp, path.join(dir, file));
    return store.update(id, { adjuntos: [...project.adjuntos, { file, name, type: kind.type, size }] });
  } finally {
    rmSync(tmp, { force: true });
  }
}
