import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/kiallo/',
  build: {
    rollupOptions: {
      output: {
        // Keep the engine and WebGL renderer cacheable across changes to the presenter.
        manualChunks(id) {
          if (id.endsWith('/three/build/three.core.js')) return 'three-core';
          if (id.endsWith('/three/build/three.module.js')) return 'three-renderer';
        }
      }
    }
  }
});
