import React from "react";
import { CalculateMetadataFunction, Composition } from "remotion";
import { StudioVideo } from "./StudioVideo";
import { parseSpecOrThrow } from "./spec";
import { demoSpec } from "./demo-spec";

type Props = { spec: unknown; sinAudio?: boolean };

/** Ancho/alto/fps/duración salen del VideoSpec. La resolución (720p/1080p) se aplica con `scale` en el render (`spec.formato.escala`). */
export const calculateMetadata: CalculateMetadataFunction<Props> = ({ props }) => {
  const spec = parseSpecOrThrow(props.spec);
  return { width: spec.formato.ancho, height: spec.formato.alto, fps: spec.formato.fps, durationInFrames: spec.formato.duracionFrames };
};

export const Root: React.FC = () => (
  <Composition id="StudioVideo" component={StudioVideo} width={1080} height={1920} fps={30} durationInFrames={90} defaultProps={{ spec: demoSpec } as Props} calculateMetadata={calculateMetadata} />
);
