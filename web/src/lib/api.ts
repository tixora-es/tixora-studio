// Único punto de acceso HTTP: añade el token de sesión.
import type { Draft } from '../../../server/src/design-draft';
import type {
  ApiError, DesignList, DesignSummary, FolderListing, ProjectList, ProjectState, ProjectView, Provider, SavedKey, Settings, Transcript, VoiceCheck, VoiceList,
} from '../../../server/src/api-types';

export class RequestError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

const token = () => document.querySelector<HTMLMetaElement>('meta[name="studio-token"]')?.content ?? '';

async function send(method: string, url: string, body?: unknown): Promise<Response> {
  const file = body instanceof Blob;
  const type = body === undefined ? undefined : file ? 'application/octet-stream' : 'application/json';
  try {
    return await fetch(url, {
      method,
      headers: { 'x-studio-token': token(), ...(type ? { 'content-type': type } : {}) },
      body: body === undefined ? undefined : file ? body : JSON.stringify(body),
    });
  } catch {
    throw new RequestError('OFFLINE', 'No se puede conectar. Comprueba que Tixora Studio sigue abierto.');
  }
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await send(method, url, body);
  const data = (await res.json().catch(() => null)) as unknown;
  if (!res.ok || data === null) {
    const error = (data as ApiError | null)?.error;
    throw new RequestError(error?.code ?? 'UNKNOWN', error?.message ?? 'Algo ha fallado.');
  }
  return data as T;
}

/** <img src> y <video src> no pueden enviar el token: los ficheros se descargan aquí. */
async function blob(url: string, missing: string): Promise<Blob> {
  const res = await send('GET', url);
  if (!res.ok) {
    const error = ((await res.json().catch(() => null)) as ApiError | null)?.error;
    throw new RequestError(error?.code ?? 'NOT_FOUND', error?.message ?? missing);
  }
  return res.blob();
}

async function postBlob(url: string, body: unknown, missing: string): Promise<Blob> {
  const res = await send('POST', url, body);
  if (!res.ok) {
    const error = ((await res.json().catch(() => null)) as ApiError | null)?.error;
    throw new RequestError(error?.code ?? 'UNKNOWN', error?.message ?? missing);
  }
  return res.blob();
}

const design = (folder: string) => `/api/designs/${encodeURIComponent(folder)}`;
const project = (id: string) => `/api/projects/${encodeURIComponent(id)}`;

export interface NewProject {
  producto?: 'historia' | 'carrusel';
  piezas?: number;
  formato?: 'imagen' | 'animacion' | 'mixto';
  numeracion?: boolean;
  encargo: string;
  diseno: string;
  /** Los vídeos propios no la piden: sale del vídeo subido. */
  duracionS?: number;
  cara?: 'auto' | 'arriba' | 'centro';
  revisarTexto?: boolean;
  voz: { id: string } | null;
  musica: boolean;
  subtitulos: boolean;
  transparente?: boolean;
}

