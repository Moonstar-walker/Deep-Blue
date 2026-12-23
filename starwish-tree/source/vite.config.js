import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  base: './',
  plugins: [viteSingleFile({ removeViteModuleLoader: true })],
  server: {
    host: '127.0.0.1',
    port: 5190,
    strictPort: false,
  },
  preview: {
    host: '127.0.0.1',
    port: 4190,
    strictPort: false,
  },
  build: {
    target: 'esnext',
    cssCodeSplit: false,
    assetsInlineLimit: 100000000,
    chunkSizeWarningLimit: 4000,
  },
});