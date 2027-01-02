/** Startet Schnittstelle und Oberfläche. Gemeinsam für Docker und das Windows-Programm. */
import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { Hono } from 'hono';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { regelnPruefen } from '../src/rechnen/regeln';
import { apiErstellen, type ApiOptionen } from './api';
import type { Datenbank } from './datenbank';
import { dateienErstellen } from './dateien';

export interface StartOptionen extends Pick<ApiOptionen, 'post' | 'speicherMb' | 'sicherung' | 'telemetrie' | 'lokal' | 'zeitstempel' | 'rechtliches'> {
  /** Ohne Datenbank bleiben Projekte im Browser */
  db: Datenbank | null;
  /** Ordner mit der gebauten Oberfläche */
  oberflaeche: string;
  einrichtungscode: string;
  port: number;
  /** Ohne Angabe auf allen Adressen erreichbar */
  host?: string;
  hinterProxy?: boolean;
}

export function serverStarten({ db, oberflaeche, port, host, hinterProxy, ...o }: StartOptionen): Promise<{ port: number; beenden(): Promise<void> }> {
  const app = new Hono();
  if (db) {
    app.route('/api', apiErstellen(db, {
      ...o, version: __VERSION__, regeln: () => regelnPruefen(JSON.parse(readFileSync(join(oberflaeche, 'regeln/regeln.json'), 'utf8'))),
      // Hinter einem Proxy kommt jede Anfrage von dessen Adresse. Den letzten Eintrag hat er selbst angehängt, die davor kann jeder fälschen.
      adresse: (c) => (hinterProxy && c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim()) || (getConnInfo(c).remote.address ?? ''),
    }));
  } else {
    app.get('/api/status', (c) => c.json({ server: false }));
    app.get('/api/gesund', (c) => c.json({ ok: true }));
  }
  app.all('/api/*', (c) => c.json({ fehler: 'Nicht gefunden.' }, 404));
  app.all('*', dateienErstellen(oberflaeche));
  return new Promise((ok, nein) => {
    const server = serve({ fetch: app.fetch, port, hostname: host }, (i) => ok({ port: i.port, beenden: () => new Promise((fertig) => { server.close(() => fertig()); }) }));
    server.on('error', nein);
  });
}
