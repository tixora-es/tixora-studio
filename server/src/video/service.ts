// Cola en proceso, persistida en cada proyecto.json: un render a la vez, el más antiguo primero.
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { z } from 'zod';
import type { ConfigStore } from '../config-store.js';
import { loadDesign } from '../design.js';
import { copyDesign, stage, publish } from '../design-write.js';
import { uniqueSlug } from '../design-draft.js';
import { HttpError } from '../http-error.js';
import type { DesignLibrary } from '../library.js';
import type { SecretStore } from '../secrets.js';
import { addAttachment } from './attachments.js';
import { VOICE_ID, VoiceRejected } from './elevenlabs.js';
import { proposeDraft } from './design-ai.js';
import { FREE_DESIGN, FREE_FOLDER, FREE_FORMAT, freeDefaultDesign } from './free-design.js';
import { generate, PREVIEW_DIR, type Job, type Providers } from './generate.js';
import { generatePropio, readWords, writeWords } from './propio/generate.js';
import { addSource } from './propio/source.js';
import { applyCorrections, phrases } from './propio/transcript.js';
import { MAX_CLIP_S, MIN_CLIP_S, seriesOptions } from './product.js';
import { isClipDesign, MIN_SHORT_S, MIN_VIDEO_S } from './special.js';
import { voxelStyleOf } from './voxel-plan.js';
import { generateSeries } from './series-generate.js';
import { ProjectStore, RUNNING, safeDir, safeFile, type Project } from './store.js';
import { PipelineError, type Voice, type VoiceCheck } from './types.js';
import { PRODUCT_TYPES } from '../product-schema.js';
import { lstatSync } from 'node:fs';

/** Tras estas interrupciones bruscas seguidas se da por fallido (evita un bucle de caídas). */
const MAX_INTERRUPTIONS = 3;

const common = {
  encargo: z.string().trim().min(5).max(4000),
  diseno: z.string().min(1).max(64),
  voz: z.object({ id: z.string().regex(VOICE_ID) }).nullable().default(null),
  musica: z.boolean().default(true),
  subtitulos: z.boolean().default(true),
};
const NewVideo = z.object({
  ...common,
  duracionS: z.number().int().min(MIN_SHORT_S).max(60).default(20),
  transparente: z.boolean().default(false),
});
const NewSeries = z.object({
  ...common,
  producto: z.enum(['historia', 'carrusel']),
  piezas: z.number().int().min(1).max(10),
  formato: z.enum(['imagen', 'animacion', 'mixto']),
  duracionS: z.number().int().min(MIN_CLIP_S).max(MAX_CLIP_S).optional(),
  numeracion: z.boolean().optional(),
});
/** Vídeo propio: sin voz generada; la duración sale del vídeo subido y las indicaciones son opcionales. */
const NewOwnVideo = z.object({
  diseno: z.string().min(1).max(64),
  encargo: z.string().trim().max(4000).default(''),
  cara: z.enum(['auto', 'arriba', 'centro']).default('auto'),
  revisarTexto: z.boolean().default(false),
  musica: z.boolean().default(true),
  subtitulos: z.boolean().default(true),
});
const Corrections = z.object({ frases: z.array(z.string().max(600)).min(1).max(300) });
export const RedoPiece = z.object({ instrucciones: z.string().trim().max(600).default('') });

const isRunning = (p: Project) => (RUNNING as readonly string[]).includes(p.estado);

export class VideoService {
  private current: { id: string; root: string; abort: AbortController } | null = null;
  private work: Promise<void> | null = null;
  private started = false;
  /** Se pidió trabajo mientras la cola estaba ocupada: se mira otra vez al terminar. */
  private again = false;

  constructor(
    private readonly deps: Providers & { config: ConfigStore; secrets: SecretStore; library: DesignLibrary },
  ) {}

  private instance(): string {
    const saved = this.deps.config.read().instanceId;
    if (saved) return saved;
    const instanceId = randomUUID();
    this.deps.config.update({ instanceId });
    return instanceId;
  }

  private async store(): Promise<ProjectStore> {
    return new ProjectStore(await this.deps.library.chosenDir());
  }

  private requireKey(provider: 'openai' | 'elevenlabs'): string {
    const key = this.deps.secrets.get(provider);
    const name = provider === 'openai' ? 'OpenAI' : 'ElevenLabs';
    if (!key) throw new HttpError(409, 'NO_KEY', `Falta la clave de ${name} en Ajustes.`);
    return key;
  }

