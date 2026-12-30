// Subida del vídeo del usuario: se comprueba entero antes de gastar nada.
import { randomBytes } from 'node:crypto';
import { createWriteStream, renameSync, rmSync } from 'node:fs';
import { open } from 'node:fs/promises';
import path from 'node:path';
import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { HttpError } from '../../http-error.js';
import type { Project, ProjectStore } from '../store.js';
import { PipelineError } from '../types.js';
import { MAX_SOURCE_BYTES, sourceProblem, UNREADABLE, type Media } from './media.js';

const EXTENSIONS = ['mp4', 'mov', 'm4v', 'webm'];
/** Cajas con las que puede empezar un MP4 o un MOV (los antiguos no llevan `ftyp`). */
const BOXES = ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'];

function assertDraft(store: ProjectStore, id: string): Project {
  const project = store.read(id);
  if (project.estado !== 'borrador') throw new HttpError(409, 'NOT_DRAFT', 'El vídeo solo se puede subir antes de generar.');
  return project;
}

export async function addSource(store: ProjectStore, media: Media, id: string, rawName: unknown, body: Readable): Promise<Project> {
  const name = typeof rawName === 'string' ? path.basename(rawName).replace(/[\u0000-\u001f]/g, '').slice(0, 120) : '';
  const ext = path.extname(name).slice(1).toLowerCase();
  if (!EXTENSIONS.includes(ext)) throw new HttpError(400, 'BAD_TYPE', `Sube un vídeo ${EXTENSIONS.join(', ')}.`);
  assertDraft(store, id);
  const dir = store.dir(id);
  const tmp = path.join(dir, `subida-${randomBytes(6).toString('hex')}.${ext}`);
  let size = 0;
  const limit = new Transform({
    transform(chunk: Buffer, _enc, done) {
      size += chunk.length;
      // Pasado el límite se sigue leyendo sin escribir: cortar la petición impediría responder.
      if (size > MAX_SOURCE_BYTES) done();
      else done(null, chunk);
    },
  });
  try {
    await pipeline(body, limit, createWriteStream(tmp, { flags: 'wx' }));
    if (size > MAX_SOURCE_BYTES) throw new HttpError(413, 'TOO_LARGE', `El vídeo pesa más de ${MAX_SOURCE_BYTES / 1024 / 1024} MB. Expórtalo en 1080p.`);
    const handle = await open(tmp);
    const head = Buffer.alloc(12);
    const { bytesRead } = await handle.read(head, 0, 12, 0).finally(() => handle.close());
    const video = bytesRead === 12 && (BOXES.includes(head.subarray(4, 8).toString('latin1')) || head.readUInt32BE(0) === 0x1a45dfa3);
    if (!video) throw new HttpError(400, 'BAD_CONTENT', UNREADABLE);
    let probe;
    try {
      probe = await media.probe(tmp);
    } catch (error) {
      if (error instanceof PipelineError) throw new HttpError(422, 'BAD_VIDEO', error.message);
      throw error;
    }
    const problem = sourceProblem(probe);
    if (problem) throw new HttpError(422, 'BAD_VIDEO', problem);
    assertDraft(store, id);
    const file = `original.${ext}`;
    renameSync(tmp, path.join(dir, file));
    return store.update(id, {
      duracionS: Math.max(3, Math.min(90, Math.round(probe.duracionS))),
      original: { file, name, size, duracionS: probe.duracionS, ancho: probe.ancho, alto: probe.alto },
    });
  } finally {
    rmSync(tmp, { force: true });
  }
}
