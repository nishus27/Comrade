import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { manifest } from './pwa/manifest.js';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/*.png'],
      manifest,
      // The generated worker precaches the application shell only.
      // It must not be described as offline support for speech, camera, or vision.
      workbox: {
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
        globIgnores: ['**/node_modules/**/*', '**/ocr/**'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: /\/ocr\/(?:worker\.min\.js|tesseract-core-simd-lstm\.wasm\.js|eng\.traineddata\.gz)$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'comrade-ocr-v1',
              expiration: {
                maxEntries: 8,
                purgeOnQuotaError: true,
              },
              cacheableResponse: {
                statuses: [200],
              },
            },
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: './src/setupTests.js',
    css: true,
    restoreMocks: true,
  },
  server: {
    watch: {
      ignored: ['**/tmp/**', '**/public/models/**', '**/public/mediapipe/**'],
    },
  },
});