  async voices(): Promise<Voice[]> {
    try {
      return await this.deps.voice.list(this.requireKey('elevenlabs'));
    } catch (error) {
      if (error instanceof PipelineError) throw new HttpError(502, 'PROVIDER', error.message);
      throw error;
    }
  }

  /** Un ID de voz pegado a mano: formato y, cuando se puede, existencia y permiso en ElevenLabs. */
  async checkVoice(id: string): Promise<VoiceCheck> {
    if (!VOICE_ID.test(id)) {
      throw new HttpError(400, 'BAD_VOICE', 'Ese ID de voz no es válido: son entre 5 y 60 letras, números, «-» o «_», sin espacios.');
    }
    const key = this.requireKey('elevenlabs');
    if (!this.deps.voice.lookup) return { id, nombre: null, aviso: 'No se puede verificar la voz.' };
    try {
      return await this.deps.voice.lookup(key, id);
    } catch (error) {
      if (error instanceof VoiceRejected) throw new HttpError(422, error.motivo, error.message);
      if (error instanceof PipelineError) throw new HttpError(502, 'PROVIDER', error.message);
      throw error;
    }
  }

  /** El diseño de un proyecto. «Diseño libre»: el propuesto para ese proyecto o, aún sin propuesta, el neutro (solo para comprobar límites). */
  private async loadFor(folder: string, product: Project['producto'], id?: string) {
    if (folder !== FREE_DESIGN) return this.deps.library.load(folder);
    const dir = id ? safeDir((await this.store()).dir(id), FREE_FOLDER) : null;
    if (dir) return loadDesign(path.dirname(dir), FREE_FOLDER);
    return { folder, dir: '', design: freeDefaultDesign(product), errors: [], samples: [] };
  }

  private async videoDesign(folder: string, voice: boolean, id?: string) {
    const loaded = await this.loadFor(folder, 'video', id);
    if (!loaded?.design || loaded.dir === null) throw new HttpError(400, 'BAD_DESIGN', 'Ese diseño no existe o tiene errores.');
    if (!loaded.design.producto.tiposAdmitidos.includes('video')) {
      throw new HttpError(400, 'BAD_DESIGN', 'Ese diseño no admite vídeos.');
    }
    // Antes de gastar créditos: hay diseños que no llevan voz.
    if (voice && loaded.design.producto.porTipo.video?.voz.admitida !== true) {
      throw new HttpError(400, 'VOICE_NOT_ALLOWED', 'Ese diseño no admite voz. Quita la voz o elige otro diseño.');
    }
    return { design: loaded.design, dir: loaded.dir };
  }

  async list(): Promise<Project[]> {
    return (await this.store()).list();
  }

  async get(id: string): Promise<Project> {
    return (await this.store()).read(id);
  }

  private parse<T>(schema: z.ZodType<T>, body: unknown): T {
    const input = schema.safeParse(body);
    if (input.success) return input.data;
    const field = input.error.issues[0]?.path.join('.') || 'datos';
    throw new HttpError(400, 'BAD_REQUEST', `Dato no válido: ${field}.`);
  }

  /** Valida contra el diseño lo que se va a generar, antes de gastar créditos. */
  private async designFor(
    project: Pick<Project, 'diseno' | 'producto' | 'serie' | 'voz'> & Partial<Pick<Project, 'duracionS' | 'transparente'>>,
    id?: string,
  ) {
    const voice = project.voz !== null;
    if (project.producto === 'video') {
      const found = await this.videoDesign(project.diseno, voice, id);
      if (project.transparente && (voice || voxelStyleOf(found.design))) {
        throw new HttpError(400, 'NO_ALPHA', 'El fondo transparente no admite voz ni diseños 3D de bloques.');
      }
      if ((project.duracionS ?? MIN_VIDEO_S) < MIN_VIDEO_S && !project.transparente && !isClipDesign(found.design) && !found.design.videoPropio) {
        throw new HttpError(400, 'BAD_REQUEST', `Con este diseño la duración mínima es de ${MIN_VIDEO_S} s.`);
      }
      return found;
    }
    const loaded = await this.loadFor(project.diseno, project.producto, id);
    if (!loaded?.design || loaded.dir === null) throw new HttpError(400, 'BAD_DESIGN', 'Ese diseño no existe o tiene errores.');
    const name = project.producto === 'historia' ? 'historias' : 'carruseles';
    const options = seriesOptions(loaded.design, project.producto);
    if (!options) throw new HttpError(400, 'BAD_DESIGN', `Ese diseño no admite ${name}.`);
    const { total, formato } = project.serie!;
    if (total < options.min || total > options.max) {
      throw new HttpError(400, 'BAD_PIECES', `Ese diseño admite entre ${options.min} y ${options.max} piezas en ${name}.`);
    }
    if (!options.formatos.includes(formato)) throw new HttpError(400, 'BAD_FORMAT', 'Ese diseño no admite ese tipo de pieza.');
    if (voice && (!options.voz || formato === 'imagen')) {
      throw new HttpError(400, 'VOICE_NOT_ALLOWED', 'Esas piezas no admiten voz.');
    }
    return { design: loaded.design, dir: loaded.dir };
  }

