import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),

    VitePWA({
      registerType: 'autoUpdate',

      manifest: {
        name: 'Krikbuzz Live',
        short_name: 'Krikbuzz',
        description: 'Live cricket scores, predictions and AI match insights',
        theme_color: '#080d15',
        background_color: '#080d15',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        scope: '/',

        icons: [
          {
            src: '/pwa-192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: '/pwa-512.png',
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      },

      workbox: {
        importScripts: ['/push-sw.js'],
        globPatterns: [
          '**/*.{js,css,html,ico,png,svg,woff2}'
        ],

        cleanupOutdatedCaches: true,

        navigateFallbackDenylist: [
          /^\/api\//,
          /^\/ws/
        ],

        runtimeCaching: []
      }
    })
  ],

  server: {
    port: 5173,

    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true
      },

      '/ws': {
        target: 'ws://localhost:4000',
        ws: true
      }
    }
  }
});