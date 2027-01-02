/** Server für das Windows-Programm: Datenbank im Benutzerordner, erreichbar nur auf diesem Gerät. */
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SCHEMA_STAND, schemaAktualisieren } from './datenbank';
import { neuerSchluessel, pruefsumme } from './geheimnis';
import { verbindenLokal, type LokaleDatenbank } from './lokal';
import { rechnerStarten } from './rechner';
import { serverStarten } from './start';
import { empfaengerLesen, telemetrieStarten } from './telemetrie';
import { zweitfaktorAus } from './zweitfaktor';

/** So viele automatische Sicherungen bleiben liegen */
const BEHALTEN = 5;
const wege = (ordner: string) => ({ daten: join(ordner, 'datenbank'), neu: join(ordner, 'datenbank-neu'), bereit: join(ordner, 'datenbank-neu.bereit'), stand: join(ordner, 'stand.json'), sicherungen: join(ordner, 'sicherungen') });
const stempel = () => new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');

/** Erst in eine Nebendatei schreiben: Bricht der Strom weg, bleibt keine halbe Sicherung unter dem richtigen Namen */
export async function sicherSchreiben(ziel: string, inhalt: Uint8Array | string) {
  await writeFile(ziel + '.teil', inhalt, { flush: true });
  await rename(ziel + '.teil', ziel);
}

export interface Desktop {
  url: string;
  sichern(ziel: string): Promise<void>;
  /** Prüft die Datei und legt sie bereit. Getauscht wird beim nächsten Start, solange nichts die Datenbank benutzt. */
  zurueckspielen(quelle: string): Promise<void>;
  /** Adresse, unter der der Betreiber ein neues Passwort festlegt; null vor der Einrichtung */
  passwortLink(): Promise<string | null>;
  beenden(): Promise<void>;
}

export async function desktopStarten({ ordner, oberflaeche, port }: { ordner: string; oberflaeche: string; port: number }): Promise<Desktop> {
  const w = wege(ordner);
  await mkdir(w.sicherungen, { recursive: true });
  if (existsSync(w.bereit) && existsSync(w.neu)) {
    // Den bisherigen Stand nie löschen, nur beiseitelegen
    if (existsSync(w.daten)) await rename(w.daten, join(ordner, 'datenbank-alt-' + stempel()));
    await rename(w.neu, w.daten);
  }
  await rm(w.bereit, { force: true });
  const vorhanden = existsSync(w.daten), vorher = await readFile(w.stand, 'utf8').then((t) => JSON.parse(t).version as string, () => 'unbekannt');
  let db: LokaleDatenbank;
  try { db = await verbindenLokal(w.daten); } catch (e) { throw Error(`Die Datenbank ließ sich nicht öffnen. Ihre Daten liegen weiter in ${w.daten}.\n\n${(e as Error).message}`); }
  try {
    if (vorhanden && vorher !== __VERSION__) {
      await sicherSchreiben(join(w.sicherungen, `vor-${__VERSION__}-${stempel()}.tar.gz`), await db.sichern());
      const alt = (await readdir(w.sicherungen)).filter((f) => /^vor-.*\.tar\.gz$/.test(f)).sort((a, b) => a.slice(-26).localeCompare(b.slice(-26)));
      for (const f of alt.slice(0, -BEHALTEN)) await rm(join(w.sicherungen, f));
    }
    await schemaAktualisieren(db);
    await sicherSchreiben(w.stand, JSON.stringify({ version: __VERSION__ }));
    const code = neuerSchluessel(), leer = !(await db.q('SELECT 1 FROM nutzer LIMIT 1')).length;
    const empfaenger = empfaengerLesen(process.env.TELEMETRIE_URL), telemetrie = empfaenger ? telemetrieStarten(db, { empfaenger, version: __VERSION__, art: 'windows' }) : undefined;
    // Ein Thread kann nicht aus dem Programmarchiv starten, deshalb liegt der Ordner zusätzlich daneben
    const rechnen = rechnerStarten(new URL(new URL('./rechenthread.js', import.meta.url).href.replace('/app.asar/', '/app.asar.unpacked/')));
    const server = await serverStarten({ db, telemetrie, rechnen, oberflaeche, port, host: '127.0.0.1', einrichtungscode: code, lokal: true }), adresse = `http://127.0.0.1:${server.port}/`;
    return {
      url: adresse + (leer ? '#code=' + code : ''),
      sichern: async (ziel) => sicherSchreiben(ziel, await db.sichern()),
      async zurueckspielen(quelle) {
        const inhalt = await readFile(quelle), FREMD = 'Diese Datei ist keine Sicherung des Elektroplaners oder beschädigt.';
        await rm(w.bereit, { force: true });
        await rm(w.neu, { recursive: true, force: true });
        let stand = 0;
        try {
          const probe = await verbindenLokal(w.neu, inhalt);
          try { stand = (await probe.q('SELECT coalesce(max(nr), 0) AS nr FROM schema_stand'))[0].nr; await probe.q('SELECT count(*) FROM projekt'); } finally { await probe.ende(); }
        } catch { await rm(w.neu, { recursive: true, force: true }).catch(() => {}); throw Error(FREMD); }
        if (stand > SCHEMA_STAND) { await rm(w.neu, { recursive: true, force: true }); throw Error('Die Sicherung stammt aus einer neueren Version. Bitte zuerst das Programm aktualisieren.'); }
        await writeFile(w.bereit, '');
      },
      async passwortLink() {
        const n = (await db.q('SELECT id, firma_id FROM nutzer WHERE betreiber ORDER BY erstellt LIMIT 1'))[0];
        if (!n) return null;
        // Wer vor diesem Computer sitzt, hat die Daten ohnehin
        await db.tx((a) => zweitfaktorAus(a, n.id));
        const token = neuerSchluessel();
        await db.q("INSERT INTO einladung (token_hash, art, firma_id, nutzer_id, erstellt_von, laeuft_ab) VALUES ($1, 'passwort', $2, $3, $3, now() + interval '1 hour')", [pruefsumme(token), n.firma_id, n.id]);
        return `${adresse}#einladung=${token}`;
      },
      async beenden() { telemetrie?.beenden(); await Promise.race([server.beenden(), new Promise((ok) => setTimeout(ok, 1500))]); await db.ende(); },
    };
  } catch (e) { await db.ende().catch(() => {}); throw e; }
}
