import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { VitePWA } from 'vite-plugin-pwa';
import { inlineCss } from './tools/inline-css';

// One version for the whole game, in the same place and form as the other arcade games: public/js/config.js.
const versionFile = readFileSync(new URL('./public/js/config.js', import.meta.url), 'utf-8');
const gameVersion = /GAME_VERSION\s*=\s*'([^']+)'/.exec(versionFile)?.[1] ?? '0.0.000';

export default defineConfig({
  base: '/antling-hollow/',
  define: { __APP_VERSION__: JSON.stringify(gameVersion) },
  // First-generation iPad Pro tops out at iPadOS 16.
  build: { target: ['es2020', 'safari16'] },
  server: { headers: { 'Cache-Control': 'no-store' } },
  plugins: [
    {
      name: 'styles-in-the-page',
      transformIndexHtml: {
        order: 'post',
        handler: (html, { bundle }) => {
          // No bundle while developing: the styles arrive with the script there.
          if (!bundle) return html;
          const styles: Record<string, string> = {};
          for (const file of Object.values(bundle)) if (file.type === 'asset' && file.fileName.endsWith('.css')) styles[file.fileName] = String(file.source);
          return inlineCss(html, styles);
        },
      },
    },
    VitePWA({
      // 'prompt': src/platform/update.ts decides when a waiting version is switched on (after the save).
      registerType: 'prompt',
      includeAssets: ['icons/apple-touch-icon-180.png'],
      manifest: {
        name: 'Antling Hollow',
        short_name: 'Antling Hollow',
        description: 'Run a friendly ant colony: gather, hatch helpers and dig deeper.',
        id: '/antling-hollow/',
        start_url: '/antling-hollow/',
        scope: '/antling-hollow/',
        display: 'fullscreen',
        display_override: ['fullscreen', 'standalone'],
        orientation: 'any',
        background_color: '#8fd3f4',
        theme_color: '#8fd3f4',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The sprite sheet is over the 2 MB default. Painted art is .webp.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,png,webp,json,webmanifest,mp3}'],
        // The songs are not part of the install: the game fetches them later into their own cache (src/audio/jukebox.ts).
        globIgnores: ['**/audio/music/**'],
        dontCacheBustURLsMatching: /-[A-Za-z0-9_-]{8}\.(?:js|css)$/,
      },
    }),
  ],
});
