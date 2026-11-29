import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {readFileSync} from 'node:fs';
import {defineConfig} from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const appVersion = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }).version;

// The coding engine deliberately evaluates student code in a Blob worker, and
// the web editor renders user-authored inline scripts in a sandboxed srcDoc
// iframe. Keep those two execution paths working while blocking remote code.
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:",
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "frame-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  // Vite's development websocket is same-origin; production needs no remote API.
  "connect-src 'self'",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

export default defineConfig(() => {
  const base = process.env.VITE_BASE_PATH || '/';
  return {
    base,
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'kantorku-content-security-policy',
        apply: 'build',
        transformIndexHtml: {
          order: 'pre',
          handler() {
            return [{
              tag: 'meta',
              attrs: {
                'http-equiv': 'Content-Security-Policy',
                content: contentSecurityPolicy,
              },
              injectTo: 'head',
            }];
          },
        },
      },
      VitePWA({
        // A waiting worker is surfaced by PWAUpdatePrompt. It may only call
        // skipWaiting after the user explicitly accepts the update.
        registerType: 'prompt',
        injectRegister: false,
        manifest: false,
        scope: base,
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,ico,woff,woff2,wasm,webmanifest}'],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          navigateFallback: 'index.html',
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: false,
        },
      }),
    ],
    resolve: {
      alias: {
        '@': import.meta.dirname,
      },
    },
    optimizeDeps: {
      // Editor chunks are lazy-loaded; pre-bundling avoids mid-session
      // re-optimization that can fail E2E on cold CI runners.
      include: [
        '@tiptap/react',
        '@tiptap/starter-kit',
        '@tiptap/extension-table',
        '@tiptap/extension-table-row',
        '@tiptap/extension-table-cell',
        '@tiptap/extension-table-header',
        'codemirror',
        '@codemirror/state',
        '@codemirror/view',
        '@codemirror/commands',
        '@codemirror/lang-html',
        '@codemirror/lang-css',
        '@codemirror/lang-javascript',
        '@codemirror/theme-one-dark',
        'sql.js',
      ],
    },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'react-vendor',
                test: /node_modules[\\/](react|react-dom|scheduler|use-sync-external-store)[\\/]/,
                priority: 30,
              },
              {
                name: 'icons',
                test: /node_modules[\\/]lucide-react[\\/]/,
                priority: 20,
              },
              {
                name: 'codemirror-langs',
                test: /node_modules[\\/](@codemirror[\\/]lang-[^\\/]+|@lezer[\\/](javascript|css|html))[\\/]/,
                priority: 27,
                includeDependenciesRecursively: false,
              },
              {
                name: 'codemirror-core',
                test: /node_modules[\\/](@codemirror|@lezer|codemirror|style-mod|w3c-keyname|@marijn)[\\/]/,
                priority: 25,
                includeDependenciesRecursively: false,
              },
              {
                name: 'content-lessons',
                test: /src[\\/]content[\\/]lessons[\\/]/,
                priority: 15,
              },
              {
                name: 'content-levels',
                test: /src[\\/]content[\\/]levels/,
                priority: 14,
              },
              {
                name: 'content-cases',
                test: /src[\\/]content[\\/]caseFiles/,
                priority: 13,
              },
            ],
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
