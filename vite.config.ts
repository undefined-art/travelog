import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }

export default defineConfig({
  define: { __VERSION__: JSON.stringify(pkg.version) },
  // maplibre is one ~1 MB chunk by itself and already loaded apart from the lock screen
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        id: '/',
        name: 'Travelog',
        short_name: 'Travelog',
        description: 'Your travels on one private map. Everything is encrypted on your device.',
        start_url: '/',
        scope: '/',
        lang: 'en',
        categories: ['travel'],
        display: 'standalone',
        background_color: '#0b0d10',
        theme_color: '#0b0d10',
        // the artwork keeps inside the maskable safe zone, so one set serves both purposes
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,geojson}'],
        // the city list is fetched on first use (the app warms it while idle) and then cached, not installed up front
        globIgnores: ['**/cities-*.js'],
        runtimeCaching: [{ urlPattern: ({ url }: { url: URL }) => /\/assets\/cities-[^/]+\.js$/.test(url.pathname), handler: 'CacheFirst', options: { cacheName: 'lazy-data', expiration: { maxEntries: 300 } } }],
        maximumFileSizeToCacheInBytes: 5e6,
      },
    }),
  ],
})
