// Operaciones del editor sobre la carpeta de diseños. Todo pasa por las mismas validaciones que la carga.
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Readable } from 'node:stream';
import type { DesignSummary } from './api-types.js';
import { loadDesign, parseDesignJson } from './design.js';
import { checkDraft, designToDraft, DraftSchema, uniqueSlug, type Draft } from './design-draft.js';
import { copyDesign, publish, removeDesign, rewrite, stage, uploadFile } from './design-write.js';
import { HttpError } from './http-error.js';
import { summaryOf, type DesignLibrary } from './library.js';
import { startAssetServer } from './video/assets.js';
import { proposeDraft } from './video/design-ai.js';
import { assembleSpec } from './video/assemble.js';
import { designAssetUrls } from './video/generate.js';
import { lstatSync } from 'node:fs';
import { PipelineError, type Planner, type Renderer } from './video/types.js';

export type PreviewScene = 'portada' | 'cierre';

const SCENES = {
  portada: {
    componente: 'titular',
    props: {
      etiqueta: 'MUESTRA',
      numero: '01',
      texto: 'Así se verá tu diseño en cada pieza',
      destacadas: ['tu diseño'],
      subtitulo: 'Colores, tipografías y formas',
    },
  },
  cierre: {
    componente: 'cierre_cta',
    props: { kicker: '¿Hablamos?', titular: 'Hablemos de tu idea', destacadas: ['tu idea'], boton: 'tuweb.com', pasos: ['Cuéntanos', 'Lo montamos', 'Lo publicas'], contacto: 'hola@tuweb.com' },
  },
} as const;

const exists = (file: string) => {
  try {
    lstatSync(file);
    return true;
  } catch {
    return false;
  }
};

export interface EditorDeps {
  library: DesignLibrary;
  planner: Planner;
  renderer: Renderer;
  key: () => string;
  inUse: (folder: string) => Promise<boolean>;
}

export class DesignEditor {
  private previewing = false;

  constructor(private readonly deps: EditorDeps) {}

  private parse(body: unknown): Draft {
    const parsed = DraftSchema.safeParse(body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new HttpError(400, 'BAD_REQUEST', `${issue?.path.join('.') || 'diseño'}: ${issue?.message ?? 'dato no válido'}.`);
    }
    return parsed.data;
  }

  private async summary(folder: string): Promise<DesignSummary> {
    const { root } = await this.deps.library.folderDir(folder);
    return summaryOf(await loadDesign(root, folder));
  }

  /** El borrador de un diseño existente, para editarlo. */
  async draft(folder: string): Promise<Draft> {
    const loaded = await this.deps.library.load(folder);
    if (!loaded) throw new HttpError(404, 'NOT_FOUND', 'Diseño no encontrado.');
    if (!loaded.design) throw new HttpError(400, 'BAD_DESIGN', 'Este diseño tiene errores y no se puede editar. Corrígelo a mano o bórralo.');
    return designToDraft(loaded.design);
  }

  async create(body: unknown): Promise<DesignSummary> {
    const draft = this.parse(body);
    const problems = checkDraft(draft);
    if (problems.length) throw new HttpError(400, 'BAD_DESIGN', problems.join(' · '));
    const root = await this.deps.library.designsRoot();
    const id = uniqueSlug(draft.nombre, (candidate) => exists(path.join(root, candidate)));
    await publish(await stage(root, id, draft), root, id);
    return this.summary(id);
  }

  async update(folder: string, body: unknown): Promise<DesignSummary> {
    const draft = this.parse(body);
    const loaded = await this.deps.library.load(folder);
    if (!loaded?.design || !loaded.dir) throw new HttpError(400, 'BAD_DESIGN', 'Este diseño no existe o tiene errores.');
    const problems = checkDraft(draft, false, designToDraft(loaded.design).tipografias);
    if (problems.length) throw new HttpError(400, 'BAD_DESIGN', problems.join(' · '));
    await rewrite(loaded.dir, loaded.design.id, draft);
    return this.summary(folder);
  }

