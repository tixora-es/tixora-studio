// Dentro de un bucle: qué parte del contenido se desvanece antes de repetir, para que el empalme no se note.
import { createContext, useContext } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { salidaBucle } from "../spec";

export interface Ciclo {
  periodoS: number;
  /** Inicio de la escena dentro del periodo. */
  desdeS?: number;
}
const Ctx = createContext<Ciclo | null>(null);
export const CicloProvider = Ctx.Provider;
export const useCiclo = () => useContext(Ctx);

/** 1 durante el bucle y 0 al terminar el periodo (fuera de un bucle, siempre 1). El fotograma local es el de la escena. */
export const useSalida = (desdeS?: number) => {
  const ciclo = useCiclo();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return ciclo ? salidaBucle(ciclo.periodoS, desdeS ?? ciclo.desdeS ?? 0, (frame + 1) / fps) : 1;
};
