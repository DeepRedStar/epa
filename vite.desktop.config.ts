import { defineConfig } from 'vite';
import paket from './package.json' with { type: 'json' };

// Server für das Windows-Programm. Die Datenbank bleibt ein eigenes Paket, weil sie ihre Dateien neben sich sucht.
export default defineConfig({
  publicDir: false,
  build: { ssr: 'server/desktop.ts', outDir: 'desktop/server', target: 'node22', rollupOptions: { external: ['pg-native', '@electric-sql/pglite'], output: { entryFileNames: 'desktop.js' } } },
  ssr: { noExternal: true, external: ['@electric-sql/pglite'] },
  define: { __VERSION__: JSON.stringify(paket.version) },
});
