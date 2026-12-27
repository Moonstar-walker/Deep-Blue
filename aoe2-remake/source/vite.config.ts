import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  build: { target: 'es2022', cssCodeSplit: false, assetsInlineLimit: 100000000, chunkSizeWarningLimit: 8000 },
  server: { host: '127.0.0.1', port: 5193 },
  preview: { host: '127.0.0.1', port: 4193 },
});