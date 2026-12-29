import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import { HttpError } from './http-error.js';

export const TOKEN_HEADER = 'x-studio-token';

export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

const SAFE_METHODS = new Set(['GET', 'HEAD']);

export function allowedHosts(port: number): string[] {
  return [`127.0.0.1:${port}`, `localhost:${port}`];
}

/**
 * Se aplica a TODAS las peticiones (web y API).
 * Host: corta DNS rebinding. Origin: corta CSRF; obligatorio en peticiones que modifican.
 */
export function hostAndOriginGuard(getPort: () => number): RequestHandler {
  return (req, res, next) => {
    res.set({
      'Content-Security-Policy':
        "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; " +
        "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Cross-Origin-Opener-Policy': 'same-origin',
    });
    const hosts = allowedHosts(getPort());
    if (!hosts.includes((req.headers.host ?? '').toLowerCase())) {
      return next(new HttpError(403, 'BAD_HOST', 'Host no permitido.'));
    }
    const origin = req.headers.origin;
    if (origin !== undefined && !hosts.some((h) => origin === `http://${h}`)) {
      return next(new HttpError(403, 'BAD_ORIGIN', 'Origen no permitido.'));
    }
    if (origin === undefined && !SAFE_METHODS.has(req.method)) {
      return next(new HttpError(403, 'BAD_ORIGIN', 'Falta la cabecera Origin.'));
    }
    next();
  };
}

/**
 * Se monta dentro del router de la API: toda ruta registrada después exige el token de sesión.
 * Una ruta que gaste créditos queda protegida aunque sea GET.
 */
export function tokenGuard(token: string): RequestHandler {
  const expected = Buffer.from(token);
  return (req, _res, next) => {
    const site = req.headers['sec-fetch-site'];
    if (site !== undefined && site !== 'same-origin' && site !== 'none') {
      return next(new HttpError(403, 'BAD_ORIGIN', 'Origen no permitido.'));
    }
    const given = Buffer.from(String(req.headers[TOKEN_HEADER] ?? ''));
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      return next(new HttpError(403, 'BAD_TOKEN', 'Tixora Studio se ha reiniciado. Recarga la página'));
    }
    next();
  };
}
