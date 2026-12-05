import { bundle } from "@remotion/bundler";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ENGINE_ROOT } from "./browser";

const MARKER = ".bundle-complete";
const PREFIX = "bundle-";

const walk = (dir: string, out: string[] = []): string[] => {
  for (const name of readdirSync(dir).sort()) {
    const p = path.join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
};

/**
 * Hash del contenido que determina el bundle: todo `engine/src` (excepto `src/node`, que no entra en el bundle),
 * la versión de Remotion y la config. Cambia solo si cambia el código del compositor.
 */
export const engineSourceHash = (): string => {
  const h = createHash("sha256");
  const src = path.join(ENGINE_ROOT, "src");
  for (const f of walk(src)) {
    const rel = path.relative(src, f).split(path.sep).join("/");
    if (rel.startsWith("node/") || rel.startsWith("spec/miniaturas")) continue;
    h.update(rel).update("\0").update(readFileSync(f)).update("\0");
  }
  for (const extra of ["package.json"]) {
    const f = path.join(ENGINE_ROOT, extra);
    if (existsSync(f)) h.update(extra).update(readFileSync(f));
  }
  return h.digest("hex");
};

export interface BundleEngineOptions {
  /** Directorio base de la caché de bundles (defecto engine/.cache). Se crea `bundle-<hash>` dentro. */
  outDir?: string;
  /** Reconstruye aunque exista un bundle válido para el hash actual. */
  force?: boolean;
}

const inFlight = new Map<string, Promise<string>>();

/**
 * Empaqueta el engine UNA vez y lo reutiliza: el bundle se cachea en disco por hash del contenido de `engine/src`
 * y solo se reconstruye si cambia. Seguro entre procesos (construye en un directorio temporal y lo renombra).
 * Devuelve la ruta del bundle (`serveUrl` para @remotion/renderer).
 */
export const bundleEngine = (opts: BundleEngineOptions = {}): Promise<string> => {
  const base = path.resolve(opts.outDir ?? path.join(ENGINE_ROOT, ".cache"));
  const hash = engineSourceHash();
  const target = path.join(base, `${PREFIX}${hash.slice(0, 16)}`);
  if (!opts.force && existsSync(path.join(target, MARKER))) return Promise.resolve(target);
  const key = `${target}|${opts.force ? "f" : ""}`;
  const running = inFlight.get(key);
  if (running) return running;
  const p = (async () => {
    mkdirSync(base, { recursive: true });
    const tmp = path.join(base, `.tmp-${process.pid}-${Date.now()}`);
    try {
      await bundle({ entryPoint: path.join(ENGINE_ROOT, "src/index.ts"), outDir: tmp, webpackOverride: (c) => c });
      writeFileSync(path.join(tmp, MARKER), hash);
      if (existsSync(target)) rmSync(target, { recursive: true, force: true });
      try {
        renameSync(tmp, target);
      } catch (e) {
        // Otro proceso lo construyó a la vez: se usa el suyo.
        if (!existsSync(path.join(target, MARKER))) throw e;
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
    // Bundles de versiones anteriores (más de un día): limpieza.
    for (const name of readdirSync(base)) {
      const p2 = path.join(base, name);
      if (name.startsWith(PREFIX) && p2 !== target && Date.now() - statSync(p2).mtimeMs > 86_400_000) rmSync(p2, { recursive: true, force: true });
    }
    return target;
  })().finally(() => inFlight.delete(key));
  inFlight.set(key, p);
  return p;
};
