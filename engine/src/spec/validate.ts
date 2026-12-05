import { z } from "zod";
import { COMPONENTES_META } from "./componentes";
import { ESCALA_RESOLUCION, VideoSpec, VideoSpecSchema } from "./schema";

const pathToString = (path: ReadonlyArray<PropertyKey>) =>
  path.reduce<string>((acc, p) => (typeof p === "number" ? `${acc}[${p}]` : `${acc}${acc ? "." : ""}${String(p)}`), "") || "(raíz)";

/** Errores legibles: «escenas[2].props.valor: expected number, received string». */
export const formatIssues = (issues: z.core.$ZodIssue[]): string[] => issues.map((i) => `${pathToString(i.path)}: ${i.message}`);

export type ValidateResult = { ok: true; spec: VideoSpec; errors: [] } | { ok: false; spec: null; errors: string[] };

export const validateSpec = (spec: unknown): ValidateResult => {
  const r = VideoSpecSchema.safeParse(spec);
  if (r.success) return { ok: true, spec: r.data, errors: [] };
  return { ok: false, spec: null, errors: formatIssues(r.error.issues) };
};

/** Lanza `Error` con todos los problemas (para el engine y el worker). */
export const parseSpecOrThrow = (spec: unknown): VideoSpec => {
  const r = validateSpec(spec);
  if (!r.ok) throw new Error(`VideoSpec inválido:\n - ${r.errors.join("\n - ")}`);
  return r.spec;
};

/** Valida las props de un componente contra su schema; devuelve props con valores por defecto aplicados. */
export const parsePropsDe = (componente: string, props: unknown) => {
  const meta = COMPONENTES_META[componente];
  if (!meta) return { ok: false as const, errors: [`componente «${componente}» no existe en el registro`] };
  const r = meta.propsSchema.safeParse(props);
  return r.success ? { ok: true as const, props: r.data as Record<string, unknown> } : { ok: false as const, errors: formatIssues(r.error.issues) };
};

/** Opciones de render derivadas del spec: el worker las pasa a `renderMedia`. */
export const opcionesRender = (spec: VideoSpec) => ({
  scale: spec.formato.escala,
  width: spec.formato.ancho,
  height: spec.formato.alto,
  fps: spec.formato.fps,
  durationInFrames: spec.formato.duracionFrames,
  /** transparente → ProRes 4444 con alfa en .mov, sin audio por defecto. */
  codec: spec.transparente ? ("prores" as const) : ("h264" as const),
  proResProfile: spec.transparente ? ("4444" as const) : undefined,
  pixelFormat: spec.transparente ? ("yuva444p10le" as const) : ("yuv420p" as const),
  imageFormat: spec.transparente ? ("png" as const) : ("jpeg" as const),
  /** Con fondo transparente no hay audio (el overlay se monta sobre otro vídeo). */
  muted: spec.transparente,
});

export const escalaDeResolucion = (r: keyof typeof ESCALA_RESOLUCION) => ESCALA_RESOLUCION[r];

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/**
 * Remotion exige dimensiones de salida ENTERAS (y h264/yuv420p, pares). Con `escala` 0.667 (720p), 1080×1920 daría 720,36×1280,64.
 * Devuelve la escala más cercana a `escala` con ancho y alto enteros y pares (720p → 2/3 exacto → 720×1280). Determinista.
 */
export const escalaEntera = (ancho: number, alto: number, escala: number): number => {
  const g = gcd(ancho, alto);
  const pasoW = ancho / g;
  const pasoH = alto / g;
  const objetivo = ancho * escala;
  const k0 = Math.max(1, Math.round(objetivo / pasoW));
  let mejor = { k: 0, d: Infinity };
  for (let k = Math.max(1, k0 - 64); k <= k0 + 64; k++) {
    const w = k * pasoW;
    const h = k * pasoH;
    if (w % 2 !== 0 || h % 2 !== 0) continue;
    const d = Math.abs(w - objetivo);
    if (d < mejor.d) mejor = { k, d };
  }
  return mejor.k ? (mejor.k * pasoW) / ancho : escala;
};

/** Dimensiones reales (px) del vídeo renderizado para un spec. */
export const dimensionesSalida = (spec: VideoSpec) => {
  const scale = escalaEntera(spec.formato.ancho, spec.formato.alto, spec.formato.escala);
  return { scale, width: Math.round(spec.formato.ancho * scale), height: Math.round(spec.formato.alto * scale) };
};
