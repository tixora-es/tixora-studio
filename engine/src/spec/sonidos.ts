/**
 * Instantes (s) de los efectos de sonido ligados a elementos de la imagen (SIN React). Los tiempos replican los `start` de los
 * componentes del engine (`Chip` en cifra_gigante/barras/kpi/capturas/inicio «cifra» y `CtaButton` en cierre_cta y cierre «cta»).
 * El whoosh (transiciones) está en `instantesWhoosh`. El backend los usa para programar `audio.efectos`.
 */
interface EscenaSonido { componente: string; props?: Record<string, unknown>; desdeS: number }

/** Retardo (s) respecto al inicio de la escena en que aparece el chip de cada componente. */
const RETARDO_CHIP: Record<string, number> = { cifra_gigante: 0.1, barras_antes_despues: 0.2, kpi_delta: 0.1, captura_movil: 0.2, captura_navegador: 0.2 };

const tieneTexto = (v: unknown) => typeof v === "string" && v.trim().length > 0;

/**
 * Un instante por chip (etiqueta con forma de chip) que aparece en pantalla: etiquetas de escena y la del inicio «cifra».
 * Con `sinAnimacion` (animación de texto «sin animación») los elementos ya están en pantalla al empezar la escena.
 */
export const instantesChips = (escenas: EscenaSonido[], inicio?: { tipo: string; etiqueta?: string }, sinAnimacion = false): number[] => {
  const out: number[] = [];
  if (inicio?.tipo === "cifra" && tieneTexto(inicio.etiqueta)) out.push(sinAnimacion ? 0 : 0.7);
  for (const e of escenas) {
    const d = RETARDO_CHIP[e.componente];
    if (d !== undefined && tieneTexto(e.props?.etiqueta)) out.push(e.desdeS + (sinAnimacion ? 0 : d));
  }
  return out.sort((a, b) => a - b);
};

/** Tiempo (s) desde el inicio del cierre hasta que aparece el botón: 0,3 s + 0,1 s por palabra del titular + 0,3 s. */
export const retardoBotonCtaS = (titular: string) => 0.6 + 0.1 * titular.trim().split(/\s+/).filter(Boolean).length;

/** Un instante por botón de llamada a la acción que aparece: escenas `cierre_cta` y el cierre «cta» tras la última escena. */
export const instantesBoton = (escenas: EscenaSonido[], final: { tipo: string; textoCta?: string }, finEscenasS: number, sinAnimacion = false): number[] => {
  const out: number[] = [];
  for (const e of escenas) {
    if (e.componente === "cierre_cta") out.push(e.desdeS + (sinAnimacion ? 0 : retardoBotonCtaS(String(e.props?.titular ?? ""))));
  }
  if (final.tipo === "cta") out.push(finEscenasS + (sinAnimacion ? 0 : retardoBotonCtaS(final.textoCta ?? "Cuéntanos tu problema")));
  return out.sort((a, b) => a - b);
};
