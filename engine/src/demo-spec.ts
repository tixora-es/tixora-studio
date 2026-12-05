import type { VideoSpecInput } from "./spec";

/** Spec mínimo para el Studio de Remotion (sin medios). Los reales vienen de `inputProps`. */
export const demoSpec: VideoSpecInput = {
  version: 1,
  formato: { ancho: 1080, alto: 1920, fps: 30, duracionFrames: 90, escala: 1 },
  transparente: false,
  zonasSeguras: { top: 220, bottom: 300, left: 0, right: 0 },
  escenas: [{ id: "e1", componente: "titular", props: { texto: "Studio de vídeo con Remotion", destacadas: ["vídeo"], etiqueta: "demo", numero: "01" }, desdeS: 0, hastaS: 3, fondo: "fondo", medios: [] }],
};
