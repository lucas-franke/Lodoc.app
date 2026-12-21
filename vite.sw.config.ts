import { defineConfig } from 'vite'
import app from './vite.config.ts'

// The sync round for the service worker (src/sync/sw-entry.ts), built before the app into one plain script. The app's
// build (serviceWorker() in vite.config.ts) then takes it into dist/ under a name with its hash, and sw.js loads it.
export default defineConfig({
  resolve: app.resolve,
  publicDir: false,
  define: { ...app.define, 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    outDir: 'node_modules/.lodoc-sw',
    emptyOutDir: true,
    lib: { entry: 'src/sync/sw-entry.ts', formats: ['iife'], name: 'LodocSyncWorker', fileName: () => 'sync-worker.js' },
  },
})
