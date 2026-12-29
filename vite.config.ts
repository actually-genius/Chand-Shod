import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const ROOT_DIR = import.meta.dirname;

export default defineConfig({
  root: path.resolve(ROOT_DIR, 'web'),
  publicDir: path.resolve(ROOT_DIR, 'web/public'),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(ROOT_DIR, 'web/src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:1718',
        changeOrigin: true,
      },
      '/docs': {
        target: 'http://127.0.0.1:1718',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: path.resolve(ROOT_DIR, 'public'),
    emptyOutDir: true,
    sourcemap: false,
  },
});
