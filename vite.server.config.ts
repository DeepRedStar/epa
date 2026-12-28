import { defineConfig } from 'vite';
import paket from './package.json' with { type: 'json' };

// Packt den Server samt Abhängigkeiten in eine Datei, das Image braucht so kein node_modules.
export default defineConfig({
  publicDir: false,
  build: { ssr: 'server/index.ts', outDir: 'dist-server', target: 'node22', rollupOptions: { external: ['pg-native'] } },
  ssr: { noExternal: true },
  define: { __VERSION__: JSON.stringify(paket.version) },
});
