// Vídeo propio: preparar -> transcribir -> planificar -> montar. Cada paso se guarda para no repetirlo (ni volver a pagarlo).
import { readFileSync, renameSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { startAssetServer } from '../assets.js';
import { designAssetUrls, askPlan, nextVersion, outputsDir, planImages, readJsonFile, type Job } from '../generate.js';
import { safeDir, safeFile, writeAtomic, type Project } from '../store.js';
import { PipelineError, type Word } from '../types.js';
import { assemblePropio } from './assemble.js';
import { sourceProblem, type Media } from './media.js';
import { pngLuminance, sourceWarnings } from './warnings.js';
import { parsePropio, propioJsonSchema, propioPrompt, savedPlan, type PlanPropio, type PropioContext } from './plan.js';
import { assertSpeech, NO_SPEECH, type Transcriber } from './transcript.js';

export const WORK_DIR = 'propio';
export const TRANSCRIPT_FILE = 'transcripcion.json';
const PLAN_FILE = 'plan-propio.json';
const BASE = 'base.mp4';
const VOICE = 'voz.m4a';

export interface PropioJob extends Job {
  media: Media;
  transcriber: Transcriber;
}

const Words = z.array(z.object({ palabra: z.string(), inicio: z.number(), fin: z.number() })).min(1);

export function readWords(dir: string): Word[] | null {
  const saved = readJsonFile(dir, TRANSCRIPT_FILE) as { palabras?: unknown } | null;
  const words = Words.safeParse(saved?.palabras);
  return words.success ? words.data : null;
}

export const writeWords = (dir: string, palabras: Word[]) => writeAtomic(path.join(dir, TRANSCRIPT_FILE), `${JSON.stringify({ palabras })}\n`);

/** El vídeo ya derecho, en 1080×1920, y su audio. Se hace una vez por proyecto. */
async function prepare(job: PropioJob, project: Project, dir: string): Promise<{ work: string; durationS: number }> {
  const work = safeDir(dir, WORK_DIR, true);
  if (!work) throw new PipelineError('La carpeta de trabajo no es válida.');
  const original = project.original && safeFile(dir, project.original.file);
  if (!original) throw new PipelineError('Falta tu vídeo en el proyecto. Créalo otra vez y súbelo.');

  if (!safeFile(work, BASE) || !safeFile(work, VOICE) || !safeFile(work, 'audio.mp3')) {
    job.report({ estado: 'transcribiendo', progreso: 0.04 });
    const probe = await job.media.probe(original, job.signal);
    const problem = sourceProblem(probe);
    if (problem) throw new PipelineError(problem);
    const tmp = path.join(work, 'tmp-base.mp4');
    try {
      await job.media.normalize(original, tmp, probe, job.signal);
      await job.media.audio(tmp, path.join(work, VOICE), path.join(work, 'audio.mp3'), job.signal);
      renameSync(tmp, path.join(work, BASE));
    } finally {
      rmSync(tmp, { force: true });
    }
  }
  // La duración que manda es la del vídeo ya preparado.
  const { duracionS } = await job.media.probe(path.join(work, BASE), job.signal);
  return { work, durationS: duracionS };
}

async function transcribe(job: PropioJob, dir: string, work: string, durationS: number): Promise<Word[]> {
  const saved = readWords(dir);
  if (saved) return saved;
  job.report({ estado: 'transcribiendo', progreso: 0.1 });
  if (!(await job.media.audible(path.join(work, BASE), durationS, job.signal))) throw new PipelineError(NO_SPEECH);
  const words = assertSpeech(await job.transcriber.transcribe({ apiKey: job.key('openai'), audio: await readFile(path.join(work, 'audio.mp3')), signal: job.signal }));
  job.signal.throwIfAborted();
  writeWords(dir, words);
  rmSync(path.join(dir, PLAN_FILE), { force: true });
  return words;
}

async function plan(job: PropioJob, project: Project, dir: string, work: string, words: Word[], durationS: number): Promise<PlanPropio> {
  const saved = savedPlan(readJsonFile(dir, PLAN_FILE), durationS);
  if (saved) return saved;
  job.report({ estado: 'planificando', progreso: 0.18 });
  const face = project.cara ?? 'auto';
  const context: PropioContext = {
    design: job.design.design,
    prompt: project.encargo,
    words,
    durationS,
    images: project.adjuntos.filter((a) => a.type === 'imagen').map((a) => a.name),
    face,
  };
  const frames: string[] = [];
  if (face === 'auto') {
    const shots = [0.15, 0.5, 0.82].map((k, i) => ({ atS: durationS * k, file: path.join(work, `cara-${i}.jpg`) }));
    await job.media.frames(path.join(work, BASE), shots, job.signal);
    for (const { file } of shots) frames.push(`data:image/jpeg;base64,${readFileSync(file).toString('base64')}`);
  }
  const { system, user } = propioPrompt(context);
  const made = await askPlan(
    job,
    { system, user, images: [...frames, ...planImages(project, dir)], schema: propioJsonSchema(context) },
    (raw, ultimo) => parsePropio(raw, context, ultimo),
  );
  writeAtomic(path.join(dir, PLAN_FILE), `${JSON.stringify(made, null, 2)}\n`);
  return made;
}

/** Devuelve los ficheros hechos, o null si espera a que se revise la transcripción. */
export async function generatePropio(job: PropioJob): Promise<string[] | null> {
  const { store, id, signal } = job;
  const dir = store.dir(id);
  const { work, durationS } = await prepare(job, store.read(id), dir);
  const words = await transcribe(job, dir, work, durationS);
  const thumbs = [0.2, 0.5, 0.8].map((k, i) => ({ atS: durationS * k, file: path.join(work, `luz-${i}.png`) }));
  // Un fallo al mirar la luz no para el montaje: es solo un aviso.
  const luminance = await job.media
    .frames(path.join(work, BASE), thumbs, signal)
    .then(() => thumbs.flatMap((t) => pngLuminance(readFileSync(t.file)) ?? []))
    .catch((error) => (signal.aborted ? Promise.reject(error) : []));
  job.report({ avisos: sourceWarnings({ words, durationS, luminance }) });
  const project = store.read(id);
  if (project.revisarTexto && !project.aprobado) return null;
  const made = await plan(job, project, dir, work, words, durationS);
  job.report({ titulo: made.titulo });
  signal.throwIfAborted();

  const outputs = outputsDir(dir);
  const file = nextVersion(outputs, 'video', 'mp4');
  const tmp = path.join(outputs, `tmp-${file}`);
  const assets = await startAssetServer();
  try {
    const urls = await designAssetUrls(assets, job.design);
    const images = [];
    // Los índices del plan son sobre las imágenes, sin los demás adjuntos.
    for (const a of project.adjuntos.filter((x) => x.type === 'imagen')) {
      const source = safeFile(dir, 'adjuntos', a.file);
      if (!source) throw new PipelineError('Falta un adjunto del proyecto.');
      images.push(await assets.add(path.extname(a.file), source));
    }
    const spec = assemblePropio({
      design: job.design.design,
      plan: made,
      words,
      durationS,
      videoSrc: await assets.add('.mp4', path.join(work, BASE)),
      voiceSrc: await assets.add('.m4a', path.join(work, VOICE)),
      images,
      music: project.musica,
      subtitles: project.subtitulos,
      asset: (relative) => urls.get(relative)!,
    });
    job.report({ estado: 'renderizando', progreso: 0.25 });
    let last = 0.25;
    await job.renderer.render({
      spec,
      outputPath: tmp,
      signal,
      onProgress: (p) => {
        const progreso = Math.min(0.99, 0.25 + 0.75 * p);
        if (progreso - last < 0.01 || signal.aborted) return;
        last = progreso;
        job.report({ progreso });
      },
    });
    signal.throwIfAborted();
    renameSync(tmp, path.join(outputs, file));
    return [file];
  } finally {
    rmSync(tmp, { force: true });
    await assets.close();
  }
}
