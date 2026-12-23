import { defineConfig } from 'vite';
import { devicePlugin } from './server/agent/device-local.js';
import { rhubarbLipSyncPlugin } from './server/speech/rhubarb-vite-plugin.js';

export default defineConfig({
  root: '.',
  publicDir: 'public',
  plugins: [rhubarbLipSyncPlugin(),devicePlugin()],
  worker: { format: 'es' },
  server: {
    port: 5176,
    strictPort: true,
    watch: {
      ignored: [
        '**/.retrovisor/**',
        '**/artifacts/**',
        '**/dist/**',
        '**/playwright-report/**',
        '**/test-results/**',
      ],
    },
  },
  build: {
    // The scene and character libraries are shared across editor views.
    chunkSizeWarningLimit: 700,
    outDir: 'dist',
    license: { fileName: 'THIRD-PARTY-NOTICES.md' },
    rollupOptions: {
      input: {
        main: 'index.html',
        help: 'help.html',
        reference: 'reference.html',
        speech: 'speech-lab.html',
      },
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/');

          if (normalized.includes('/node_modules/jszip/')) {
            return 'jszip';
          }

          if (normalized.endsWith('/src/data/workshop-bases.json')) return 'workshop-scenery';
          if (normalized.endsWith('/src/data/workshop-characters.json')) return 'workshop-characters';

          if (normalized.includes('/src/data/templates/')) {
            const match = normalized.match(/\/src\/data\/templates\/([^/]+)\//);
            const folder = match?.[1] || 'misc';
            // Finish helpers also import the bevel builder. Let Vite share
            // its Three.js dependencies with the scene and rigging code.
            if (folder === 'finishes') return undefined;
            return `templates-${folder}`;
          }

          return undefined;
        },
      },
    },
  },
});
