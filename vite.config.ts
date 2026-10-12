import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import path from 'path';

// `npm run build:demo` — автономная демо-сборка в один HTML-файл (dist-demo/index.html):
// весь JS/CSS встроен, открывается без сервера, роутер на hash/memory.
export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'demo' ? [viteSingleFile()] : [])],
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
  build: mode === 'demo' ? { outDir: 'dist-demo', assetsInlineLimit: 100_000_000, cssCodeSplit: false } : undefined,
  server: { port: 5173, host: true },
}));
