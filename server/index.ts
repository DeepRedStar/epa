/**
 * Startet den Server. Mit DATABASE_URL gibt es Anmeldung und zentrale Projekte,
 * ohne sie liefert er nur die Oberfläche und Projekte bleiben im Browser.
 */
import { fileURLToPath } from 'node:url';
import { schemaAktualisieren, verbinden } from './datenbank';
import { neuerSchluessel } from './geheimnis';
import { postErstellen } from './post';
import { ablageLesen, sicherungPruefen, sicherungStarten, sicherungZurueck } from './sicherung';
import { rechnerStarten } from './rechner';
import { serverStarten } from './start';
import { empfaengerLesen, telemetrieStarten } from './telemetrie';
import { zweitfaktorAus } from './zweitfaktor';

const { DATABASE_URL, PORT = '8080', EINRICHTUNGSCODE, SMTP_URL, MAIL_ABSENDER, APP_URL, HINTER_PROXY, IMPRESSUM_URL, DATENSCHUTZ_URL, SPEICHER_JE_FIRMA_MB, ZEITSTEMPEL_URL, TELEMETRIE_URL,
  SICHERUNG_SCHLUESSEL, SICHERUNG_ORDNER = '/sicherung', SICHERUNG_BEHALTEN, SICHERUNG_WEBDAV_URL } = process.env;
const oberflaeche = process.env.OBERFLAECHE || fileURLToPath(new URL('../dist', import.meta.url));
/** E-Mail braucht alle drei Angaben; fehlt eine, bleibt es bei Einladungslinks. */
function postLesen() {
  if (!SMTP_URL || !MAIL_ABSENDER || !APP_URL) {
    if (SMTP_URL) console.error('Der E-Mail-Versand bleibt aus: Es fehlt SMTP_URL, MAIL_ABSENDER oder APP_URL.');
    return undefined;
  }
  return { senden: postErstellen(SMTP_URL, MAIL_ABSENDER), url: new URL(APP_URL).href.replace(/\/+$/, '') };
}
/** Nur Webadressen, die Angaben landen als Link auf der Seite */
const webadresse = (v?: string) => (v && /^https?:\/\//.test(v) ? v : undefined);
const ganzeZahl = (v?: string) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : undefined);
/** Ein zu kurzer Schlüssel soll auffallen, nicht erst beim Zurückspielen */
function schluesselLesen() {
  if (!SICHERUNG_SCHLUESSEL) return undefined;
  if (SICHERUNG_SCHLUESSEL.length < 16) throw Error('SICHERUNG_SCHLUESSEL braucht mindestens 16 Zeichen.');
  return SICHERUNG_SCHLUESSEL;
}

/** Befehle für die Kommandozeile, beschrieben in docs/selbst-hosten.md */
async function befehl(name: string, werte: string[]) {
  const schluessel = () => schluesselLesen() ?? (() => { throw Error('Es fehlt SICHERUNG_SCHLUESSEL.'); })(), datei = () => werte.find((w) => !w.startsWith('--')) ?? (() => { throw Error('Bitte die Datei angeben.'); })();
  const mitDb = async <T>(f: (d: Awaited<ReturnType<typeof verbinden>>) => Promise<T>) => {
    if (!DATABASE_URL) throw Error('Es fehlt DATABASE_URL.');
    const d = await verbinden(DATABASE_URL);
    try { return await f(d); } finally { await d.ende(); }
  };
  if (name === 'sicherung-pruefen') {
    const s = await sicherungPruefen(datei(), schluessel());
    return `Die Sicherung vom ${s.zeit} ist vollständig: ${s.zeilen} Einträge, Version ${s.version}.`;
  }
  if (name === 'sicherung-zurueckspielen') {
    const r = await mitDb((d) => sicherungZurueck(d, datei(), schluessel(), werte.includes('--ersetzen')));
    return `Die Sicherung vom ${r.zeit} ist eingespielt: ${r.zeilen} Einträge.${r.vorher ? ` Der bisherige Stand liegt in der Datenbank im Schema ${r.vorher}.` : ''}`;
  }
  if (name === 'zweiter-faktor-aus') {
    const mail = (werte[0] ?? '').toLowerCase();
    return mitDb(async (d) => {
      const n = (await d.q('SELECT id FROM nutzer WHERE email = $1', [mail]))[0];
      if (!n) throw Error('Zu dieser E-Mail-Adresse gibt es kein Konto.');
      await d.tx((a) => zweitfaktorAus(a, n.id));
      return 'Der zweite Faktor ist ausgeschaltet.';
    });
  }
  throw Error('Unbekannter Befehl. Es gibt: sicherung-pruefen, sicherung-zurueckspielen, zweiter-faktor-aus.');
}
if (process.argv[2]) {
  try { console.log(await befehl(process.argv[2], process.argv.slice(3))); process.exit(0); } catch (e) { console.error((e as Error).message); process.exit(1); }
}

