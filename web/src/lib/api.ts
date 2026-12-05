// Único punto de acceso HTTP: añade el token de sesión.
import type { ApiError, DesignList, DesignSummary, FolderListing, Provider, Settings } from '../../../server/src/api-types';

export class RequestError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

const token = () => document.querySelector<HTMLMetaElement>('meta[name="studio-token"]')?.content ?? '';

async function send(method: string, url: string, body?: unknown): Promise<Response> {
  try {
    return await fetch(url, {
      method,
      headers: { 'x-studio-token': token(), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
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

/** <img src> no puede enviar el token: las imágenes se descargan aquí. */
async function blob(url: string): Promise<Blob> {
  const res = await send('GET', url);
  if (!res.ok) throw new RequestError('NOT_FOUND', 'Imagen no disponible.');
  return res.blob();
}

export const api = {
  designs: () => request<DesignList>('GET', '/api/designs'),
  designImage: (folder: string, path: string) =>
    blob(`/api/designs/${encodeURIComponent(folder)}/image?path=${encodeURIComponent(path)}`),
  settings: () => request<Settings>('GET', '/api/settings'),
  saveKey: (provider: Provider, key: string) => request<Settings>('PUT', `/api/settings/keys/${provider}`, { key }),
  deleteKey: (provider: Provider) => request<Settings>('DELETE', `/api/settings/keys/${provider}`),
  saveDesignsDir: (path: string, create = false) => request<Settings>('PUT', '/api/settings/designs-dir', { path, create }),
  folders: (path: string) => request<FolderListing>('GET', `/api/folders?path=${encodeURIComponent(path)}`),
};
export type { DesignList, DesignSummary, FolderListing, Provider, Settings };
