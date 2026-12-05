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

/** Respuesta al guardar una clave: los ajustes y el resultado de probarla (sin gastar créditos). */
export interface SavedKey extends Settings {
  check: { ok: boolean; message: string | null };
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
    /** Opciones de vídeo que el diseño admite; ausente si no sirve para vídeos. */
    video?: { voz: boolean; musica: boolean };
  };
}

export interface DesignList {
  designs: DesignSummary[];
}

export type ProjectState =
  | 'borrador' | 'en_cola' | 'planificando' | 'voz' | 'renderizando' | 'completado' | 'error' | 'cancelado';

/** Lo que la web usa de un proyecto. */
export interface ProjectView {
  id: string;
  creado: string;
  titulo: string | null;
  encargo: string;
  diseno: string;
  duracionS: number;
  voz: { id: string } | null;
  musica: boolean;
  subtitulos: boolean;
  adjuntos: { file: string; name: string; type: 'imagen' | 'video' | 'texto'; size: number }[];
  estado: ProjectState;
  progreso: number;
  error: string | null;
  salidas: string[];
}

export interface ProjectList {
  projects: ProjectView[];
}

export interface VoiceList {
  voices: { id: string; nombre: string }[];
}