export const api = {
  voices: () => request<VoiceList>('GET', '/api/voices'),
  checkVoice: (id: string) => request<VoiceCheck>('GET', `/api/voices/${encodeURIComponent(id)}`),
  projects: () => request<ProjectList>('GET', '/api/projects'),
  project: (id: string) => request<ProjectView>('GET', project(id)),
  createProject: (data: NewProject) => request<ProjectView>('POST', '/api/projects', data),
  attach: (id: string, file: File) =>
    request<ProjectView>('PUT', `${project(id)}/attachments?name=${encodeURIComponent(file.name)}`, file),
  source: (id: string, file: File) =>
    request<ProjectView>('PUT', `${project(id)}/source?name=${encodeURIComponent(file.name)}`, file),
  transcript: (id: string) => request<Transcript>('GET', `${project(id)}/transcript`),
  correct: (id: string, frases: string[]) => request<ProjectView>('PUT', `${project(id)}/transcript`, { frases }),
  removeDraft: (id: string) => request<{ ok: true }>('DELETE', project(id)),
  generate: (id: string) => request<ProjectView>('POST', `${project(id)}/generate`),
  cancel: (id: string) => request<ProjectView>('POST', `${project(id)}/cancel`),
  retry: (id: string) => request<ProjectView>('POST', `${project(id)}/retry`),
  video: (id: string) => blob(`${project(id)}/video`, 'Vídeo no disponible.'),
  videoMov: (id: string) => blob(`${project(id)}/video?formato=mov`, 'Vídeo no disponible.'),
  pieceFile: (id: string, n: number) => blob(`${project(id)}/pieces/${n}/file`, 'Pieza no disponible.'),
  redoPiece: (id: string, n: number, instrucciones: string) =>
    request<ProjectView>('POST', `${project(id)}/pieces/${n}/redo`, { instrucciones }),
  zip: (id: string) => blob(`${project(id)}/zip`, 'Descarga no disponible.'),
  designs: () => request<DesignList>('GET', '/api/designs'),
  designDraft: (folder: string) => request<{ draft: Draft }>('GET', `${design(folder)}/draft`),
  createDesign: (draft: Draft) => request<DesignSummary>('POST', '/api/designs', { draft }),
  updateDesign: (folder: string, draft: Draft) => request<DesignSummary>('PUT', design(folder), { draft }),
  duplicateDesign: (folder: string) => request<DesignSummary>('POST', `${design(folder)}/duplicate`, {}),
  deleteDesign: (folder: string) => request<{ ok: true }>('DELETE', design(folder)),
  uploadDesignFile: (folder: string, kind: 'fuente' | 'logo' | 'musica', file: File) =>
    request<{ path: string }>('PUT', `${design(folder)}/files?kind=${kind}&name=${encodeURIComponent(file.name)}`, file),
  designAsset: (folder: string, path: string) => blob(`${design(folder)}/asset?path=${encodeURIComponent(path)}`, 'Fichero no disponible.'),
  suggestDesign: (descripcion: string) => request<{ draft: Draft }>('POST', '/api/designs/suggest', { descripcion }),
  previewDesign: (draft: Draft, escena: 'portada' | 'cierre', folder?: string) =>
    postBlob('/api/designs/preview', { draft, escena, folder }, 'No se ha podido preparar la vista previa.'),
  approve: (id: string) => request<ProjectView>('POST', `${project(id)}/approve`),
  redoScene: (id: string, n: number, instrucciones: string) =>
    request<ProjectView>('POST', `${project(id)}/scenes/${n}/redo`, { instrucciones }),
  scenePreview: (id: string, n: number) => blob(`${project(id)}/scenes/${n}/preview`, 'Vista previa no disponible.'),
  setGraphics: (graficos: 'software' | 'gpu') => request<Settings>('PUT', '/api/settings/graphics', { graficos }),
  saveFreeDesign: (id: string, nombre: string) => request<ProjectView>('POST', `${project(id)}/save-design`, { nombre }),
  designImage: (folder: string, path: string) =>
    blob(`/api/designs/${encodeURIComponent(folder)}/image?path=${encodeURIComponent(path)}`, 'Imagen no disponible.'),
  settings: () => request<Settings>('GET', '/api/settings'),
  saveKey: (provider: Provider, key: string) => request<SavedKey>('PUT', `/api/settings/keys/${provider}`, { key }),
  checkKey: (provider: Provider) => request<NonNullable<SavedKey['check']>>('GET', `/api/settings/keys/${provider}/check`),
  deleteKey: (provider: Provider) => request<Settings>('DELETE', `/api/settings/keys/${provider}`),
  saveDesignsDir: (path: string, create = false) => request<Settings>('PUT', '/api/settings/designs-dir', { path, create }),
  folders: (path: string) => request<FolderListing>('GET', `/api/folders?path=${encodeURIComponent(path)}`),
};
export type { Draft, DesignList, DesignSummary, FolderListing, ProjectState, ProjectView, Provider, Settings };
