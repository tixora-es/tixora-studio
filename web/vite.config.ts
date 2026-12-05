import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // Fuentes como ficheros (la CSP no permite data: en font-src).
  build: { assetsInlineLimit: 0 },
});
