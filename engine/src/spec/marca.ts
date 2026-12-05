/**
 * Marca en pantalla (SIN React): luminancia/contraste de fondos, variante de logo claro/oscuro y visibilidad del logo por modo.
 * Calcula contraste real (WCAG) con los colores del tema y de la escena actual; no es un umbral arbitrario sobre el color del tema.
 */
import { contrast } from "./color";
import type { Escena, Tema, VideoSpec } from "./schema";
import { duracionDeEscenas } from "./tiempos";

export const FONDO_OSCURO_ESCENA = "#0b0d10";

/** Un fondo es «oscuro» si el blanco contrasta más con él que el negro (equivale a luminancia relativa < 0,179). */
export const esFondoOscuro = (hex: string): boolean => contrast(hex, "#ffffff") >= contrast(hex, "#000000");

/** Variante de logo que se debe usar sobre ese fondo: «claro» = el logo para fondos claros (srcClaro), «oscuro» = el de fondos oscuros. */
export const varianteLogoPara = (fondoHex: string): "claro" | "oscuro" => (esFondoOscuro(fondoHex) ? "oscuro" : "claro");

/** Color de relleno del fondo de la escena (null = transparente). */
export const colorFondoEscena = (e: Pick<Escena, "fondo">, tema: Tema, transparente: boolean): string | null => {
  if (transparente || e.fondo === "transparente") return null;
  return e.fondo === "oscuro" ? FONDO_OSCURO_ESCENA : tema.colores[e.fondo];
};

/** ¿La escena pinta una foto/vídeo a sangre (el fondo real es la imagen, que lleva velo oscuro)? */
export const escenaConFotoCompleta = (e: Pick<Escena, "componente" | "medios">): boolean =>
  e.componente === "imagen_pantalla_completa" || e.medios.some((m) => m.como === "pantalla_completa" || m.como === "fondo_desenfocado");

/** Color sobre el que se leen subtítulos y logo en esa escena (foto a sangre → oscuro; transparente → fondo del tema). */
export const fondoVisualEscena = (e: Pick<Escena, "fondo" | "componente" | "medios">, tema: Tema, transparente: boolean): string => {
  if (escenaConFotoCompleta(e)) return FONDO_OSCURO_ESCENA;
  return colorFondoEscena(e, tema, transparente) ?? tema.colores.fondo;
};

const FONDOS_BLOQUE = (tema: Tema, f: "fondo" | "secundario" | "acento" | "acento2" | "oscuro", transparente: boolean) =>
  transparente ? tema.colores.fondo : f === "oscuro" ? FONDO_OSCURO_ESCENA : tema.colores[f];
export const colorFondoBloque = FONDOS_BLOQUE;

/** Duración de los fundidos del logo y de los cambios de bloque (s). */
export const FUNDIDO_LOGO_S = 0.3;
const RAMPA_CORTE_S = 0.22;
const smooth = (x: number) => {
  const v = Math.max(0, Math.min(1, x));
  return v * v * (3 - 2 * v);
};

interface Capa {
  tipo: "escena" | "inicio" | "final";
  desdeS: number;
  hastaS: number;
  oscuro: number;
  /** Solo `ia`: la escena pide logo. */
  logoIa: number;
}

const capasEscenas = (spec: VideoSpec): Capa[] =>
  [...spec.escenas]
    .sort((a, b) => a.desdeS - b.desdeS)
    .map((e) => ({ tipo: "escena" as const, desdeS: e.desdeS, hastaS: e.hastaS, oscuro: esFondoOscuro(fondoVisualEscena(e, spec.tema, spec.transparente)) ? 1 : 0, logoIa: e.logo ? 1 : 0 }));

