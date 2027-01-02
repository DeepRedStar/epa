import { defineConfig } from 'vite';
import paket from './package.json' with { type: 'json' };
import { RICHTLINIE } from './server/richtlinie';

export default defineConfig({
  // Relative Pfade, damit die gebaute App in jedem Unterordner läuft
  base: './',
  worker: { format: 'es' },
  plugins: [{ name: 'richtlinie', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: RICHTLINIE }, injectTo: 'head-prepend' }] }],
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  define: {
    __VERSION__: JSON.stringify(paket.version),
    // Wer eine geänderte Version hostet, trägt hier die Adresse des eigenen Quellcodes ein
    __QUELLCODE__: JSON.stringify(process.env.QUELLCODE_URL || 'https://github.com/DeepRedStar/epa'),
  },
});
