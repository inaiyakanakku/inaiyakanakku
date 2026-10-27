import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      { find: /^@\/components\/(.*)/, replacement: path.resolve(__dirname, './src/components/$1') },
      { find: /^@\/lib\/(.*)/, replacement: path.resolve(__dirname, './src/lib/$1') },
      { find: /^@\/styles\/(.*)/, replacement: path.resolve(__dirname, './src/styles/$1') },
      { find: /^@\/(.*)/, replacement: path.resolve(__dirname, './src/$1') },
    ],
  },
  server: {
    port: 5174,
    strictPort: true,
    watch: {
      ignored: ['**/data/**', '**/server/**', '**/.git/**'],
    },
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 5174,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
});
