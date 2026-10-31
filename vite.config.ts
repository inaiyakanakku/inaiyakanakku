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
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('recharts') || id.includes('d3-')) {
              return 'vendor-charts';
            }
            if (id.includes('lucide-react')) {
              return 'vendor-icons';
            }
            return 'vendor';
          }
          if (id.includes('src/components/views/RichDocumentEditor')) {
            return 'rich-document-editor';
          }
          if (id.includes('src/components/views/ModuleBuilderView') || id.includes('src/components/views/LayoutCustomizationView')) {
            return 'module-builder';
          }
          if (id.includes('src/components/views/SettingsView') || id.includes('src/components/views/CompanyLogoSettingsView') || id.includes('src/components/views/SalesPersonsSettingsView')) {
            return 'settings-view';
          }
          if (id.includes('src/components/views/InvoicesView') || id.includes('src/components/views/CreateInvoiceView') || id.includes('src/components/views/InvoiceDetailView')) {
            return 'invoices-view';
          }
          if (id.includes('src/components/views/ReportsView')) {
            return 'reports-view';
          }
        },
      },
    },
    chunkSizeWarningLimit: 600,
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
