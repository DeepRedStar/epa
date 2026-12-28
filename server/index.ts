/**
 * Startet den Server. Mit DATABASE_URL gibt es Anmeldung und zentrale Projekte,
 * ohne sie liefert er nur die Oberfläche und Projekte bleiben im Browser.
 */
import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { Hono } from 'hono';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { regelnPruefen } from '../src/rechnen/regeln';
import { apiErstellen } from './api';
import { schemaAktualisieren, verbinden } from './datenbank';
import { dateienErstellen } from './dateien';
import { neuerSchluessel } from './geheimnis';

const { DATABASE_URL, PORT = '8080', EINRICHTUNGSCODE } = process.env;
const oberflaeche = process.env.OBERFLAECHE || fileURLToPath(new URL('../dist', import.meta.url));
const app = new Hono(), db = DATABASE_URL ? await verbinden(DATABASE_URL) : null;

if (db) {
  await schemaAktualisieren(db);
  const code = EINRICHTUNGSCODE || neuerSchluessel().slice(0, 12);
  if (!(await db.q('SELECT 1 FROM nutzer LIMIT 1')).length) console.log(`\n  Noch nicht eingerichtet. Einrichtungscode: ${code}\n`);
  app.route('/api', apiErstellen(db, { version: __VERSION__, regeln: () => regelnPruefen(JSON.parse(readFileSync(join(oberflaeche, 'regeln/regeln.json'), 'utf8'))), einrichtungscode: code, adresse: (c) => getConnInfo(c).remote.address ?? '' }));
} else app.get('/api/status', (c) => c.json({ server: false }));
app.all('/api/*', (c) => c.json({ fehler: 'Nicht gefunden.' }, 404));
app.all('*', dateienErstellen(oberflaeche));

const server = serve({ fetch: app.fetch, port: +PORT }, (i) => console.log(`Elektroplaner ${__VERSION__} auf Port ${i.port}, ${db ? 'mit Anmeldung' : 'ohne Datenbank: Projekte bleiben im Browser'}`));
for (const s of ['SIGINT', 'SIGTERM'] as const) process.once(s, () => { server.close(() => void (db?.ende() ?? Promise.resolve()).then(() => process.exit(0))); setTimeout(() => process.exit(0), 5000).unref(); });
