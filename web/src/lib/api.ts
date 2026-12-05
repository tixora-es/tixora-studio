// Único punto de acceso HTTP: añade el token de sesión.
import type { ApiError, FolderListing, Provider, Settings } from '../../../server/src/api-types';

export class RequestError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

const token = () => document.querySelector<HTMLMetaElement>('meta[name="studio-token"]')?.content ?? '';

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: { 'x-studio-token': token(), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new RequestError('OFFLINE', 'No se puede conectar. Comprueba que Tixora Studio sigue abierto.');
  }
  const data = (await res.json().catch(() => null)) as unknown;
  if (!res.ok || data === null) {
    const error = (data as ApiError | null)?.error;
    throw new RequestError(error?.code ?? 'UNKNOWN', error?.message ?? 'Algo ha fallado.');
  }
  return data as T;
}

export const api = {
  settings: () => request<Settings>('GET', '/api/settings'),
  saveKey: (provider: Provider, key: string) => request<Settings>('PUT', `/api/settings/keys/${provider}`, { key }),
  deleteKey: (provider: Provider) => request<Settings>('DELETE', `/api/settings/keys/${provider}`),
  saveDesignsDir: (path: string, create = false) => request<Settings>('PUT', '/api/settings/designs-dir', { path, create }),
  folders: (path: string) => request<FolderListing>('GET', `/api/folders?path=${encodeURIComponent(path)}`),
};
export type { FolderListing, Provider, Settings };
