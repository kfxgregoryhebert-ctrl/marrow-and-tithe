/// <reference types="vitest" />
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// A single self-contained HTML file, so each build can be published and played from one link.
export default defineConfig({
  plugins: [viteSingleFile()],
  build: { chunkSizeWarningLimit: 3000 },
  test: { globals: true, include: ['tests/**/*.test.ts'] },
});