  async create(body: unknown): Promise<Project> {
    const producto = (body as { producto?: unknown } | null)?.producto ?? 'video';
    const base = { titulo: null, transparente: false, adjuntos: [], estado: 'borrador' as const, progreso: 0, error: null, cola: null, salidas: [], piezas: [], rehacer: null, libre: null, vista: [], aprobado: false, rehacerEscena: null, original: null, cara: 'auto' as const, revisarTexto: false, avisos: [] };
    if (producto === 'video') {
      const folder = (body as { diseno?: unknown } | null)?.diseno;
      if (typeof folder === 'string' && folder !== FREE_DESIGN && (await this.deps.library.load(folder))?.design?.videoPropio) {
        const data = this.parse(NewOwnVideo, body);
        await this.videoDesign(data.diseno, false);
        return (await this.store()).create({ ...base, ...data, producto: 'video', serie: null, voz: null, duracionS: 20, transparente: false });
      }
      const data = { ...this.parse(NewVideo, body), producto: 'video' as const, serie: null };
      await this.designFor(data);
      const { transparente } = data;
      return (await this.store()).create({ ...base, ...data, musica: data.musica && !transparente, transparente });
    }
    const { piezas, formato, numeracion, duracionS, ...input } = this.parse(NewSeries, body);
    const serie = { total: piezas, formato, numeracion: numeracion ?? input.producto === 'carrusel' };
    const { design } = await this.designFor({ ...input, serie });
    const options = seriesOptions(design, input.producto)!;
    return (await this.store()).create({
      ...input,
      serie: { ...serie, numeracion: numeracion ?? options.numeracion },
      duracionS: duracionS ?? options.duracionS,
      musica: input.musica && options.musica && formato !== 'imagen',
      subtitulos: input.subtitulos && input.voz !== null,
      ...base,
    });
  }

  /** «Diseño libre»: la IA propone el estilo una vez por proyecto; las repeticiones y los «rehacer» lo reutilizan. */
  private async proposeStyle(store: ProjectStore, project: Project, signal: AbortSignal): Promise<Project> {
    const dir = store.dir(project.id);
    if (safeDir(dir, FREE_FOLDER)) return project;
    const draft = await proposeDraft(
      { planner: this.deps.planner, key: () => this.requireKey('openai'), signal },
      { text: project.encargo, formato: FREE_FORMAT[project.producto], tipos: [...PRODUCT_TYPES] },
    );
    signal.throwIfAborted();
    const staged = await stage(dir, FREE_FOLDER, draft);
    await publish(staged, dir, FREE_FOLDER);
    const { fondo, texto, acento, acento2 } = draft.colores;
    return store.update(project.id, { libre: { nombre: draft.nombre, colores: [fondo, texto, acento, acento2], guardado: null } });
  }

  /** Guarda en la carpeta de diseños el estilo propuesto para un proyecto. */
  async saveFreeDesign(id: string, name: unknown): Promise<Project> {
    const label = typeof name === 'string' ? name.trim().slice(0, 100) : '';
    if (!label) throw new HttpError(400, 'BAD_REQUEST', 'Pon un nombre al diseño.');
    const store = await this.store();
    const project = store.read(id);
    const source = project.libre ? safeDir(store.dir(id), FREE_FOLDER) : null;
    if (!project.libre || !source) throw new HttpError(409, 'NO_FREE_DESIGN', 'Este proyecto todavía no tiene un diseño propuesto.');
    const root = await this.deps.library.designsRoot();
    const saved = project.libre.guardado;
    if (saved && (() => { try { return lstatSync(path.join(root, saved)).isDirectory(); } catch { return false; } })()) {
      throw new HttpError(409, 'ALREADY_SAVED', `Ya está guardado como «${saved}».`);
    }
    const folder = uniqueSlug(label, (candidate) => { try { lstatSync(path.join(root, candidate)); return true; } catch { return false; } });
    await copyDesign(source, root, folder, label);
    return store.update(id, { libre: { ...project.libre, guardado: folder } });
  }

