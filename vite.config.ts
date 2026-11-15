import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  build: { target: 'es2022' },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Travelog',
        short_name: 'Travelog',
        display: 'standalone',
        background_color: '#0b0d10',
        theme_color: '#0b0d10',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2,geojson}'],
        // the 750 KB city list and the per-country outlines are fetched on first use and then cached, not installed up front
        globIgnores: ['**/cities-*.js', '**/geo/**', '**/flags/**'],
        runtimeCaching: [{ urlPattern: ({ url }: { url: URL }) => /\/geo\/[^/]+\/\d+\.json$|\/flags\/[a-z]{2}\.svg$|\/assets\/cities-[^/]+\.js$/.test(url.pathname), handler: 'CacheFirst', options: { cacheName: 'lazy-data', expiration: { maxEntries: 300 } } }],
        maximumFileSizeToCacheInBytes: 5e6,
      },
    }),
  ],
})
