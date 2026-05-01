// static/macro/vite.config.js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Forge serves static assets from the manifest's `path` (build output).
  // Output to ./build so manifest.yml's `path: static/macro/build` matches.
  build: {
    outDir: 'build',
    emptyOutDir: true,
    // Inline assets where reasonable to keep the built UI self-contained.
    assetsInlineLimit: 4096,
  },
  // Forge tunnel hosts the dev UI at /; relative paths keep it portable.
  base: './',
});