  /** ¿Hay trabajos en cola o en marcha que usan este diseño? */
  async designInUse(folder: string): Promise<boolean> {
    return (await this.store()).list().some((p) => p.diseno === folder && (p.estado === 'en_cola' || isRunning(p)));
  }

  /** Rehace una sola pieza: guion nuevo solo de ella; las demás no se tocan. */
  async redo(id: string, n: number, body: unknown): Promise<Project> {
    const { instrucciones } = this.parse(RedoPiece, body ?? {});
    const project = (await this.store()).read(id);
    if (!project.piezas.some((p) => p.n === n)) throw new HttpError(404, 'NOT_FOUND', 'Esa pieza no existe.');
    return this.enqueue(id, ['completado', 'error', 'cancelado'], { rehacer: { n, instrucciones, planificado: false } });
  }

  /** Voxel: da por buenas las escenas y monta el vídeo. */
  approve(id: string): Promise<Project> {
    return this.enqueue(id, ['revision'], { aprobado: true });
  }

  /** Voxel: escribe de nuevo una sola escena y vuelve a enseñar su fotograma. */
  async redoScene(id: string, n: number, body: unknown): Promise<Project> {
    const { instrucciones } = this.parse(RedoPiece, body ?? {});
    const project = (await this.store()).read(id);
    if (!project.vista.some((v) => v.n === n)) throw new HttpError(404, 'NOT_FOUND', 'Esa escena no existe.');
    return this.enqueue(id, ['revision', 'completado', 'error', 'cancelado'], { aprobado: false, rehacerEscena: { n, instrucciones, planificado: false } });
  }

  async scenePreview(id: string, n: number): Promise<{ root: string; file: string }> {
    const store = await this.store();
    const file = store.read(id).vista.find((v) => v.n === n)?.file;
    const root = path.join(store.dir(id), PREVIEW_DIR);
    if (!file || !safeDir(store.dir(id), PREVIEW_DIR) || !safeFile(root, file)) throw new HttpError(404, 'NOT_FOUND', 'Esa vista previa no existe.');
    return { root, file };
  }

  /** Fichero de una pieza ya hecha. */
  async piece(id: string, n: number): Promise<{ root: string; file: string; name: string }> {
    const store = await this.store();
    const name = store.read(id).piezas.find((p) => p.n === n)?.salida;
    const root = path.join(store.dir(id), 'salidas');
    if (!name || !safeFile(root, name)) throw new HttpError(404, 'NOT_FOUND', 'Esa pieza no está hecha.');
    return { root, file: name, name: `${id}-${name}` };
  }

  /** Todas las piezas hechas, con nombres ordenados para publicarlas. */
  async allPieces(id: string): Promise<{ name: string; files: { name: string; path: string }[] }> {
    const store = await this.store();
    const project = store.read(id);
    const root = path.join(store.dir(id), 'salidas');
    const files = project.piezas.flatMap((p) => {
      const file = p.salida && safeFile(root, p.salida);
      return file ? [{ name: `${String(p.n).padStart(2, '0')}${path.extname(file)}`, path: file }] : [];
    });
    if (!files.length) throw new HttpError(404, 'NOT_FOUND', 'Este proyecto no tiene piezas hechas.');
    return { name: `${id}-${project.producto}.zip`, files };
  }

  async attach(id: string, name: unknown, body: Readable): Promise<Project> {
    return addAttachment(await this.store(), id, name, body);
  }

  /** El vídeo propio de un borrador: se comprueba al subirlo. */
  async source(id: string, name: unknown, body: Readable): Promise<Project> {
    const store = await this.store();
    const project = store.read(id);
    if (project.producto !== 'video' || !(await this.deps.library.load(project.diseno))?.design?.videoPropio) {
      throw new HttpError(400, 'BAD_DESIGN', 'Ese diseño no usa un vídeo tuyo.');
    }
    return addSource(store, this.deps.media, id, name, body);
  }

  async transcript(id: string) {
    const store = await this.store();
    const words = readWords(store.dir(id));
    if (!words) throw new HttpError(404, 'NOT_FOUND', 'Este proyecto todavía no tiene transcripción.');
    return { frases: phrases(words) };
  }

