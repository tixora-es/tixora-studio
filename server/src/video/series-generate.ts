// Una serie: un solo plan para todas las piezas y después voz y render pieza a pieza. Lo hecho no se repite.
import { renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { assemblePiece } from './assemble.js';
import { isPanorama } from './special.js';
import {
  askPlan,
  makeVoice,
  nextVersion,
  outputsDir,
  PLAN_FILE,
  planContext,
  planImages,
  readJsonFile,
  withAssets,
  type Job,
} from './generate.js';
import { pieceRole } from './product.js';
import { VOXEL_MAX_TOKENS } from './voxel-plan.js';
import { parseSeries, seriesJsonSchema, seriesPrompt, type Redo, type SeriesContext, type SeriesPlan } from './series-plan.js';
import { writeAtomic, type Project } from './store.js';
import { NarrationTooLongError, PipelineError } from './types.js';

function seriesContext(job: Job, project: Project, dir: string): SeriesContext {
  const { total, formato } = project.serie!;
  const type = project.producto as SeriesContext['type'];
  return {
    ...planContext(job, project, dir),
    panorama: type === 'carrusel' && isPanorama(job.design.design),
    type,
    total,
    format: formato,
    roles: Array.from({ length: total }, (_, i) => pieceRole(job.design.design, type, i + 1, total)),
  };
}

const save = (dir: string, plan: SeriesPlan) => writeAtomic(path.join(dir, PLAN_FILE), `${JSON.stringify(plan, null, 2)}\n`);

function savedPlan(dir: string, ctx: SeriesContext): SeriesPlan | null {
  // El tope de palabras de un reintento no invalida las piezas ya escritas.
  const result = parseSeries(readJsonFile(dir, PLAN_FILE), { ...ctx, maxWords: undefined, tolerante: true }, ctx.roles.map((_, i) => i + 1));
  return result.ok ? result.plan : null;
}

async function request(job: Job, project: Project, dir: string, ctx: SeriesContext, positions: number[], redo?: Redo) {
  job.report({ estado: 'planificando', progreso: project.piezas.filter((p) => p.salida).length / ctx.total });
  const { system, user } = seriesPrompt(ctx, redo);
  const maxTokens = ctx.voxel ? VOXEL_MAX_TOKENS : undefined;
  return askPlan(job, { system, user, images: planImages(project, dir), schema: seriesJsonSchema(ctx), maxTokens }, (raw, ultimo) =>
    parseSeries(raw, { ...ctx, tolerante: ultimo }, positions),
  );
}

/** El plan de toda la serie y, si hay una pieza por rehacer, su guion nuevo. */
async function makeSeriesPlan(job: Job, project: Project, dir: string, ctx: SeriesContext): Promise<SeriesPlan> {
  let plan = savedPlan(dir, ctx);
  if (!plan) {
    // Con piezas ya hechas no se cambia el plan por debajo: dejarían de ser coherentes.
    if (project.piezas.some((p) => p.salida)) {
      throw new PipelineError('El guion guardado de la serie no se puede leer. Crea una serie nueva.');
    }
    plan = await request(job, project, dir, ctx, ctx.roles.map((_, i) => i + 1));
    save(dir, plan);
    job.report({
      titulo: plan.titulo,
      piezas: plan.piezas.map((p, i) => ({ n: i + 1, tipo: p.tipo, rol: ctx.roles[i]!, salida: null })),
      rehacer: null,
    });
    return plan;
  }
  const redo = project.rehacer;
  if (redo && !redo.planificado) {
    const fresh = await request(job, project, dir, ctx, [redo.n], { ...redo, current: plan });
    const next = fresh.piezas[0]!;
    if (ctx.panorama) {
      // Lo que comparte con las vecinas (cielo y objetos de las costuras) no cambia: no habría que rehacerlas.
      const before = plan.piezas[redo.n - 1]!.escenas[0]!.props;
      for (const key of ['cruza', 'momento']) next.escenas[0]!.props[key] = before[key];
    }
    plan.piezas[redo.n - 1] = next;
    save(dir, plan);
    job.report({ rehacer: { ...redo, planificado: true } });
  }
  if (project.piezas.length !== ctx.total) {
    job.report({ piezas: plan.piezas.map((p, i) => ({ n: i + 1, tipo: p.tipo, rol: ctx.roles[i]!, salida: null })) });
  }
  return plan;
}

async function renderPiece(job: Job, dir: string, ctx: SeriesContext, plan: SeriesPlan, n: number, done: number, of: number) {
  const { store, id, signal } = job;
  const project = store.read(id);
  const piece = plan.piezas[n - 1]!;
  const image = piece.tipo === 'imagen';
  const share = (p: number) => Math.min(0.99, (done + p) / of);
  const voice = image ? null : await makeVoice(job, project, dir, piece.escenas, `voz-p${n}`, share(0.05));
  signal.throwIfAborted();

  const outputs = outputsDir(dir);
  const output = nextVersion(outputs, `pieza-${String(n).padStart(2, '0')}`, image ? 'png' : 'mp4');
  const tmp = path.join(outputs, `tmp-${output}`);
  try {
    await withAssets(job, project, dir, async (assets) => {
      let spec;
      try {
        spec = assemblePiece({
          type: ctx.type,
          vecinos: ctx.panorama ? plan.piezas.map((p) => ({ cruza: p.escenas[0]!.props.cruza, momento: p.escenas[0]!.props.momento })) : undefined,
          piece,
          n,
          total: ctx.total,
          role: ctx.roles[n - 1]!,
          numbering: project.serie!.numeracion,
          durationS: project.duracionS,
          design: job.design.design,
          voice: await assets.voice(voice),
          music: project.musica,
          subtitles: project.subtitulos,
          media: assets.media,
          asset: assets.asset,
        });
      } catch (error) {
        // Solo se vuelve a escribir esta pieza; las demás se conservan.
        job.report({ rehacer: { n, instrucciones: project.rehacer?.instrucciones ?? '', planificado: false } });
        if (error instanceof NarrationTooLongError) {
          const words = piece.escenas.reduce((sum, s) => sum + s.narracion.split(/\s+/).filter(Boolean).length, 0);
          job.report({ maxPalabras: Math.max(1, Math.floor((words * 50) / error.seconds)) });
          throw error;
        }
        console.error('Fallo al montar:', error instanceof Error ? error.message.slice(0, 300) : 'desconocido');
        throw new PipelineError(`No se ha podido montar la pieza ${n}. Al reintentar se escribirá otra vez.`);
      }
      job.report({ estado: 'renderizando', progreso: share(0.1) });
      if (image) {
        await job.renderer.still({ spec, frame: spec.formato.duracionFrames - 1, outputPath: tmp, signal });
        return;
      }
      let last = share(0.1);
      await job.renderer.render({
        spec,
        outputPath: tmp,
        signal,
        onProgress: (p) => {
          const progreso = share(0.1 + 0.9 * p);
          if (progreso - last < 0.01 || signal.aborted) return;
          last = progreso;
          job.report({ progreso });
        },
      });
    });
    signal.throwIfAborted();
    renameSync(tmp, path.join(outputs, output));
  } finally {
    rmSync(tmp, { force: true });
  }
  const now = store.read(id);
  job.report({
    piezas: now.piezas.map((p) => (p.n === n ? { ...p, tipo: piece.tipo, salida: output } : p)),
    rehacer: now.rehacer?.n === n ? null : now.rehacer,
    // El abandono por caídas cuenta por pieza, no por serie.
    cola: now.cola && { ...now.cola, interrupciones: 0 },
  });
}

export async function generateSeries(job: Job): Promise<void> {
  const { store, id } = job;
  const dir = store.dir(id);
  const ctx = seriesContext(job, store.read(id), dir);
  const plan = await makeSeriesPlan(job, store.read(id), dir, ctx);
  const { piezas, rehacer } = store.read(id);
  const pending = piezas.filter((p) => !p.salida || p.n === rehacer?.n).map((p) => p.n);
  for (const [i, n] of pending.entries()) await renderPiece(job, dir, ctx, plan, n, i, pending.length);
}
