import { z } from "zod";

/**
 * Los ficheros de cada trabajo los sirve el worker con un servidor estático local
 * (http://127.0.0.1:<puerto>/...). El spec NUNCA puede apuntar a otro host.
 * Se rechaza: otros hosts/esquemas, file:, data:, credenciales, rutas con `..` (también codificadas), `\`.
 */
export const LOCAL_HOSTS = ["127.0.0.1", "localhost"] as const;

export const localUrlError = (value: string): string | null => {
  if (/[\u0000-\u001f\s]/.test(value)) return "la URL no puede contener espacios ni caracteres de control";
  if (value.includes("\\")) return "la URL no puede contener barras invertidas";
  let u: URL;
  try {
    u = new URL(value);
  } catch {
    return "no es una URL válida";
  }
  if (u.protocol !== "http:") return `esquema no permitido (${u.protocol}); solo http://127.0.0.1:<puerto>/... o http://localhost:<puerto>/...`;
  if (!(LOCAL_HOSTS as readonly string[]).includes(u.hostname)) return `host no permitido (${u.hostname}); solo 127.0.0.1 o localhost`;
  if (!u.port) return "falta el puerto del servidor estático local";
  if (u.username || u.password) return "la URL no puede llevar credenciales";
  // Se revisa la ruta cruda (new URL normaliza `/a/../b` y ocultaría el `..`), también codificada.
  const rawPath = value.replace(/^http:\/\/[^/?#]*/i, "").split(/[?#]/)[0];
  let decoded = rawPath;
  try {
    decoded = decodeURIComponent(decodeURIComponent(rawPath));
  } catch {
    return "ruta con codificación inválida";
  }
  if (decoded.split("/").some((s) => s === ".." || s === ".") || /(^|\/)\.\.(\/|$)/.test(decoded)) return "la ruta no puede contener `..`";
  if (decoded.includes("\\")) return "la ruta no puede contener barras invertidas";
  return null;
};

export const LocalUrl = z.string().superRefine((v, ctx) => {
  const err = localUrlError(v);
  if (err) ctx.addIssue({ code: "custom", message: err });
});

export const HexColor = z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, "color hexadecimal inválido (#rgb, #rrggbb o #rrggbbaa)");
