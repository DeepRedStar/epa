import { defineConfig } from 'vite';
import paket from './package.json' with { type: 'json' };

// Packt den Server samt Abhängigkeiten ein, das Image braucht so kein node_modules. Der Rechenthread ist ein eigener Einstieg.
export default defineConfig({
  publicDir: false,
  build: { ssr: true, outDir: 'dist-server', target: 'node22', rollupOptions: { input: ['server/index.ts', 'server/rechenthread.ts'], external: ['pg-native'] } },
  ssr: { noExternal: true },
  define: { __VERSION__: JSON.stringify(paket.version) },
});
