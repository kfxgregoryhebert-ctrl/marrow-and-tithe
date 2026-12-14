/// <reference types="vitest" />
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// A single self-contained HTML file, so each build can be published and played from one link.
// The build uses a smaller Phaser (src/phaserLite.cjs: no physics, tilemaps, particles or Phaser sound);
// `npm run dev` keeps the full one, which needs no CommonJS handling.
// Phaser's source tests build flags with `typeof FLAG`; its own builds fix them at compile time, and so does this.
const PHASER_FLAGS: Record<string, boolean> = { CANVAS_RENDERER: true, WEBGL_RENDERER: true, WEBGL_DEBUG: false, FEATURE_SOUND: false, PLUGIN_CAMERA3D: false, PLUGIN_FBINSTANT: false, PLUGIN_3D: false, EXPERIMENTAL: false };
const phaserFlags: Plugin = {
  name: 'phaser-flags',
  enforce: 'pre',
  transform(code, id) {
    if (!/[\\/]phaser[\\/]src[\\/]/.test(id)) return null;
    return code.replace(/typeof (CANVAS_RENDERER|WEBGL_RENDERER|WEBGL_DEBUG|FEATURE_SOUND|PLUGIN_CAMERA3D|PLUGIN_FBINSTANT|PLUGIN_3D|EXPERIMENTAL)\b/g, (_, f: string) => String(PHASER_FLAGS[f]));
  },
};

export default defineConfig(({ command }) => ({
  plugins: command === 'build' ? [phaserFlags, viteSingleFile()] : [viteSingleFile()],
  resolve: command === 'build' ? { alias: [
          { find: /^phaser$/, replacement: fileURLToPath(new URL('./src/phaserLite.cjs', import.meta.url)) },
        ] } : {},
  build: { chunkSizeWarningLimit: 3000, commonjsOptions: { include: [/node_modules/, /phaserLite\.cjs$/] } },
  test: { globals: true, include: ['tests/**/*.test.ts'] },
}));
