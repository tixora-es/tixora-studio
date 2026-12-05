import { PipelineError } from './types.js';

export interface HttpOptions {
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
}

/** JSON de un proveedor, con reintentos en 429/5xx/red. `signal` cancela de inmediato. */
export async function providerJson(
  name: string,
  url: string,
  init: RequestInit & { signal?: AbortSignal | null },
  { fetch: doFetch = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), timeoutMs = 180_000 }: HttpOptions,
  retries = 2,
): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    init.signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(timeoutMs);
    let status = 0;
    try {
      const res = await doFetch(url, { ...init, signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout });
      if (res.ok) return await res.json();
      status = res.status;
    } catch (error) {
      if (init.signal?.aborted) throw error;
    }
    const retryable = status === 0 || status === 429 || status >= 500;
    if (retryable && attempt < retries) {
      await sleep(1000 * 2 ** attempt);
      continue;
    }
    if (status === 401 || status === 403) throw new PipelineError(`${name} ha rechazado la clave. Revísala en Ajustes.`);
    if (status === 429) throw new PipelineError(`${name}: límite de uso o saldo agotado. Inténtalo más tarde.`);
    if (status === 0) throw new PipelineError(`No se ha podido conectar con ${name}.`);
    throw new PipelineError(`${name} ha devuelto un error (${status}).`);
  }
}
