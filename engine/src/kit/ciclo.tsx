// Dentro de un bucle: qué parte del contenido se desvanece antes de repetir, para que el empalme no se note.
import { createContext, useContext } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";

export interface Ciclo {
  periodoS: number;
}
const Ctx = createContext<Ciclo | null>(null);
export const CicloProvider = Ctx.Provider;
export const useCiclo = () => useContext(Ctx);

const SALIDA_S = 0.4;

/** 1 durante el bucle y 0 al terminar el periodo (fuera de un bucle, siempre 1). El fotograma local es el de la escena. */
export const useSalida = (desdeS = 0) => {
  const ciclo = useCiclo();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!ciclo) return 1;
  const quedan = ciclo.periodoS - desdeS - (frame + 1) / fps;
  return Math.max(0, Math.min(1, quedan / SALIDA_S));
};
