// Render real con el motor (Remotion). Se carga solo al renderizar.
import type { Graficos } from '@studio-local/engine/node';
import { PipelineError, type Renderer } from './types.js';

export function engineRenderer(concurrency = 1, graficos: () => Graficos = () => 'software'): Renderer {
  async function run(signal: AbortSignal, work: (engine: typeof import('@studio-local/engine/node'), bundleDir: string) => Promise<unknown>) {
    const engine = await import('@studio-local/engine/node');
    const bundleDir = await engine.bundleEngine();
    signal.throwIfAborted();
    try {
      await work(engine, bundleDir);
    } catch (error) {
      if (signal.aborted) throw error;
      console.error('Fallo del render:', error instanceof Error ? error.message.split('\n')[0]!.slice(0, 300) : 'desconocido');
      throw new PipelineError('Ha fallado el render. Comprueba que has ejecutado "npm run setup" y vuelve a intentarlo.');
    }
  }
  return {
    render: ({ spec, outputPath, signal, onProgress }) =>
      run(signal, (engine, bundleDir) => engine.renderVideo({ spec, bundleDir, outputPath, signal, onProgress, concurrency, graficos: graficos() })),
    still: ({ spec, frame, outputPath, signal }) =>
      run(signal, (engine, bundleDir) =>
        engine.renderStillAt({ spec, bundleDir, frame, outputPath, signal, scale: spec.formato.escala, graficos: graficos() }),
      ),
  };
}
