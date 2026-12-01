import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (
            id.includes('/vue/') ||
            id.includes('/@vue/') ||
            id.includes('/vue-router/') ||
            id.includes('/pinia/')
          ) {
            return 'vendor-vue';
          }
          if (id.includes('/leaflet/')) {
            return 'vendor-leaflet';
          }
          if (id.includes('/qrcode/')) {
            return 'vendor-qr';
          }
          if (
            id.includes('/vaul-vue/') ||
            id.includes('/reka-ui/') ||
            id.includes('/lucide-vue-next/') ||
            id.includes('/vue-draggable-plus/')
          ) {
            return 'vendor-ui';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
    },
  },
});