  /** Guarda la transcripción corregida y monta el vídeo con ella. Los gráficos ya decididos se conservan. */
  async correct(id: string, body: unknown): Promise<Project> {
    const { frases } = this.parse(Corrections, body);
    const store = await this.store();
    const project = store.read(id);
    const from: Project['estado'][] = ['revision', 'completado', 'error', 'cancelado'];
    if (!from.includes(project.estado)) throw new HttpError(409, 'BAD_STATE', 'Ahora no se puede cambiar la transcripción.');
    const dir = store.dir(id);
    const words = readWords(dir);
    const next = words && applyCorrections(words, frases);
    if (!next) throw new HttpError(409, 'CHANGED', 'La transcripción ha cambiado. Recarga la página.');
    if (next.length < 3) throw new HttpError(400, 'BAD_REQUEST', 'No puedes dejar la transcripción vacía.');
    writeWords(dir, next);
    return this.enqueue(id, from, { aprobado: true });
  }

  /** Solo borradores: nada generado ni pagado que perder. */
  async removeDraft(id: string): Promise<void> {
    const store = await this.store();
    if (store.read(id).estado !== 'borrador') throw new HttpError(409, 'BAD_STATE', 'Solo se pueden borrar borradores.');
    store.remove(id);
  }

  private async enqueue(id: string, from: Project['estado'][], patch: Partial<Project> = {}): Promise<Project> {
    const store = await this.store();
    const project = store.read(id);
    this.requireKey('openai');
    if (project.voz) this.requireKey('elevenlabs');
    const { design } = await this.designFor(project, id);
    if (design.videoPropio && project.producto === 'video' && !project.original) {
      throw new HttpError(409, 'NO_SOURCE', 'Sube primero tu vídeo.');
    }
    // Se vuelve a leer: entre las esperas puede haber cambiado.
    if (!from.includes(store.read(id).estado)) throw new HttpError(409, 'BAD_STATE', 'El proyecto no está en un estado que lo permita.');
    const queued = store.update(id, {
      ...patch,
      estado: 'en_cola',
      progreso: 0,
      error: null,
      cola: { equipo: this.instance(), desde: new Date().toISOString(), interrupciones: 0 },
    });
    this.pump();
    return queued;
  }

  generate(id: string) {
    return this.enqueue(id, ['borrador']);
  }

  retry(id: string) {
    return this.enqueue(id, ['error', 'cancelado']);
  }

  async cancel(id: string): Promise<Project> {
    const store = await this.store();
    const project = store.read(id);
    if (project.estado !== 'en_cola' && !isRunning(project)) {
      throw new HttpError(409, 'BAD_STATE', 'El proyecto no se está generando.');
    }
    // Cancelar un «rehacer» no estropea una serie que ya estaba entera: se queda como estaba.
    const whole = project.rehacer !== null && project.piezas.every((p) => p.salida !== null);
    // Cancelar el cambio de una escena deja la revisión como estaba.
    if (project.rehacerEscena && !project.rehacerEscena.planificado && project.vista.length) {
      const back = store.update(id, { estado: 'revision', progreso: 1, rehacerEscena: null, cola: null });
      if (this.current?.id === id && this.current.root === store.root) this.current.abort.abort();
      return back;
    }
    const cancelled = store.update(id, whole ? { estado: 'completado', progreso: 1, rehacer: null, cola: null } : { estado: 'cancelado', cola: null });
    if (this.current?.id === id && this.current.root === store.root) this.current.abort.abort();
    return cancelled;
  }

  async video(id: string, format?: unknown): Promise<{ root: string; file: string; name: string }> {
    const store = await this.store();
    const { salidas } = store.read(id);
    const name = format === 'mov' ? salidas.findLast((f) => f.endsWith('.mov')) : salidas.at(-1);
    const root = path.join(store.dir(id), 'salidas');
    if (!name || !safeFile(root, name)) throw new HttpError(404, 'NOT_FOUND', 'Este proyecto no tiene vídeo.');
    return { root, file: name, name: `${id}-${name}` };
  }

  /** Reanuda lo pendiente. Se llama cuando el puerto ya es nuestro (una sola instancia). */
  start(): void {
    this.started = true;
    this.pump();
  }

  /** Síncrono: lo usa la señal de cierre, porque Remotion puede terminar el proceso antes de que acabe `shutdown`. */
  markInterrupted(): void {
    this.started = false;
    const current = this.current;
    if (!current) return;
    try {
      new ProjectStore(current.root).update(current.id, { estado: 'en_cola', progreso: 0 });
    } catch {
      // se reanudará igualmente como interrumpido
    }
  }

