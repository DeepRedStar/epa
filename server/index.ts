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
import { postErstellen } from './post';

const { DATABASE_URL, PORT = '8080', EINRICHTUNGSCODE, SMTP_URL, MAIL_ABSENDER, APP_URL, REGISTRIERUNG, HINTER_PROXY, IMPRESSUM_URL, DATENSCHUTZ_URL, SPEICHER_JE_FIRMA_MB, ZEITSTEMPEL_URL } = process.env;
const oberflaeche = process.env.OBERFLAECHE || fileURLToPath(new URL('../dist', import.meta.url));
/** E-Mail braucht alle drei Angaben; fehlt eine, bleibt es bei Einladungslinks. */
function postLesen() {
  const offen = REGISTRIERUNG === 'offen';
  if (!SMTP_URL || !MAIL_ABSENDER || !APP_URL) {
    if (offen || SMTP_URL) console.error('E-Mail und offene Registrierung bleiben aus: Es fehlt SMTP_URL, MAIL_ABSENDER oder APP_URL.');
    return undefined;
  }
  return { senden: postErstellen(SMTP_URL, MAIL_ABSENDER), url: new URL(APP_URL).href.replace(/\/+$/, ''), registrierung: offen };
}
/** Nur Webadressen, die Angaben landen als Link auf der Seite */
const webadresse = (v?: string) => (v && /^https?:\/\//.test(v) ? v : undefined);
const app = new Hono(), db = DATABASE_URL ? await verbinden(DATABASE_URL) : null;

if (db) {
  await schemaAktualisieren(db);
  const code = EINRICHTUNGSCODE || neuerSchluessel().slice(0, 12);
  if (!(await db.q('SELECT 1 FROM nutzer LIMIT 1')).length) console.log(`\n  Noch nicht eingerichtet. Einrichtungscode: ${code}\n`);
  app.route('/api', apiErstellen(db, { version: __VERSION__, regeln: () => regelnPruefen(JSON.parse(readFileSync(join(oberflaeche, 'regeln/regeln.json'), 'utf8'))), einrichtungscode: code, 
    // Hinter einem Proxy kommt jede Anfrage von dessen Adresse. Den letzten Eintrag hat er selbst angehängt, die davor kann jeder fälschen.
    adresse: (c) => (HINTER_PROXY === 'ja' && c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim()) || (getConnInfo(c).remote.address ?? ''),
    speicherMb: Number(SPEICHER_JE_FIRMA_MB) > 0 ? Number(SPEICHER_JE_FIRMA_MB) : undefined,
    zeitstempel: webadresse(ZEITSTEMPEL_URL),
    post: postLesen(), rechtliches: { impressum: webadresse(IMPRESSUM_URL), datenschutz: webadresse(DATENSCHUTZ_URL) },
  }));
} else app.get('/api/status', (c) => c.json({ server: false }));
app.all('/api/*', (c) => c.json({ fehler: 'Nicht gefunden.' }, 404));
app.all('*', dateienErstellen(oberflaeche));

const server = serve({ fetch: app.fetch, port: +PORT }, (i) => console.log(`Elektroplaner ${__VERSION__} auf Port ${i.port}, ${db ? 'mit Anmeldung' : 'ohne Datenbank: Projekte bleiben im Browser'}`));
for (const s of ['SIGINT', 'SIGTERM'] as const) process.once(s, () => { server.close(() => void (db?.ende() ?? Promise.resolve()).then(() => process.exit(0))); setTimeout(() => process.exit(0), 5000).unref(); });
