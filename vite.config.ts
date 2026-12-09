import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: { license: { fileName: 'THIRD-PARTY-LICENSES.md' }, rollupOptions: { output: { manualChunks(id) {
    if (/node_modules\/(@codemirror|@lezer)\//.test(id)) return 'code-editor';
  } } } },
  test: {
    environment: 'jsdom', setupFiles: ['./src/test/setup.ts'], globals: true,
    alias: [{ find: /^maplibre-gl$/, replacement: fileURLToPath(new URL('./src/test/maplibre.ts', import.meta.url)) }],
  },
});
