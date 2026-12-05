import path from 'node:path';
import { readJson, writePrivateFile } from './files.js';

export interface AppConfig {
  port?: number;
  designsDir?: string;
  /** Identifica este equipo en la cola (la carpeta puede estar sincronizada entre varios). */
  instanceId?: string;
  /** Modelo de OpenAI; opcional. */
  openaiModel?: string;
  /** Con qué se dibujan las escenas 3D: sin tarjeta gráfica (por defecto) o con ella. */
  graficos?: 'software' | 'gpu';
}

/** Configuración no secreta (`config.json`). */
export class ConfigStore {
  private readonly file: string;

  constructor(readonly dir: string) {
    this.file = path.join(dir, 'config.json');
  }

  read(): AppConfig {
    const raw = readJson(this.file) ?? {};
    const config: AppConfig = {};
    if (Number.isInteger(raw.port) && (raw.port as number) >= 1024 && (raw.port as number) <= 65535) {
      config.port = raw.port as number;
    }
    if (typeof raw.designsDir === 'string' && raw.designsDir) config.designsDir = raw.designsDir;
    if (typeof raw.instanceId === 'string' && raw.instanceId) config.instanceId = raw.instanceId;
    if (typeof raw.openaiModel === 'string' && /^[\w.:-]{1,80}$/.test(raw.openaiModel)) config.openaiModel = raw.openaiModel;
    if (raw.graficos === 'software' || raw.graficos === 'gpu') config.graficos = raw.graficos;
    return config;
  }

  update(patch: AppConfig): void {
    writePrivateFile(this.file, `${JSON.stringify({ ...this.read(), ...patch }, null, 2)}\n`);
  }
}
