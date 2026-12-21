import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version) },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:8092' },
      '/health': { target: 'http://localhost:8092' },
    },
  },
  build: { outDir: 'dist', chunkSizeWarningLimit: 6000 },
});
