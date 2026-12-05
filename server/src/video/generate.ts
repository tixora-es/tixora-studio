// Un trabajo: plan -> voz (opcional) -> render. El plan y la voz se guardan para no volver a pagarlos al reintentar.
import { existsSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { readDesignFile, resolveDesignFile, type FileKind } from '../design-files.js';
import type { Design } from '../design.js';
import { sanitizeSvg } from '../svg.js';
import { assembleSpec, normalizeNarration, type AssembleInput } from './assemble.js';
import { startAssetServer, type AssetServer } from './assets.js';
import { ATTACHMENTS_DIR } from './attachments.js';
import { parsePlan, planJsonSchema, planPrompt, type Plan, type PlanContext } from './plan.js';
import { safeDir, safeFile, writeAtomic, type Project, type ProjectStore } from './store.js';
import { NarrationTooLongError, PipelineError, type Planner, type Renderer, type VoiceProvider, type Word } from './types.js';

export const PLAN_FILE = 'plan.json';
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

export function readJsonFile(dir: string, name: string): unknown {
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

export function planContext(job: Job, project: Project, dir: string): PlanContext {
  const visual = project.adjuntos.filter((a) => a.type !== 'texto');
  return {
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
}

export function planImages(project: Project, dir: string): string[] {
  const images: string[] = [];
  for (const a of project.adjuntos) {
    if (a.type !== 'imagen' || a.size > MAX_INLINE_IMAGE) continue;
    const mime = a.file.endsWith('.jpg') ? 'jpeg' : path.extname(a.file).slice(1);
    images.push(`data:image/${mime};base64,${readFileSync(attachment(dir, a.file)).toString('base64')}`);
  }
  return images;
}

/** Pide un plan hasta que valide, devolviendo a la IA los errores. */
export async function askPlan<T>(
  job: Pick<Job, 'planner' | 'key' | 'signal'>,
  request: { system: string; user: string; images: string[]; schema: Record<string, unknown> },
  parse: (raw: unknown) => { ok: true; plan: T } | { ok: false; errors: string[] },
): Promise<T> {
  const apiKey = job.key('openai');
  let errors: string[] = [];
  for (let attempt = 0; attempt < MAX_PLAN_ATTEMPTS; attempt++) {
    const retry = errors.length ? `\n\nTu plan anterior no era válido. Corrige:\n- ${errors.join('\n- ')}` : '';
    const raw = await job.planner.plan({ ...request, apiKey, user: request.user + retry, signal: job.signal });
    job.signal.throwIfAborted();
    const result = parse(raw);
    if (result.ok) return result.plan;
    errors = result.errors;
  }
  throw new PipelineError(`La IA no ha dado un guion válido: ${errors.slice(0, 3).join('; ').slice(0, 300)}`);
}

async function makePlan(job: Job, project: Project, dir: string): Promise<Plan> {
  const context = planContext(job, project, dir);
  const saved = readJsonFile(dir, PLAN_FILE);
  if (saved) {
    const result = parsePlan(saved, context);
    if (result.ok) return result.plan;
  }

  job.report({ estado: 'planificando', progreso: 0.05 });
  // Un plan nuevo invalida la voz anterior.
  rmSync(path.join(dir, VOICE_WORDS), { force: true });
  const { system, user } = planPrompt(context);
  const request = { system, user, images: planImages(project, dir), schema: planJsonSchema(context) };
  const plan = await askPlan(job, request, (raw) => parsePlan(raw, context));
  writeAtomic(path.join(dir, PLAN_FILE), `${JSON.stringify(plan, null, 2)}\n`);
  return plan;
}

/** Locución guardada con el texto y la voz: solo se vuelve a pagar si cambian. `name`: fichero sin extensión. */
export async function makeVoice(
  job: Job,
  project: Project,
  dir: string,
  scenes: Plan['escenas'],
  name: string,
  progress: number,
): Promise<{ file: string; words: Word[] } | null> {
  if (!project.voz) return null;
  const text = scenes.map((s) => normalizeNarration(s.narracion)).join(' ');
  const saved = readJsonFile(dir, `${name}.json`) as { texto?: unknown; voz?: unknown; palabras?: unknown } | null;
  const cached = Words.safeParse(saved?.palabras);
  const file = safeFile(dir, `${name}.mp3`);
  if (file && cached.success && saved?.texto === text && saved.voz === project.voz.id) return { file, words: cached.data };

  job.report({ estado: 'voz', progreso: progress });
  const spoken = await job.voice.speak({ apiKey: job.key('elevenlabs'), voiceId: project.voz.id, text, signal: job.signal });
  writeAtomic(path.join(dir, `${name}.mp3`), spoken.audio);
  writeAtomic(path.join(dir, `${name}.json`), JSON.stringify({ voz: project.voz.id, texto: text, palabras: spoken.words }));
  return { file: path.join(dir, `${name}.mp3`), words: spoken.words };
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
    ...audio.recursosExtra.map((e) => e.src),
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

export function outputsDir(dir: string): string {
  const outputs = safeDir(dir, 'salidas', true);
  if (!outputs) throw new PipelineError('La carpeta de salidas no es válida.');
  for (const name of readdirSync(outputs)) if (name.startsWith('tmp-')) rmSync(path.join(outputs, name), { force: true });
  return outputs;
}

/** Primer `<base>-vN.<ext>` libre: nunca se sobrescribe una salida. */
export function nextVersion(outputs: string, base: string, ext: string): string {
  let version = 1;
  while (existsSync(path.join(outputs, `${base}-v${version}.${ext}`))) version++;
  return `${base}-v${version}.${ext}`;
}

export interface RenderAssets {
  asset: (relative: string) => string;
  media: AssembleInput['media'];
  voice: (voice: { file: string; words: Word[] } | null) => Promise<AssembleInput['voice']>;
}

/** Publica en el servidor de ficheros los del diseño (fuentes, logo, música…) y devuelve la URL de cada ruta. */
export async function designAssetUrls(assets: AssetServer, { design, dir }: { design: Design; dir: string }): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  for (const relative of new Set(designPaths(design))) {
    const ext = path.extname(relative).toLowerCase();
    const kind: FileKind = FONT.test(relative) ? 'fuente' : (DESIGN_KINDS[ext] ?? 'imagen');
    const source = ext === '.svg' ? sanitizeSvg(await readDesignFile(dir, relative, kind)) : await resolveDesignFile(dir, relative, kind);
    urls.set(relative, await assets.add(ext, source));
  }
  return urls;
}

/** Publica en un servidor efímero los ficheros del diseño y los adjuntos mientras dura `work`. */
export async function withAssets<T>(job: Job, project: Project, dir: string, work: (assets: RenderAssets) => Promise<T>): Promise<T> {
  const assets = await startAssetServer();
  try {
    const urls = await designAssetUrls(assets, job.design);
    const media = [];
    for (const a of project.adjuntos.filter((x) => x.type !== 'texto')) {
      media.push({ src: await assets.add(path.extname(a.file), attachment(dir, a.file)), type: a.type as 'imagen' | 'video' });
    }
    return await work({
      asset: (relative) => urls.get(relative)!,
      media,
      voice: async (voice) => (voice ? { src: await assets.add('.mp3', await readFile(voice.file)), words: voice.words } : null),
    });
  } finally {
    await assets.close();
  }
}

export async function generate(job: Job): Promise<string> {
  const { store, id, design, signal } = job;
  const project = store.read(id);
  const dir = store.dir(id);
  const plan = await makePlan(job, project, dir);
  job.report({ titulo: plan.titulo });
  const voice = await makeVoice(job, project, dir, plan.escenas, 'voz', 0.12);
  signal.throwIfAborted();

  const outputs = outputsDir(dir);
  const output = nextVersion(outputs, 'video', 'mp4');
  const tmp = path.join(outputs, `tmp-${output}`);

  try {
    await withAssets(job, project, dir, async (assets) => {
      const spec = assemble(job, dir, plan, {
        design: design.design,
        durationS: project.duracionS,
        voice: await assets.voice(voice),
        music: project.musica,
        subtitles: project.subtitulos,
        media: assets.media,
        asset: assets.asset,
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
    });
    signal.throwIfAborted();
    renameSync(tmp, path.join(outputs, output));
    return output;
  } finally {
    rmSync(tmp, { force: true });
  }
}
