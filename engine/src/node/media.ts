// ffmpeg y ffprobe que trae Remotion: el usuario no tiene que instalar nada.
import { RenderInternals } from "@remotion/renderer";
import { spawn } from "node:child_process";
import path from "node:path";

export type Binario = "ffmpeg" | "ffprobe";

export const rutaBinario = (tipo: Binario): string => RenderInternals.getExecutablePath({ type: tipo, indent: false, logLevel: "error", binariesDirectory: null });

/** Ejecuta ffmpeg/ffprobe y devuelve su salida. `signal` lo mata; el error no incluye rutas del usuario. */
export const ejecutarBinario = (tipo: Binario, args: string[], signal?: AbortSignal): Promise<{ stdout: string; stderr: string }> =>
  new Promise((resolve, reject) => {
    const exe = rutaBinario(tipo);
    // Las bibliotecas van junto al ejecutable.
    const dir = path.dirname(exe);
    const child = spawn(exe, args, { cwd: dir, signal, windowsHide: true, env: { ...process.env, LD_LIBRARY_PATH: dir, DYLD_LIBRARY_PATH: dir } });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr = (stderr + d).slice(-4000)));
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve({ stdout, stderr }) : reject(new Error(`${tipo} terminó con código ${code}: ${stderr.slice(-600)}`))));
  });
