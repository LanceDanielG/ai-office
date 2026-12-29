import { defineConfig } from 'vite';

// Builds the floor plan and seat rules as one small module for the 2D office.
export default defineConfig({
  build: { outDir: '../ui-shared', emptyOutDir: true, minify: false, lib: { entry: 'src/shared.ts', formats: ['es'], fileName: () => 'shared.js' } },
});
