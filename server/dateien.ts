/** Liefert die gebaute Oberfläche aus. Nur beim Start gefundene Dateien sind erreichbar. */
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Context } from 'hono';
import { RICHTLINIE } from './richtlinie';

const ARTEN: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
};

export function dateienErstellen(ordner: string) {
  const dateien = new Map(readdirSync(ordner, { recursive: true, withFileTypes: true }).filter((d) => d.isFile() || d.isSymbolicLink()).map((d) => {
    const pfad = join(d.parentPath, d.name), url = '/' + relative(ordner, pfad).split(sep).join('/'), art = ARTEN[extname(d.name)] ?? 'application/octet-stream';
    const inhalt = readFileSync(pfad), gz = art.startsWith('font/') || art === 'image/png' ? null : gzipSync(inhalt);
    return [url, { pfad, art, inhalt, gz, fest: url.startsWith('/assets/') }] as const;
  }));
  return (c: Context) => {
    const d = dateien.get(c.req.path === '/' ? '/index.html' : c.req.path);
    if (!d || !['GET', 'HEAD'].includes(c.req.method)) return c.text('Nicht gefunden.', 404);
    const kopf: Record<string, string> = {
      'Content-Type': d.art, 'Cache-Control': d.fest ? 'public, max-age=31536000, immutable' : 'no-cache', 'Content-Security-Policy': `${RICHTLINIE}; frame-ancestors 'none'`,
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Resource-Policy': 'same-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=()', Vary: 'Accept-Encoding',
    };
    // Die Regeldatei darf im laufenden Betrieb ausgetauscht werden
    if (c.req.path.startsWith('/regeln/')) return c.body(readFileSync(d.pfad), 200, kopf);
    const gz = d.gz && /\bgzip\b/.test(c.req.header('accept-encoding') ?? '');
    return c.body(new Uint8Array(gz ? d.gz! : d.inhalt), 200, gz ? { ...kopf, 'Content-Encoding': 'gzip' } : kopf);
  };
}