  async duplicate(folder: string, name: unknown): Promise<DesignSummary> {
    const loaded = await this.deps.library.load(folder);
    if (!loaded?.design || !loaded.dir) throw new HttpError(400, 'BAD_DESIGN', 'Este diseño no existe o tiene errores.');
    const label = (typeof name === 'string' && name.trim() ? name.trim() : `${loaded.design.nombre} (copia)`).slice(0, 100);
    const root = await this.deps.library.designsRoot();
    const id = uniqueSlug(label, (candidate) => exists(path.join(root, candidate)));
    await copyDesign(loaded.dir, root, id, label);
    return this.summary(id);
  }

  async remove(folder: string): Promise<void> {
    const { root } = await this.deps.library.folderDir(folder);
    if (await this.deps.inUse(folder)) {
      throw new HttpError(409, 'IN_USE', 'Hay trabajos en cola o en marcha con este diseño. Espera a que terminen o cancélalos.');
    }
    await removeDesign(root, folder);
  }

  async upload(folder: string, kind: unknown, name: unknown, body: Readable): Promise<{ path: string }> {
    const { dir } = await this.deps.library.folderDir(folder);
    return { path: await uploadFile(dir, kind, name, body) };
  }

  /** Describir un estilo con palabras: la IA rellena un borrador que el usuario revisa antes de guardar. */
  async suggest(body: unknown, signal: AbortSignal): Promise<Draft> {
    const text = typeof (body as { descripcion?: unknown } | null)?.descripcion === 'string' ? (body as { descripcion: string }).descripcion.trim() : '';
    if (text.length < 5 || text.length > 2000) throw new HttpError(400, 'BAD_REQUEST', 'Describe el estilo con 5 a 2000 caracteres.');
    const key = this.deps.key();
    return proposeDraft({ planner: this.deps.planner, key: () => key, signal }, { text, formato: null, tipos: ['video', 'historia', 'carrusel'] });
  }

  /**
   * Imagen de cómo queda el borrador, renderizada por el motor. Si es un diseño existente (`folder`) se parte de sus
   * ficheros; nada se escribe en la carpeta de diseños.
   */
  async preview(body: unknown, signal: AbortSignal): Promise<Buffer> {
    const input = (body ?? {}) as { draft?: unknown; folder?: unknown; escena?: unknown };
    const draft = this.parse(input.draft);
    const scene = input.escena === 'cierre' ? 'cierre' : 'portada';
    const problems = checkDraft(draft);
    if (problems.length) throw new HttpError(400, 'BAD_DESIGN', problems.join(' · '));
    if (this.previewing) throw new HttpError(409, 'BUSY', 'Ya se está preparando una vista previa. Espera un momento.');
    this.previewing = true;
    const temp = await realpath(await mkdtemp(path.join(os.tmpdir(), 'studio-vista-')));
    try {
      let source: { source: string; existing: Awaited<ReturnType<typeof parseDesignJson>> } | undefined;
      let id = 'vista';
      if (typeof input.folder === 'string') {
        const loaded = await this.deps.library.load(input.folder);
        if (!loaded?.design || !loaded.dir) throw new HttpError(400, 'BAD_DESIGN', 'Ese diseño no existe o tiene errores.');
        id = loaded.design.id;
        source = { source: loaded.dir, existing: await parseDesignJson(loaded.dir) };
      }
      const staged = await stage(temp, id, draft, source);
      const design = { ...staged.design, formato: { ...staged.design.formato, escala: 0.5 } };
      const assets = await startAssetServer();
      try {
        const urls = await designAssetUrls(assets, { design, dir: staged.dir });
        const s = SCENES[scene];
        const spec = assembleSpec({
          plan: {
            titulo: 'Vista previa',
            escenas: [{ componente: s.componente, props: { ...s.props }, narracion: '', duracionS: 4, fondo: 'fondo', medios: [] }],
          },
          design,
          durationS: 6,
          voice: null,
          music: false,
          subtitles: false,
          media: [],
          asset: (relative) => urls.get(relative)!,
        });
        const out = path.join(temp, 'vista.png');
        try {
          await this.deps.renderer.still({ spec, frame: Math.floor(spec.formato.duracionFrames * 0.55), outputPath: out, signal });
        } catch (error) {
          if (signal.aborted || error instanceof PipelineError) throw error;
          throw new PipelineError('No se ha podido dibujar la vista previa. Inténtalo de nuevo.');
        }
        return await readFile(out);
      } finally {
        await assets.close();
      }
    } finally {
      this.previewing = false;
      await rm(temp, { recursive: true, force: true });
    }
  }
}
