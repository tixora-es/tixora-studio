import path from 'node:path';
import { readJson, writePrivateFile } from './files.js';

export interface AppConfig {
  port?: number;
  designsDir?: string;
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
    return config;
  }

  update(patch: AppConfig): void {
    writePrivateFile(this.file, `${JSON.stringify({ ...this.read(), ...patch }, null, 2)}\n`);
  }
}
