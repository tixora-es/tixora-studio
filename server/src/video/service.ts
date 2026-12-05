// Cola en proceso, persistida en cada proyecto.json: un render a la vez, el más antiguo primero.
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { z } from 'zod';
import type { ConfigStore } from '../config-store.js';
import { HttpError } from '../http-error.js';
import type { DesignLibrary } from '../library.js';
import type { SecretStore } from '../secrets.js';
import { addAttachment } from './attachments.js';
import { VOICE_ID } from './elevenlabs.js';
import { generate, type Providers } from './generate.js';
import { ProjectStore, RUNNING, safeFile, type Project } from './store.js';
import { PipelineError, type Voice } from './types.js';

/** Tras estas interrupciones bruscas seguidas se da por fallido (evita un bucle de caídas). */
const MAX_INTERRUPTIONS = 3;

export const NewProject = z.object({
  encargo: z.string().trim().min(5).max(4000),
  diseno: z.string().min(1).max(64),
  duracionS: z.number().int().min(8).max(60).default(20),
  voz: z.object({ id: z.string().regex(VOICE_ID) }).nullable().default(null),
  musica: z.boolean().default(true),
  subtitulos: z.boolean().default(true),
});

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

  private async videoDesign(folder: string, voice: boolean) {
    const loaded = await this.deps.library.load(folder);
    if (!loaded?.design || !loaded.dir) throw new HttpError(400, 'BAD_DESIGN', 'Ese diseño no existe o tiene errores.');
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

  async create(body: unknown): Promise<Project> {
    const input = NewProject.safeParse(body);
    if (!input.success) {
      const field = input.error.issues[0]?.path.join('.') || 'datos';
      throw new HttpError(400, 'BAD_REQUEST', `Dato no válido: ${field}.`);
    }
    await this.videoDesign(input.data.diseno, input.data.voz !== null);
    return (await this.store()).create({
      ...input.data,
      titulo: null,
      adjuntos: [],
      estado: 'borrador',
      progreso: 0,
      error: null,
      cola: null,
      salidas: [],
    });
  }

  async attach(id: string, name: unknown, body: Readable): Promise<Project> {
    return addAttachment(await this.store(), id, name, body);
  }

  /** Solo borradores: nada generado ni pagado que perder. */
  async removeDraft(id: string): Promise<void> {
    const store = await this.store();
    if (store.read(id).estado !== 'borrador') throw new HttpError(409, 'BAD_STATE', 'Solo se pueden borrar borradores.');
    store.remove(id);
  }

  private async enqueue(id: string, from: Project['estado'][]): Promise<Project> {
    const store = await this.store();
    const project = store.read(id);
    this.requireKey('openai');
    if (project.voz) this.requireKey('elevenlabs');
    await this.videoDesign(project.diseno, project.voz !== null);
    // Se vuelve a leer: entre las esperas puede haber cambiado.
    if (!from.includes(store.read(id).estado)) throw new HttpError(409, 'BAD_STATE', 'El proyecto no está en un estado que lo permita.');
    const queued = store.update(id, {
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
    const cancelled = store.update(id, { estado: 'cancelado', cola: null });
    if (this.current?.id === id && this.current.root === store.root) this.current.abort.abort();
    return cancelled;
  }

  async video(id: string): Promise<{ root: string; file: string; name: string }> {
    const store = await this.store();
    const name = store.read(id).salidas.at(-1);
    const root = path.join(store.dir(id), 'salidas');
    if (!name || !safeFile(root, name)) throw new HttpError(404, 'NOT_FOUND', 'Este proyecto no tiene vídeo.');
    return { root, file: name, name: `${id}-${name}` };
  }

  /** Reanuda lo pendiente. Se llama cuando el puerto ya es nuestro (una sola instancia). */
  start(): void {
    this.started = true;
    this.pump();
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
      const project = store.read(id);
      report({ estado: 'planificando', progreso: 0.02 });
      const output = await generate({
        planner: this.deps.planner,
        voice: this.deps.voice,
        renderer: this.deps.renderer,
        store,
        id,
        design: await this.videoDesign(project.diseno, project.voz !== null),
        key: (provider) => this.requireKey(provider),
        signal: abort.signal,
        report,
      });
      report({ estado: 'completado', progreso: 1, cola: null, salidas: [...store.read(id).salidas, output] });
    } catch (error) {
      if (abort.signal.aborted) {
        // Cancelado: el estado ya está escrito. Cierre de la app: vuelve a la cola sin penalizar.
        if (abort.signal.reason === 'shutdown') store.update(id, { estado: 'en_cola', progreso: 0 });
        return;
      }
      const known = error instanceof PipelineError || error instanceof HttpError;
      if (!known) console.error('Error al generar:', error instanceof Error ? error.message.slice(0, 300) : 'desconocido');
      store.update(id, { estado: 'error', cola: null, error: known ? error.message : 'Ha fallado la generación.' });
    } finally {
      this.current = null;
    }
  }
}
