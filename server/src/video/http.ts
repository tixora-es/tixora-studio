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
    let reason: ProviderReason = {};
    try {
      const res = await doFetch(url, { ...init, signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout });
      if (res.ok) return await res.json();
      status = res.status;
      reason = readReason(await res.json().catch(() => null));
    } catch (error) {
      if (init.signal?.aborted) throw error;
    }
    const quota = QUOTA.test(reason.code ?? '');
    const retryable = !quota && (status === 0 || status === 429 || status >= 500);
    if (retryable && attempt < retries) {
      await sleep(1000 * 2 ** attempt);
      continue;
    }
    throw new ProviderError(errorMessage(name, status, reason), status, reason);
  }
}

/** Lo único que se conserva del cuerpo de un error: identificadores, nunca texto libre (podría repetir la clave). */
export interface ProviderReason {
  code?: string;
  permission?: string;
  voiceBlocked?: boolean;
}

export class ProviderError extends PipelineError {
  constructor(
    message: string,
    readonly status: number,
    readonly reason: ProviderReason,
  ) {
    super(message);
  }
}

const QUOTA = /^(quota_exceeded|insufficient_quota|billing_hard_limit_reached)$/;
const IDENTIFIER = /^[a-z][a-z_]{2,59}$/;

/** ElevenLabs: `{detail:{status|code,message}}`; OpenAI: `{error:{code,type,message}}`. */
export function readReason(body: unknown): ProviderReason {
  const root = (body ?? {}) as { detail?: unknown; error?: unknown };
  const info = (root.detail ?? root.error ?? {}) as { status?: unknown; code?: unknown; type?: unknown; message?: unknown };
  const message = typeof info === 'string' ? info : typeof info.message === 'string' ? info.message.slice(0, 1000) : '';
  const codes = [info.status, info.code, info.type].filter((v): v is string => typeof v === 'string' && IDENTIFIER.test(v));
  // El más concreto gana sobre las familias genéricas (`invalid_request_error`, `authorization_error`…).
  const code = codes.find((c) => !c.endsWith('_error')) ?? codes[0];
  const permission =
    /missing the permission ([a-z_]{3,60})/i.exec(message)?.[1] ??
    /missing scopes?:\s*([a-z_]+(?:\.[a-z_]+)+)/i.exec(message)?.[1];
  const voiceBlocked = /library voices?|professional voice|voice.{0,60}(subscription|plan|tier)/i.test(message);
  return { ...(code ? { code } : {}), ...(permission ? { permission } : {}), ...(voiceBlocked ? { voiceBlocked } : {}) };
}

export function errorMessage(name: string, status: number, { code = '', permission, voiceBlocked }: ProviderReason): string {
  if (status === 0) return `No se ha podido conectar con ${name}.`;
  if (code === 'invalid_api_key') {
    return `${name} no reconoce la clave. Cópiala entera (o crea una nueva) y guárdala en Ajustes.`;
  }
  if (code === 'ip_not_allowed') return `${name} bloquea esta conexión. Quita la restricción de IP de la clave o desactiva la VPN`;
  if (permission === 'voices_read') {
    return `La clave de ${name} es válida, pero le falta el permiso «voices_read». En elevenlabs.io, edita la clave y activa Voices: Read.`;
  }
  if (permission || code === 'missing_permissions' || code === 'insufficient_permissions') {
    const which = permission ? ` el permiso «${permission}»` : ' algún permiso';
    return `La clave de ${name} es válida, pero le falta${which}. Actívalo en la configuración de la clave.`;
  }
  if (QUOTA.test(code)) return `${name}: no queda saldo o cuota en tu cuenta. Revisa tu plan y facturación.`;
  if (code === 'detected_unusual_activity') {
    return `${name} ha bloqueado el plan gratuito por actividad inusual (suele pasar con VPN o proxy). Desactívalos o usa un plan de pago.`;
  }
  if (voiceBlocked || code === 'voice_not_allowed' || code === 'can_not_use_instant_voice_cloning') {
    return `${name}: tu plan no permite usar esa voz por API. Elige otra voz o mejora el plan.`;
  }
  if (code === 'voice_not_found') return `${name}: la voz elegida no existe en tu cuenta. Elige otra.`;
  if (code === 'model_not_found') return `${name}: tu cuenta no tiene acceso al modelo configurado.`;
  const detail = code ? `, ${code}` : '';
  if (status === 402 || code === 'paid_plan_required') return `${name}: tu plan no incluye esta operación (${status}${detail}).`;
  if (status === 401) return `${name} ha rechazado la clave (401${detail}). Revísala en Ajustes.`;
  if (status === 403) return `${name} ha denegado el acceso (403${detail}). Revisa los permisos y el plan de tu cuenta.`;
  if (status === 429) return `${name}: demasiadas peticiones. Inténtalo más tarde.`;
  return `${name} ha devuelto un error (${status}${detail}).`;
}
