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

export interface DesignSummary {
  /** Nombre de la carpeta; identifica el diseño. */
  folder: string;
  ok: boolean;
  /** Motivos por los que no se puede usar. */
  errors: string[];
  /** Rutas relativas de las imágenes de muestra. */
  samples: string[];
  info?: {
    nombre: string;
    descripcion: string;
    ancho: number;
    alto: number;
    tipos: ('video' | 'historia' | 'carrusel')[];
    colores: string[];
  };
}

export interface DesignList {
  designs: DesignSummary[];
}
