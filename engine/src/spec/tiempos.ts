/**
 * Línea de tiempo del VideoSpec (SIN React): transiciones resueltas, solapes, duración total, final estático y whoosh.
 * Lo usan el engine (Remotion) y el backend (planner/worker, features 172/175).
 */
import type { z } from "zod";
import type { FinalSchema, TransicionEscenaSchema, TransicionSchema } from "./schema";

type Transicion = z.infer<typeof TransicionSchema>;
type TransicionEscena = z.infer<typeof TransicionEscenaSchema>;
type Final = z.infer<typeof FinalSchema>;
type EscenaTiempo = { id?: string; desdeS: number; hastaS: number; transicion?: TransicionEscena };

export const EPS = 0.001;

/** Transiciones que funcionan sobre fondo transparente (el resto necesita fondo opaco y cae a «fundido»). */
export const TRANSICIONES_TRANSPARENTES = ["corte", "fundido", "empujar", "giro", "zoom", "desenfoque"] as const;

export const tipoTransicionEfectivo = <T extends string>(tipo: T, transparente: boolean): T | "fundido" =>
  transparente && !(TRANSICIONES_TRANSPARENTES as readonly string[]).includes(tipo) ? "fundido" : tipo;

/** Transición de ENTRADA de una escena: el override de la escena (si existe) sobre la global. Un override sin `activa` se considera activo. */
export const resolverTransicion = (global: Transicion, override?: TransicionEscena): Transicion => {
  if (!override) return global;
  const r: Transicion = { ...global };
  (Object.keys(override) as (keyof TransicionEscena)[]).forEach((k) => {
    if (override[k] !== undefined) (r as Record<string, unknown>)[k] = override[k];
  });
  r.activa = override.activa ?? true;
  return r;
};

export interface Frontera {
  /** Índice (en orden temporal) de la escena que ENTRA. */
  indice: number;
  escenaId?: string;
  /** Solape real entre la escena anterior y esta (s). 0 = corte seco. */
  solapeS: number;
  transicion: Transicion;
  /** true si hay transición activa y solape > 0 (si no, es un corte). */
  efectiva: boolean;
  /** Inicio y fin del tramo de transición en la línea de tiempo (= solape). */
  inicioS: number;
  finS: number;
}

/** Fronteras entre escenas consecutivas (ordenadas por `desdeS`). */
export const fronteras = (escenas: EscenaTiempo[], global: Transicion): Frontera[] => {
  const ord = [...escenas].sort((a, b) => a.desdeS - b.desdeS);
  const out: Frontera[] = [];
  for (let i = 1; i < ord.length; i++) {
    const solape = Math.max(0, ord[i - 1].hastaS - ord[i].desdeS);
    const transicion = resolverTransicion(global, ord[i].transicion);
    out.push({ indice: i, escenaId: ord[i].id, solapeS: solape, transicion, efectiva: transicion.activa && solape > EPS, inicioS: ord[i].desdeS, finS: ord[i].desdeS + solape });
  }
  return out;
};

/** Segundos que el final añade tras la última escena: animación de cierre + final estático. */
export const duracionExtraFinalS = (f: Pick<Final, "tipo" | "estaticoS" | "duracionS">) =>
  (f.tipo === "cta" || f.tipo === "logo_url" || f.tipo === "resumen" ? f.duracionS : 0) + f.estaticoS;

/** Fin de las escenas, suma de duraciones y solapes descontados. */
export const duracionDeEscenas = (escenas: { desdeS: number; hastaS: number }[]) => {
  const ord = [...escenas].sort((a, b) => a.desdeS - b.desdeS);
  let suma = 0;
  let solapes = 0;
  ord.forEach((e, i) => {
    suma += e.hastaS - e.desdeS;
    if (i > 0) solapes += Math.max(0, ord[i - 1].hastaS - e.desdeS);
  });
  return { sumaS: suma, solapesS: solapes, totalS: suma - solapes, finS: Math.max(...ord.map((e) => e.hastaS)) };
};

/** Duración total del vídeo = fin de la última escena (= suma − solapes si no hay huecos) + final (cierre + estático). */
export const duracionTotalS = (spec: { escenas: { desdeS: number; hastaS: number }[]; final: Pick<Final, "tipo" | "estaticoS" | "duracionS"> }) =>
  duracionDeEscenas(spec.escenas).finS + duracionExtraFinalS(spec.final);

export const duracionTotalFrames = (spec: Parameters<typeof duracionTotalS>[0], fps: number) => Math.round(duracionTotalS(spec) * fps);

/**
 * Coloca escenas por DURACIÓN (lo que hará el planner): cada escena con transición efectiva solapa con la anterior
 * `min(duracionS de la transición, 45 % de la más corta)`. Devuelve desdeS/hastaS absolutos y la duración total
 * (= suma de escenas − solapes).
 */
export const encadenarEscenas = (items: { duracionS: number; transicion?: TransicionEscena }[], global: Transicion, inicioS = 0) => {
  let cursor = inicioS;
  let sumaS = 0;
  let solapesS = 0;
  const escenas = items.map((it, i) => {
    let solape = 0;
    if (i > 0) {
      const tr = resolverTransicion(global, it.transicion);
      if (tr.activa && tr.tipo !== "corte") solape = Math.min(tr.duracionS, 0.45 * Math.min(it.duracionS, items[i - 1].duracionS));
    }
    const desdeS = cursor - solape;
    const hastaS = desdeS + it.duracionS;
    cursor = hastaS;
    sumaS += it.duracionS;
    solapesS += solape;
    return { desdeS, hastaS, solapeS: solape };
  });
  return { escenas, sumaS, solapesS, totalS: sumaS - solapesS };
};

/** Instantes (s) en que debe sonar un whoosh: inicio de cada transición con `whoosh: true` (incluye cortes sin solape). */
export const instantesWhoosh = (escenas: EscenaTiempo[], global: Transicion): number[] =>
  fronteras(escenas, global)
    .filter((f) => f.transicion.activa && f.transicion.whoosh)
    .map((f) => Math.max(0, f.inicioS));
