// Contrato de la API, compartido con la web (solo tipos).
export const PROVIDERS = ['openai', 'elevenlabs'] as const;
export type Provider = (typeof PROVIDERS)[number];

export interface KeyStatus {
  configured: boolean;
  /** Enmascarada; la clave completa nunca sale del servidor. */
  masked: string | null;
}

export interface Settings {
  keys: Record<Provider, KeyStatus>;
  designsDir: string | null;
  /** false si la carpeta guardada ya no existe o no se puede escribir. */
  designsDirOk: boolean;
  configDir: string;
  ready: boolean;
}

export interface FolderListing {
  path: string;
  parent: string | null;
  folders: { name: string; path: string }[];
  roots: string[];
  truncated: boolean;
}

export interface ApiError {
  error: { code: string; message: string };
}
