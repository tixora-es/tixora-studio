import { existsSync } from "node:fs";
import path from "node:path";
import { ensureBrowser } from "@remotion/renderer";

/** Raíz del engine (válida tanto desde src/node como desde dist-node/node). */
export const ENGINE_ROOT = path.resolve(__dirname, "..", "..");

/** Navegador indicado a mano (argumento o REMOTION_BROWSER_EXECUTABLE); null = el que gestiona Remotion. */
export const resolveBrowserExecutable = (explicit?: string | null): string | null =>
  [explicit, process.env.REMOTION_BROWSER_EXECUTABLE].find((c): c is string => !!c && existsSync(c)) ?? null;

/** Descarga (si falta) el navegador de render para esta plataforma. Se guarda bajo node_modules del directorio de trabajo. */
export const downloadBrowser = async (): Promise<void> => {
  await ensureBrowser({ browserExecutable: resolveBrowserExecutable(), logLevel: "error" });
};
