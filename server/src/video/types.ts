// Proveedores del pipeline: se inyectan para poder probarlo sin red ni créditos.
import type { VideoSpec } from '@studio-local/engine/spec';

export interface Word {
  palabra: string;
  inicio: number;
  fin: number;
}

export interface PlanRequest {
  apiKey: string;
  system: string;
  user: string;
  /** Imágenes adjuntas como data URL. */
  images: string[];
  schema: Record<string, unknown>;
  signal: AbortSignal;
  /** Respuestas largas (escenas 3D). */
  maxTokens?: number;
}

export interface Planner {
  /** Devuelve el JSON del modelo sin validar. */
  plan(request: PlanRequest): Promise<unknown>;
  /** Comprueba la clave sin gastar créditos; lanza si el proveedor la rechaza. */
  check?(apiKey: string): Promise<void>;
}

export interface Voice {
  id: string;
  nombre: string;
}

export interface VoiceCheck {
  id: string;
  /** null si no se ha podido verificar. */
  nombre: string | null;
  /** Por qué no se ha verificado, o qué queda por comprobar. */
  aviso: string | null;
}

export interface VoiceProvider {
  /** Comprueba la clave sin gastar créditos; lanza si el proveedor la rechaza. */
  check?(apiKey: string): Promise<void>;
  list(apiKey: string, signal?: AbortSignal): Promise<Voice[]>;
  /** Comprueba un ID pegado a mano. Lanza `VoiceRejected` si no se puede usar. */
  lookup?(apiKey: string, voiceId: string, signal?: AbortSignal): Promise<VoiceCheck>;
  speak(request: { apiKey: string; voiceId: string; text: string; signal: AbortSignal }): Promise<{ audio: Buffer; words: Word[] }>;
}

export interface Renderer {
  render(request: { spec: VideoSpec; outputPath: string; signal: AbortSignal; onProgress: (p: number) => void }): Promise<void>;
  /** PNG de un fotograma (piezas de imagen). */
  still(request: { spec: VideoSpec; frame: number; outputPath: string; signal: AbortSignal }): Promise<void>;
}

/** Fallo con mensaje apto para el usuario: nunca incluye claves, cabeceras ni cuerpos de respuesta. */
export class PipelineError extends Error {}

export class NarrationTooLongError extends PipelineError {
  constructor(readonly seconds: number) {
    super('La locución supera los 60 segundos. Al reintentar se escribirá un guion más corto (gasta créditos de nuevo).');
  }
}
