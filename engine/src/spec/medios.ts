/** Colocación de medios en la escena (SIN React). El planner resuelve «cuando diga…» a un instante; el motor solo usa desdeS/hastaS. */
import type { PalabraT } from "./subtitulos";

const norm = (w: string) => w.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}]/gu, "");

export interface AnclaEntrada {
  tipo: "palabra" | "segundo" | "escena";
  palabra?: string;
  ocurrencia?: number;
  segundo?: number;
}

/**
 * Resuelve una ancla a una ventana relativa al inicio de la escena (segundos).
 * - `palabra`: desde que se dice la palabra (n-ésima aparición, sin acentos ni mayúsculas) hasta `duracionS` (o el final de la escena).
 * - `segundo`: segundo ABSOLUTO de la línea de tiempo.
 * - `escena`: toda la escena (devuelve undefined: sin ventana).
 * Devuelve `null` si la palabra no se dice dentro de la escena (el planner debe avisar o usar toda la escena).
 */
export const resolverAncla = (
  ancla: AnclaEntrada,
  palabras: PalabraT[],
  escena: { desdeS: number; hastaS: number },
  duracionS?: number,
): { desdeS?: number; hastaS?: number } | null => {
  if (ancla.tipo === "escena") return {};
  const largo = escena.hastaS - escena.desdeS;
  let abs: number | undefined;
  if (ancla.tipo === "segundo") abs = ancla.segundo;
  else if (ancla.palabra) {
    const objetivo = norm(ancla.palabra);
    const n = ancla.ocurrencia ?? 1;
    const hits = palabras.filter((p) => norm(p.palabra) === objetivo && p.inicio >= escena.desdeS - 1e-6 && p.inicio < escena.hastaS);
    abs = hits[n - 1]?.inicio;
  }
  if (abs === undefined) return null;
  const desdeS = Math.max(0, abs - escena.desdeS);
  if (desdeS >= largo) return null;
  const hastaS = duracionS !== undefined ? Math.min(largo, desdeS + duracionS) : undefined;
  return hastaS !== undefined && hastaS < largo - 1e-6 ? { desdeS, hastaS } : { desdeS };
};

/** Ventana efectiva (s desde el inicio de la escena) en que se ve un medio. */
export const ventanaMedio = (m: { desdeS?: number; hastaS?: number }, escenaDurS: number) => ({
  desdeS: Math.max(0, m.desdeS ?? 0),
  hastaS: Math.min(escenaDurS, m.hastaS ?? escenaDurS),
});
