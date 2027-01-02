import { defineConfig } from 'vite';
import paket from './package.json' with { type: 'json' };

// Server für das Windows-Programm. Die Datenbank bleibt ein eigenes Paket, weil sie ihre Dateien neben sich sucht.
export default defineConfig({
  publicDir: false,
  build: { ssr: true, outDir: 'desktop/server', target: 'node22', rollupOptions: { input: ['server/desktop.ts', 'server/rechenthread.ts'], external: ['pg-native', '@electric-sql/pglite'] } },
  ssr: { noExternal: true, external: ['@electric-sql/pglite'] },
  define: { __VERSION__: JSON.stringify(paket.version) },
});
