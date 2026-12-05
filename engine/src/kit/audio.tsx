import React from "react";
import { Audio, Sequence, useVideoConfig } from "remotion";
import { volumenMusicaEn, type VideoSpec } from "../spec";

/**
 * Audio del render: voz, música (volumen fijo o envolvente de ducking + fundidos) y efectos.
 * Con `transparente: true` no hay audio. Todos los `src` son URLs loopback validadas por el Zod del spec.
 */
export const AudioLayer: React.FC<{ spec: VideoSpec }> = ({ spec }) => {
  const { fps, durationInFrames } = useVideoConfig();
  if (spec.transparente) return null;
  const { voz, musica, efectos } = spec.audio;
  const totalS = durationInFrames / fps;
  // En bucle, los fundidos se repiten en cada vuelta.
  const instante = (t: number): [number, number] => (spec.bucle ? [t % spec.bucle.periodoS, spec.bucle.periodoS] : [t, totalS]);
  return (
    <>
      {voz && <Audio src={voz.src} volume={voz.volumen} />}
      {musica && (
        <Audio
          src={musica.src}
          loop
          volume={(f) => volumenMusicaEn({ volumen: musica.volumen, fundidos: musica.fundidos, fundidoEntradaS: musica.fundidoEntradaS, fundidoSalidaS: musica.fundidoSalidaS, envolvente: musica.envolvente }, ...instante(f / fps))}
        />
      )}
      {efectos.map((e, i) => {
        const from = Math.round(e.enS * fps);
        if (from >= durationInFrames) return null;
        return (
          <Sequence key={`${e.tipo}-${i}`} from={from} durationInFrames={Math.max(1, durationInFrames - from)} name={`sfx ${e.tipo}`}>
            <Audio src={e.src} volume={e.volumen} />
          </Sequence>
        );
      })}
    </>
  );
};
