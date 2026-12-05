import { defineConfig } from 'vitest/config';

// Con render real, los ficheros van de uno en uno: un solo render a la vez y una sola escritura del bundle.
export default defineConfig({ test: { fileParallelism: process.env.STUDIO_TEST_RENDER !== '1' } });