  /** Corta el trabajo en curso sin darlo por cancelado: se reanuda en el próximo arranque. */
  async shutdown(): Promise<void> {
    this.started = false;
    this.current?.abort.abort('shutdown');
    await this.work;
  }

  /** Promesa que se cumple cuando la cola queda parada (para las pruebas). */
  async idle(): Promise<void> {
    while (this.work) await this.work;
  }

  pump(): void {
    if (!this.started) return;
    if (this.work) {
      this.again = true;
      return;
    }
    this.again = false;
    this.work = this.drain()
      .catch((error: unknown) => {
        // Carpeta sin elegir o no disponible: se reintentará en el siguiente cambio.
        if (!(error instanceof HttpError)) console.error('Error en la cola:', error instanceof Error ? error.message : 'desconocido');
      })
      .finally(() => {
        this.work = null;
        if (this.again) this.pump();
      });
  }

  private next(store: ProjectStore): Project | null {
    const me = this.instance();
    const mine = store.list().filter((p) => p.cola?.equipo === me && (p.estado === 'en_cola' || isRunning(p)));
    // Con la cola parada, un estado «en marcha» es un trabajo que se interrumpió.
    for (const p of mine.filter(isRunning)) {
      const interrupciones = p.cola!.interrupciones + 1;
      const failed = interrupciones >= MAX_INTERRUPTIONS;
      Object.assign(
        p,
        store.update(p.id, {
          estado: failed ? 'error' : 'en_cola',
          progreso: 0,
          error: failed ? 'La generación se ha interrumpido varias veces.' : null,
          cola: { ...p.cola!, interrupciones },
        }),
      );
    }
    return mine.filter((p) => p.estado === 'en_cola').sort((a, b) => a.cola!.desde.localeCompare(b.cola!.desde))[0] ?? null;
  }

  private async drain(): Promise<void> {
    while (this.started) {
      const store = await this.store();
      // Pudo cerrarse mientras se esperaba: no arrancar un trabajo que nadie abortaría.
      if (!this.started) return;
      const project = this.next(store);
      if (!project) return;
      await this.run(store, project.id);
    }
  }

  private async run(store: ProjectStore, id: string): Promise<void> {
    const abort = new AbortController();
    this.current = { id, root: store.root, abort };
    const report = (patch: Partial<Project>) => {
      abort.signal.throwIfAborted();
      store.update(id, patch);
    };
    try {
      let project = store.read(id);
      report({ estado: project.original ? 'transcribiendo' : 'planificando', progreso: 0.02 });
      if (project.diseno === FREE_DESIGN) project = await this.proposeStyle(store, project, abort.signal);
      const job: Job = {
        planner: this.deps.planner,
        voice: this.deps.voice,
        renderer: this.deps.renderer,
        store,
        id,
        design: await this.designFor(project, id),
        key: (provider) => this.requireKey(provider),
        signal: abort.signal,
        report,
      };
      if (project.producto === 'video') {
        const files = job.design.design.videoPropio
          ? await generatePropio({ ...job, media: this.deps.media, transcriber: this.deps.transcriber })
          : await generate(job);
        if (files === null) report({ estado: 'revision', progreso: 1, cola: null });
        else report({ estado: 'completado', progreso: 1, cola: null, salidas: [...store.read(id).salidas, ...files] });
      } else {
        await generateSeries(job);
        report({ estado: 'completado', progreso: 1, cola: null });
      }
    } catch (error) {
      if (abort.signal.aborted) {
        // Cancelado: el estado ya está escrito. Cierre de la app: vuelve a la cola sin penalizar.
        if (abort.signal.reason === 'shutdown') store.update(id, { estado: 'en_cola', progreso: 0 });
        return;
      }
      const known = error instanceof PipelineError || error instanceof HttpError;
      if (!known) console.error('Error al generar:', error instanceof Error ? error.message.slice(0, 300) : 'desconocido');
      const message = known ? error.message : 'Algo ha fallado. Vuelve a intentarlo';
      // Si falla el cambio de una escena, se descarta y las ya revisadas siguen disponibles para montar.
      const current = store.read(id);
      if (current.rehacerEscena && !current.rehacerEscena.planificado && current.vista.length) {
        store.update(id, { estado: 'revision', progreso: 1, cola: null, rehacerEscena: null, error: `No se ha podido rehacer la escena ${current.rehacerEscena.n}: ${message}` });
        return;
      }
      store.update(id, { estado: 'error', cola: null, error: message });
    } finally {
      this.current = null;
    }
  }
}
