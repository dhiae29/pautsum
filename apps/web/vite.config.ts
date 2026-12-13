import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

// Static site, relative base so the build also works from a sub-path. Opening index.html straight from disk does not work:
// browsers block module scripts on file:// (scripts/single-file.mjs packs this build into one file that does open that way).
export default defineConfig({
  base: './',
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['icon.svg', 'legacy/index.html'],
      manifest: {
        name: 'UltraSim NDT',
        short_name: 'UltraSim',
        description: 'Ultrasonic NDT simulator for UT, PAUT, TOFD and TFM. Planning and training aid only.',
        theme_color: '#0e1217',
        background_color: '#0e1217',
        display: 'standalone',
        start_url: './',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,json,webmanifest}'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/legacy\//],
      },
    }),
  ],
  worker: { format: 'es' },
  build: { target: 'es2022', sourcemap: true },
});
