// Render real con el motor (Remotion). Se carga solo al renderizar.
import { PipelineError, type Renderer } from './types.js';

export function engineRenderer(concurrency = 1): Renderer {
  return {
    async render({ spec, outputPath, signal, onProgress }) {
      const engine = await import('@studio-local/engine/node');
      const bundleDir = await engine.bundleEngine();
      signal.throwIfAborted();
      try {
        await engine.renderVideo({ spec, bundleDir, outputPath, signal, onProgress, concurrency });
      } catch (error) {
        if (signal.aborted) throw error;
        console.error('Fallo del render:', error instanceof Error ? error.message.split('\n')[0]!.slice(0, 300) : 'desconocido');
        throw new PipelineError('Ha fallado el render. Comprueba que has ejecutado "npm run setup" y vuelve a intentarlo.');
      }
    },
  };
}
