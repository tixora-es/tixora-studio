// Contrato de la API, compartido con la web (solo tipos).
import type { SeriesOptions } from './video/product.js';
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
  /** Escenas 3D: sin tarjeta gráfica o con ella. */
  graficos: 'software' | 'gpu';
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

export type { SeriesOptions };
export type Product = 'video' | 'historia' | 'carrusel';
export type PieceKind = 'imagen' | 'animacion';

export interface PieceView {
  n: number;
  tipo: PieceKind;
  rol: 'portada' | 'intermedia' | 'cierre' | null;
  salida: string | null;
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
    video?: {
      voz: boolean;
      musica: boolean;
      /** Duración mínima en segundos (los clips sueltos pueden ser más cortos). */
      minS?: number;
      /** Admite salida con fondo transparente. */
      alfa?: boolean;
      /** Vídeo de fondo opcional que el usuario puede poner en la carpeta del diseño. */
      fondo?: { fichero: string; presente: boolean };
      /** Capa que se monta sobre un vídeo de fondo que ahora falta: no se propone por defecto. */
      superposicion?: boolean;
      /** Gráficos sobre un vídeo del usuario: pide el vídeo y no usa voz generada. */
      propio?: boolean;
    };
    /** Historias y carruseles que admite, con sus límites. */
    series?: Partial<Record<'historia' | 'carrusel', SeriesOptions>>;
  };
}

/** Subcarpeta con diseños cuando la carpeta elegida no tiene ninguno propio. */
export interface NestedDesigns {
  nombre: string;
  ruta: string;
  total: number;
  /** La app ya está leyendo los diseños de aquí. */
  enUso: boolean;
}

export interface DesignList {
  designs: DesignSummary[];
  subcarpetas?: NestedDesigns[];
  /** La carpeta elegida ya tiene proyectos: al cambiar de carpeta dejan de verse. */
  hayProyectos?: boolean;
  /** «Diseño libre»: sin carpeta; la IA propone el estilo al generar. */
  libre: DesignSummary;
}

export type ProjectState =
  | 'borrador' | 'en_cola' | 'transcribiendo' | 'planificando' | 'voz' | 'renderizando' | 'revision' | 'completado' | 'error' | 'cancelado';

/** Lo que la web usa de un proyecto. */
export interface ProjectView {
  id: string;
  creado: string;
  titulo: string | null;
  encargo: string;
  diseno: string;
  producto: Product;
  serie: { total: number; formato: PieceKind | 'mixto'; numeracion: boolean } | null;
  piezas: PieceView[];
  rehacer: { n: number } | null;
  duracionS: number;
  voz: { id: string } | null;
  musica: boolean;
  subtitulos: boolean;
  adjuntos: { file: string; name: string; type: 'imagen' | 'video' | 'texto'; size: number }[];
  estado: ProjectState;
  progreso: number;
  error: string | null;
  salidas: string[];
  transparente?: boolean;
  /** Vídeo propio: el subido por el usuario. */
  original?: { name: string; duracionS: number } | null;
  /** Cosas del vídeo que conviene saber; no impiden montarlo. */
  avisos?: string[];
  cara?: 'auto' | 'arriba' | 'centro';
  revisarTexto?: boolean;
  /** Voxel: fotogramas para revisar antes del render. */
  vista: { n: number; file: string }[];
  /** Solo con «diseño libre»: el estilo propuesto (cuando ya existe) y la carpeta donde se guardó, si se guardó. */
  libre: { nombre: string; colores: string[]; guardado: string | null } | null;
}

export interface ProjectList {
  projects: ProjectView[];
}

export interface Transcript {
  frases: { texto: string; inicio: number; fin: number }[];
}

export interface VoiceCheck {
  id: string;
  nombre: string | null;
  aviso: string | null;
}

export interface VoiceList {
  voices: { id: string; nombre: string }[];
}
