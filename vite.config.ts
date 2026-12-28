import { defineConfig } from 'vite';
import paket from './package.json' with { type: 'json' };

export default defineConfig({
  // Relative Pfade, damit die gebaute App in jedem Unterordner läuft
  base: './',
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  define: {
    __VERSION__: JSON.stringify(paket.version),
    // Wer eine geänderte Version hostet, trägt hier die Adresse des eigenen Quellcodes ein
    __QUELLCODE__: JSON.stringify(process.env.QUELLCODE_URL || 'https://github.com/DeepRedStar/epa'),
  },
});
