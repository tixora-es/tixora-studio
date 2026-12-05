import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { KeyStatus, Provider } from './api-types.js';
import { readJson, writePrivateFile } from './files.js';
import { HttpError } from './http-error.js';

interface Sealed {
  iv: string;
  tag: string;
  data: string;
}

/** Claves de proveedores cifradas con AES-256-GCM en la carpeta de configuración del usuario. */
export class SecretStore {
  private readonly file: string;
  private readonly keyFile: string;

  constructor(dir: string) {
    this.file = path.join(dir, 'secrets.json');
    this.keyFile = path.join(dir, 'master.key');
  }

  private masterKey(): Buffer {
    if (existsSync(this.keyFile)) {
      const key = readFileSync(this.keyFile);
      if (key.length === 32) return key;
    }
    const key = randomBytes(32);
    writePrivateFile(this.keyFile, key);
    return key;
  }

  /** Solo para uso interno del servidor (llamadas a proveedores). Nunca devolverla en una respuesta. */
  get(provider: Provider): string | null {
    const sealed = (readJson(this.file) ?? {})[provider] as Sealed | undefined;
    if (!sealed) return null;
    try {
      const decipher = createDecipheriv('aes-256-gcm', this.masterKey(), Buffer.from(sealed.iv, 'base64'), {
        authTagLength: 16,
      });
      decipher.setAuthTag(Buffer.from(sealed.tag, 'base64'));
      // También limpia las claves que versiones anteriores guardaron con comillas o `NOMBRE=`.
      return cleanKey(
        Buffer.concat([decipher.update(Buffer.from(sealed.data, 'base64')), decipher.final()]).toString('utf8'),
      );
    } catch {
      // Clave maestra perdida o fichero alterado: se considera no configurada.
      return null;
    }
  }

  set(provider: Provider, value: unknown): void {
    const key = typeof value === 'string' ? cleanKey(value) : '';
    if (!/^[\x21-\x7e]{12,512}$/.test(key)) {
      throw new HttpError(400, 'INVALID_KEY', 'La clave debe tener entre 12 y 512 caracteres, sin espacios.');
    }
    const wrong = wrongProvider(provider, key);
    if (wrong) throw new HttpError(400, 'WRONG_PROVIDER_KEY', wrong);
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.masterKey(), iv);
    const data = Buffer.concat([cipher.update(key, 'utf8'), cipher.final()]);
    this.save(provider, {
      iv: iv.toString('base64'),
      tag: cipher.getAuthTag().toString('base64'),
      data: data.toString('base64'),
    });
  }

  delete(provider: Provider): void {
    this.save(provider, undefined);
  }

  status(provider: Provider): KeyStatus {
    const key = this.get(provider);
    return { configured: key !== null, masked: key === null ? null : mask(key) };
  }

  private save(provider: Provider, sealed: Sealed | undefined): void {
    const all = { ...(readJson(this.file) ?? {}), [provider]: sealed };
    writePrivateFile(this.file, `${JSON.stringify(all, null, 2)}\n`);
  }
}

/** Detecta la clave de un proveedor pegada en el campo del otro (`sk-` es de OpenAI, `sk_` de ElevenLabs). */
export function wrongProvider(provider: Provider, key: string): string | null {
  if (provider === 'elevenlabs' && key.startsWith('sk-')) {
    return 'Esa clave es de OpenAI (empieza por «sk-»). Las de ElevenLabs empiezan por «sk_».';
  }
  if (provider === 'openai' && key.startsWith('sk_')) {
    return 'Esa clave es de ElevenLabs (empieza por «sk_»). Las de OpenAI empiezan por «sk-».';
  }
  return null;
}

/** Quita lo que suele venir pegado: espacios, comillas y un prefijo `NOMBRE=` (de un .env o una terminal). */
export function cleanKey(value: string): string {
  let key = value;
  let previous: string;
  do {
    previous = key;
    key = key
      .trim()
      .replace(/;$/, '')
      .replace(/^(?:(?:export|set)\s+|\$env:)?(?:[A-Z][A-Z0-9_]*|[A-Za-z_-]*[Aa][Pp][Ii][_-]?[Kk][Ee][Yy])\s*=/, '')
      .replace(/^["'`“”‘’«»]+|["'`“”‘’«»]+$/g, '');
  } while (key !== previous);
  return key;
}

export function mask(key: string): string {
  return `••••••••${key.slice(-4)}`;
}