/** Mezcla ponderada (0–1) del valor `k` de las capas de escena en `t`: fundido entre escenas con el progreso del solape, o rampa corta en cortes. */
const mezclaEscenas = (capas: Capa[], t: number, k: "oscuro" | "logoIa"): number => {
  const cubren = capas.map((c, i) => ({ c, i })).filter(({ c }) => t >= c.desdeS - 1e-6 && t < c.hastaS - 1e-6);
  if (cubren.length === 0) {
    const prev = [...capas].reverse().find((c) => c.hastaS <= t + 1e-6);
    return (prev ?? capas[0])[k];
  }
  const cur = cubren[cubren.length - 1];
  const prev = capas[cur.i - 1];
  if (!prev) return cur.c[k];
  const solape = prev.hastaS - cur.c.desdeS;
  if (solape > 0.001) return prev[k] + (cur.c[k] - prev[k]) * smooth((t - cur.c.desdeS) / solape);
  return prev[k] + (cur.c[k] - prev[k]) * smooth((t - cur.c.desdeS) / RAMPA_CORTE_S);
};

const finEscenas = (spec: VideoSpec) => duracionDeEscenas(spec.escenas).finS;

/** Fracción 0–1 de «fondo oscuro» bajo el logo en `t` (0 = claro, 1 = oscuro). Considera el inicio y el bloque final. */
export const oscuridadEn = (spec: VideoSpec, t: number): number => {
  const capas = capasEscenas(spec);
  let v = mezclaEscenas(capas, t, "oscuro");
  const fin = finEscenas(spec);
  const f = spec.final;
  if (t >= fin - 1e-6 && (f.tipo === "cta" || f.tipo === "logo_url" || f.tipo === "resumen")) {
    const o = esFondoOscuro(colorFondoBloque(spec.tema, f.fondo, spec.transparente)) ? 1 : 0;
    v = v + (o - v) * smooth((t - fin) / FUNDIDO_LOGO_S);
  }
  if (spec.inicio.tipo !== "ninguno" && t < spec.inicio.duracionS) {
    const o = esFondoOscuro(colorFondoBloque(spec.tema, spec.inicio.fondo, spec.transparente)) ? 1 : 0;
    const w = 1 - smooth((t - (spec.inicio.duracionS - FUNDIDO_LOGO_S)) / FUNDIDO_LOGO_S);
    v = v + (o - v) * w;
  }
  return v;
};

/** Opacidad 0–1 (sin contar `logo.opacidad`) del logo de esquina en `t` según `logo.modo`. */
export const visibilidadLogoEn = (spec: VideoSpec, t: number): number => {
  const m = spec.logo.modo;
  if (m === "nunca") return 0;
  const fin = finEscenas(spec);
  const f = spec.final;
  const bloqueFinal = f.tipo === "cta" || f.tipo === "logo_url" || f.tipo === "resumen";
  const total = fin + (bloqueFinal ? f.duracionS + f.estaticoS : f.estaticoS);
  let v = 1;
  if (m === "ia") {
    v = t >= fin - 1e-6 ? 0 : mezclaEscenas(capasEscenas(spec), t, "logoIa");
    if (spec.inicio.tipo !== "ninguno") v *= smooth((t - spec.inicio.duracionS) / FUNDIDO_LOGO_S); // el inicio va a pantalla completa: sin logo de esquina
  } else if (m === "inicio_final") {
    const ord = [...spec.escenas].sort((a, b) => a.desdeS - b.desdeS);
    const primera = ord[0].hastaS - ord[0].desdeS;
    const ultima = ord[ord.length - 1].hastaS - ord[ord.length - 1].desdeS;
    const a = spec.inicio.tipo !== "ninguno" ? spec.inicio.duracionS : Math.min(2.5, primera);
    const b = bloqueFinal ? fin : total - Math.min(2.5, ultima);
    const entra = 1 - smooth((t - a) / FUNDIDO_LOGO_S);
    const sale = smooth((t - b) / FUNDIDO_LOGO_S);
    v = Math.max(entra, sale);
  }
  // Inicio/final con su propio logo grande: el logo de esquina no se duplica.
  if (spec.inicio.tipo === "logo" && t < spec.inicio.duracionS + FUNDIDO_LOGO_S) v *= smooth((t - spec.inicio.duracionS) / FUNDIDO_LOGO_S);
  if ((f.tipo === "logo_url" || (bloqueFinal && f.elemento === "logo")) && t >= fin) v *= 1 - smooth((t - fin) / 0.15);
  return Math.max(0, Math.min(1, v));
};
