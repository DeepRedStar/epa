/**
 * Startet den Server. Mit DATABASE_URL gibt es Anmeldung und zentrale Projekte,
 * ohne sie liefert er nur die Oberfläche und Projekte bleiben im Browser.
 */
import { fileURLToPath } from 'node:url';
import { schemaAktualisieren, verbinden } from './datenbank';
import { neuerSchluessel } from './geheimnis';
import { postErstellen } from './post';
import { serverStarten } from './start';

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
const db = DATABASE_URL ? await verbinden(DATABASE_URL) : null, code = EINRICHTUNGSCODE || neuerSchluessel().slice(0, 12);

if (db) {
  await schemaAktualisieren(db);
  if (!(await db.q('SELECT 1 FROM nutzer LIMIT 1')).length) console.log(`\n  Noch nicht eingerichtet. Einrichtungscode: ${code}\n`);
}
const server = await serverStarten({
  db, oberflaeche, port: +PORT, einrichtungscode: code, hinterProxy: HINTER_PROXY === 'ja',
  speicherMb: Number(SPEICHER_JE_FIRMA_MB) > 0 ? Number(SPEICHER_JE_FIRMA_MB) : undefined, zeitstempel: webadresse(ZEITSTEMPEL_URL),
  post: db ? postLesen() : undefined, rechtliches: { impressum: webadresse(IMPRESSUM_URL), datenschutz: webadresse(DATENSCHUTZ_URL) },
});
console.log(`Elektroplaner ${__VERSION__} auf Port ${server.port}, ${db ? 'mit Anmeldung' : 'ohne Datenbank: Projekte bleiben im Browser'}`);
for (const s of ['SIGINT', 'SIGTERM'] as const) process.once(s, () => { void server.beenden().then(() => db?.ende()).then(() => process.exit(0)); setTimeout(() => process.exit(0), 5000).unref(); });