const schluessel = schluesselLesen(), ort = SICHERUNG_WEBDAV_URL ? ablageLesen(SICHERUNG_WEBDAV_URL) : undefined;
if (ort && !schluessel) throw Error('SICHERUNG_WEBDAV_URL braucht auch SICHERUNG_SCHLUESSEL.');
const db = DATABASE_URL ? await verbinden(DATABASE_URL) : null, code = EINRICHTUNGSCODE || neuerSchluessel().slice(0, 12);

if (db) {
  await schemaAktualisieren(db);
  if (!(await db.q('SELECT 1 FROM nutzer LIMIT 1')).length) console.log(`\n  Noch nicht eingerichtet. Einrichtungscode: ${code}\n`);
}
const post = db ? postLesen() : undefined;
const sicherung = db && schluessel ? sicherungStarten(db, {
  ordner: SICHERUNG_ORDNER, schluessel, ort, behalten: ganzeZahl(SICHERUNG_BEHALTEN), version: __VERSION__,
  melden: async (text) => { if (post) for (const n of await db.q('SELECT email FROM nutzer WHERE rolle = \'admin\' AND aktiv AND firma_id IN (SELECT firma_id FROM nutzer WHERE betreiber)')) await post.senden(n.email, 'Die Sicherung ist fehlgeschlagen', `Guten Tag,\n\ndie automatische Sicherung des Elektroplaners ist fehlgeschlagen:\n\n${text}\n\nEs wird stündlich neu versucht. Den Stand sehen Sie unter „Nutzer verwalten“, „Betrieb“:\n\n${post.url}/\n`); },
}) : undefined;
const empfaenger = empfaengerLesen(TELEMETRIE_URL), telemetrie = db && empfaenger ? telemetrieStarten(db, { empfaenger, version: __VERSION__, art: 'docker' }) : undefined;
if (db && (await db.q('SELECT count(*)::int AS n FROM firma'))[0].n > 1) console.log('In dieser Datenbank liegen mehrere Firmen aus einer früheren Version. Sie bleiben getrennt nutzbar, neue lassen sich nicht mehr anlegen.');
const server = await serverStarten({
  db, oberflaeche, port: +PORT, einrichtungscode: code, hinterProxy: HINTER_PROXY === 'ja',
  speicherMb: Number(SPEICHER_JE_FIRMA_MB) > 0 ? Number(SPEICHER_JE_FIRMA_MB) : undefined, zeitstempel: webadresse(ZEITSTEMPEL_URL),
  rechnen: rechnerStarten(new URL('./rechenthread.js', import.meta.url)),
  post, sicherung, telemetrie, rechtliches: { impressum: webadresse(IMPRESSUM_URL), datenschutz: webadresse(DATENSCHUTZ_URL) },
});
console.log(`Elektroplaner ${__VERSION__} auf Port ${server.port}, ${db ? 'mit Anmeldung' : 'ohne Datenbank: Projekte bleiben im Browser'}`);
for (const s of ['SIGINT', 'SIGTERM'] as const) process.once(s, () => { void Promise.all([server.beenden(), sicherung?.beenden()]).then(() => db?.ende()).then(() => process.exit(0)); setTimeout(() => process.exit(0), 5000).unref(); });
