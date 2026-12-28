import { defineConfig } from 'vite';

// Relative Pfade, damit die gebaute App in jedem Unterordner läuft.
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 900 } });
