import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

const apiProxy = {
  target: 'http://localhost:3000',
  changeOrigin: true,
  configure: (proxy: any) => {
    proxy.on('error', (err: any, _req: any, res: any) => {
      console.warn('[vite proxy] Backend API offline or unreachable:', err?.message || err);
      if (res && !res.headersSent && typeof res.writeHead === 'function') {
        res.writeHead(503, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            error: {
              code: 'BACKEND_SERVICE_UNAVAILABLE',
              message: 'The backend API service is offline or unreachable. Please verify server is running on port 3000.',
            },
          })
        );
      }
    });
  },
};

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
      '/api': apiProxy,
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/')) {
            return 'vendor-react';
          }
          if (id.includes('@radix-ui/')) {
            return 'vendor-radix';
          }
          if (id.includes('lucide-react')) {
            return 'vendor-icons';
          }
          if (id.includes('@tiptap/') || id.includes('prosemirror-')) {
            return 'vendor-editor';
          }
          if (id.includes('recharts') || id.includes('/d3-') || id.includes('victory-vendor')) {
            return 'vendor-charts';
          }
          if (id.includes('jspdf')) {
            return 'vendor-jspdf';
          }
          if (id.includes('html2canvas-pro')) {
            return 'vendor-html2canvas';
          }
          if (id.includes('canvg') || id.includes('dompurify') || id.includes('rgbcolor') || id.includes('stackblur-canvas')) {
            return 'vendor-pdf-helpers';
          }
          if (id.includes('/xlsx/')) {
            return 'vendor-xlsx';
          }
          if (id.includes('framer-motion')) {
            return 'vendor-motion';
          }
          if (id.includes('@tanstack/react-table')) {
            return 'vendor-table';
          }
          return undefined;
        },
      },
    },
    chunkSizeWarningLimit: 600,
  },
  preview: {
    port: 5174,
    strictPort: true,
    proxy: {
      '/api': apiProxy,
    },
  },
});
