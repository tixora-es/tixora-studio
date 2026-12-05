// Un trabajo: plan -> voz (opcional) -> render. El plan y la voz se guardan para no volver a pagarlos al reintentar.
import { existsSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { readDesignFile, resolveDesignFile, type FileKind } from '../design-files.js';
import type { Design } from '../design.js';
import { sanitizeSvg } from '../svg.js';
import { assembleSpec, normalizeNarration, type AssembleInput } from './assemble.js';
import { startAssetServer } from './assets.js';
import { ATTACHMENTS_DIR } from './attachments.js';
import { parsePlan, planJsonSchema, planPrompt, type Plan, type PlanContext } from './plan.js';
import { safeDir, safeFile, writeAtomic, type Project, type ProjectStore } from './store.js';
import { NarrationTooLongError, PipelineError, type Planner, type Renderer, type VoiceProvider, type Word } from './types.js';

const PLAN_FILE = 'plan.json';
const VOICE_FILE = 'voz.mp3';
const VOICE_WORDS = 'voz.json';
const MAX_PLAN_ATTEMPTS = 3;
const MAX_INLINE_IMAGE = 4 * 1024 * 1024;

export interface Providers {
  planner: Planner;
  voice: VoiceProvider;
  renderer: Renderer;
}

export interface Job extends Providers {
  store: ProjectStore;
  id: string;
  design: { design: Design; dir: string };
  key: (provider: 'openai' | 'elevenlabs') => string;
  signal: AbortSignal;
  /** Cambia estado/progreso; lanza si el trabajo se ha cancelado. */
  report: (patch: Partial<Project>) => void;
}

const Words = z.array(z.object({ palabra: z.string(), inicio: z.number(), fin: z.number() })).min(1);

function readJsonFile(dir: string, name: string): unknown {
  const file = safeFile(dir, name);
  try {
    return file ? JSON.parse(readFileSync(file, 'utf8')) : null;
  } catch {
    return null;
  }
}

function attachment(dir: string, file: string): string {
  const found = safeFile(dir, ATTACHMENTS_DIR, file);
  if (!found) throw new PipelineError('Falta un adjunto del proyecto.');
  return found;
}

async function makePlan(job: Job, project: Project, dir: string): Promise<Plan> {
  const visual = project.adjuntos.filter((a) => a.type !== 'texto');
  const context: PlanContext = {
    prompt: project.encargo,
    design: job.design.design,
    durationS: project.duracionS,
    voice: project.voz !== null,
    maxWords: project.maxPalabras,
    media: visual.map((a) => ({ name: a.name, type: a.type as 'imagen' | 'video' })),
    texts: project.adjuntos
      .filter((a) => a.type === 'texto')
      .map((a) => ({ name: a.name, content: readFileSync(attachment(dir, a.file), 'utf8').slice(0, 20_000) })),
  };
  const saved = readJsonFile(dir, PLAN_FILE);
  if (saved) {
    const result = parsePlan(saved, context);
    if (result.ok) return result.plan;
  }

  job.report({ estado: 'planificando', progreso: 0.05 });
  // Un plan nuevo invalida la voz anterior.
  rmSync(path.join(dir, VOICE_WORDS), { force: true });
  const images: string[] = [];
  for (const a of visual) {
    if (a.type !== 'imagen' || a.size > MAX_INLINE_IMAGE) continue;
    const mime = a.file.endsWith('.jpg') ? 'jpeg' : path.extname(a.file).slice(1);
    images.push(`data:image/${mime};base64,${readFileSync(attachment(dir, a.file)).toString('base64')}`);
  }
  const { system, user } = planPrompt(context);
  const schema = planJsonSchema(context);
  const apiKey = job.key('openai');
  let errors: string[] = [];
  for (let attempt = 0; attempt < MAX_PLAN_ATTEMPTS; attempt++) {
    const retry = errors.length ? `\n\nTu plan anterior no era válido. Corrige:\n- ${errors.join('\n- ')}` : '';
    const raw = await job.planner.plan({ apiKey, system, user: user + retry, images, schema, signal: job.signal });
    job.signal.throwIfAborted();
    const result = parsePlan(raw, context);
    if (result.ok) {
      writeAtomic(path.join(dir, PLAN_FILE), `${JSON.stringify(result.plan, null, 2)}\n`);
      return result.plan;
    }
    errors = result.errors;
  }
  throw new PipelineError(`La IA no ha dado un guion válido: ${errors.slice(0, 3).join('; ').slice(0, 300)}`);
}

async function makeVoice(job: Job, project: Project, dir: string, plan: Plan): Promise<{ file: string; words: Word[] } | null> {
  if (!project.voz) return null;
  const text = plan.escenas.map((s) => normalizeNarration(s.narracion)).join(' ');
  const saved = readJsonFile(dir, VOICE_WORDS) as { texto?: unknown; voz?: unknown; palabras?: unknown } | null;
  const cached = Words.safeParse(saved?.palabras);
  const file = safeFile(dir, VOICE_FILE);
  if (file && cached.success && saved?.texto === text && saved.voz === project.voz.id) return { file, words: cached.data };

  job.report({ estado: 'voz', progreso: 0.12 });
  const spoken = await job.voice.speak({ apiKey: job.key('elevenlabs'), voiceId: project.voz.id, text, signal: job.signal });
  writeAtomic(path.join(dir, VOICE_FILE), spoken.audio);
  writeAtomic(path.join(dir, VOICE_WORDS), JSON.stringify({ voz: project.voz.id, texto: text, palabras: spoken.words }));
  return { file: path.join(dir, VOICE_FILE), words: spoken.words };
}

const DESIGN_KINDS: Record<string, FileKind> = { '.wav': 'audio', '.mp3': 'audio', '.m4a': 'audio', '.ogg': 'audio' };
const FONT = /\.(woff2?|ttf|otf)$/i;

/** Rutas del diseño que puede pedir el spec. */
function designPaths(design: Design): string[] {
  const { tema, logo, audio } = design;
  return [
    ...tema.fuentes.map((f) => f.src),
    ...[logo.srcClaro, logo.srcOscuro, logo.iconoClaro, logo.iconoOscuro].filter((v) => v !== undefined),
    ...(audio.musica ? [audio.musica.src] : []),
    ...audio.efectos.map((e) => e.src),
  ];
}

/** Si el guion no se puede montar se descarta: reintentar con el mismo fallaría siempre igual. */
function assemble(job: Job, dir: string, plan: Plan, input: Omit<AssembleInput, 'plan'>) {
  try {
    return assembleSpec({ ...input, plan });
  } catch (error) {
    rmSync(path.join(dir, PLAN_FILE), { force: true });
    if (error instanceof NarrationTooLongError) {
      const words = plan.escenas.reduce((n, s) => n + normalizeNarration(s.narracion).split(' ').length, 0);
      job.report({ maxPalabras: Math.max(1, Math.floor((words * 50) / error.seconds)) });
      throw error;
    }
    console.error('Fallo al montar:', error instanceof Error ? error.message.slice(0, 300) : 'desconocido');
    throw new PipelineError('No se ha podido montar el vídeo con ese guion. Al reintentar se escribirá otro.');
  }
}

export async function generate(job: Job): Promise<string> {
  const { store, id, design, signal } = job;
  const project = store.read(id);
  const dir = store.dir(id);
  const plan = await makePlan(job, project, dir);
  job.report({ titulo: plan.titulo });
  const voice = await makeVoice(job, project, dir, plan);
  signal.throwIfAborted();

  const outputs = safeDir(dir, 'salidas', true);
  if (!outputs) throw new PipelineError('La carpeta de salidas no es válida.');
  for (const name of readdirSync(outputs)) if (name.startsWith('tmp-')) rmSync(path.join(outputs, name), { force: true });
  let version = 1;
  while (existsSync(path.join(outputs, `video-v${version}.mp4`))) version++;
  const output = `video-v${version}.mp4`;
  const tmp = path.join(outputs, `tmp-${output}`);

  const assets = await startAssetServer();
  try {
    const urls = new Map<string, string>();
    for (const relative of new Set(designPaths(design.design))) {
      const ext = path.extname(relative).toLowerCase();
      const kind: FileKind = FONT.test(relative) ? 'fuente' : (DESIGN_KINDS[ext] ?? 'imagen');
      const source =
        ext === '.svg' ? sanitizeSvg(await readDesignFile(design.dir, relative, kind)) : await resolveDesignFile(design.dir, relative, kind);
      urls.set(relative, await assets.add(ext, source));
    }
    const media = [];
    for (const a of project.adjuntos.filter((x) => x.type !== 'texto')) {
      media.push({ src: await assets.add(path.extname(a.file), attachment(dir, a.file)), type: a.type as 'imagen' | 'video' });
    }
    const spec = assemble(job, dir, plan, {
      design: design.design,
      durationS: project.duracionS,
      voice: voice ? { src: await assets.add('.mp3', await readFile(voice.file)), words: voice.words } : null,
      music: project.musica,
      subtitles: project.subtitulos,
      media,
      asset: (relative) => urls.get(relative)!,
    });
    job.report({ estado: 'renderizando', progreso: 0.2 });
    let last = 0.2;
    await job.renderer.render({
      spec,
      outputPath: tmp,
      signal,
      onProgress: (p) => {
        const progreso = Math.min(0.99, 0.2 + 0.8 * p);
        if (progreso - last < 0.01 || signal.aborted) return;
        last = progreso;
        job.report({ progreso });
      },
    });
    signal.throwIfAborted();
    renameSync(tmp, path.join(outputs, output));
    return output;
  } finally {
    rmSync(tmp, { force: true });
    await assets.close();
  }
}
