/**
 * Verschlüsselte Sicherung der ganzen Datenbank, ohne Hilfsprogramme von PostgreSQL. Aufbau der Datei:
 * Kennung, Salz, dann Blöcke mit AES-256-GCM. Der letzte Block ist gekennzeichnet, so fällt auch eine abgeschnittene Datei auf.
 * Darin liegt gepackter Text: eine Kopfzeile, je Datensatz "Tabelle<Tab>JSON", am Ende die Anzahl je Tabelle.
 */
import { createCipheriv, createDecipheriv, randomBytes, scrypt } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import { request as ohneTls } from 'node:http';
import { request as mitTls } from 'node:https';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';
import { SCHEMA_STAND, schemaBis, type Abfrage, type Datenbank } from './datenbank';

/** In dieser Reihenfolge lassen sich die Zeilen wieder einfügen. Sitzungen und Sperren gehören bewusst nicht dazu. */
export const TABELLEN: Record<string, string> = {
  firma: 'id', nutzer: 'id', zweitfaktor_code: 'nutzer_id, hash', einladung: 'id', projekt: 'id', vorlage: 'projekt_id, id', freigabe: 'projekt_id, nutzer_id', version: 'projekt_id, nr', zustimmung: 'projekt_id, nr',
  kundenlink: 'projekt_id', geraetevorlage: 'id', messgeraet: 'id', dokument: 'firma_id, nr', dokument_foto: 'dokument_id, id', kette: 'firma_id, nr', zeitstempel: 'firma_id, nr', regelentwurf: 'firma_id', regelfassung: 'firma_id, nr', loeschung: 'firma_id',
};
export const NICHT_GESICHERT = ['sitzung', 'sperre', 'betrieb', 'schema_stand'];

const KENNUNG = Buffer.from('EPASICH1'), BLOCK = 1 << 20, SIEGEL = 16, TAG = 86_400_000, STUNDE = 3_600_000;
const FREMD = 'Diese Datei ist keine Sicherung des Elektroplaners, beschädigt, oder der Schlüssel passt nicht.';
const ableiten = (schluessel: string, salz: Buffer) => new Promise<Buffer>((ok, nein) => scrypt(schluessel.normalize('NFKC'), salz, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? nein(e) : ok(k))));
/** Je Datei gilt ein eigener Schlüssel, deshalb genügt die Nummer des Blocks */
const nummer = (i: number, letzter: boolean) => { const b = Buffer.alloc(12); b.writeUInt32BE(i, 4); b[11] = letzter ? 1 : 0; return b; };

export async function* verschluesseln(quelle: AsyncIterable<Buffer>, schluessel: string): AsyncGenerator<Buffer> {
  const salz = randomBytes(16), k = await ableiten(schluessel, salz);
  let rest = Buffer.alloc(0), i = 0;
  const block = (b: Buffer, letzter: boolean) => { const c = createCipheriv('aes-256-gcm', k, nummer(i++, letzter)); return Buffer.concat([c.update(b), c.final(), c.getAuthTag()]); };
  yield Buffer.concat([KENNUNG, salz]);
  for await (const t of quelle) {
    rest = Buffer.concat([rest, t]);
    while (rest.length > BLOCK) { yield block(rest.subarray(0, BLOCK), false); rest = rest.subarray(BLOCK); }
  }
  yield block(rest, true);
}
export async function* entschluesseln(quelle: AsyncIterable<Buffer>, schluessel: string): AsyncGenerator<Buffer> {
  const ANFANG = KENNUNG.length + 16;
  let rest = Buffer.alloc(0), i = 0, k: Buffer | undefined;
  const block = (b: Buffer, letzter: boolean) => {
    if (b.length < SIEGEL) throw Error(FREMD);
    const d = createDecipheriv('aes-256-gcm', k!, nummer(i++, letzter), { authTagLength: SIEGEL });
    d.setAuthTag(b.subarray(b.length - SIEGEL));
    try { return Buffer.concat([d.update(b.subarray(0, b.length - SIEGEL)), d.final()]); } catch { throw Error(FREMD); }
  };
  for await (const t of quelle) {
    rest = Buffer.concat([rest, t]);
    if (!k) {
      if (rest.length < ANFANG) continue;
      if (!rest.subarray(0, KENNUNG.length).equals(KENNUNG)) throw Error(FREMD);
      k = await ableiten(schluessel, rest.subarray(KENNUNG.length, ANFANG));
      rest = rest.subarray(ANFANG);
    }
    while (rest.length > BLOCK + SIEGEL) { yield block(rest.subarray(0, BLOCK + SIEGEL), false); rest = rest.subarray(BLOCK + SIEGEL); }
  }
  if (!k) throw Error(FREMD);
  yield block(rest, true);
}

/** Alle Zeilen in einem einzigen, in sich stimmigen Stand */
async function* auszug(a: Abfrage, version: string): AsyncGenerator<string> {
  yield JSON.stringify({ format: 'elektroplaner-sicherung', stand: SCHEMA_STAND, version, zeit: new Date().toISOString() }) + '\n';
  const anzahl: Record<string, number> = {};
  for (const [t, ordnung] of Object.entries(TABELLEN)) {
    anzahl[t] = 0;
    await a.q(`DECLARE auszug CURSOR FOR SELECT to_jsonb(x)::text AS z FROM ${t} x ORDER BY ${ordnung}`);
    // Wenige auf einmal: Eine Zeile mit Plan kann viele Megabyte haben
    for (let z = await a.q('FETCH 8 FROM auszug'); z.length; z = await a.q('FETCH 8 FROM auszug')) for (const { z: x } of z) { anzahl[t]++; yield `${t}\t${x}\n`; }
    await a.q('CLOSE auszug');
  }
  yield `ende\t${JSON.stringify(anzahl)}\n`;
}
export async function sicherungSchreiben(db: Datenbank, ziel: string, schluessel: string, version: string) {
  const teil = ziel + '.teil';
  try {
    await db.tx(async (a) => {
      await a.q('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
      await pipeline(Readable.from(auszug(a, version)), createGzip(), (q: AsyncIterable<Buffer>) => verschluesseln(q, schluessel), createWriteStream(teil, { mode: 0o600, flush: true }));
    });
    const stand = await sicherungPruefen(teil, schluessel);
    await rename(teil, ziel);
    return stand;
  } catch (e) { await rm(teil, { force: true }); throw e; }
}

/** Zeilen einer Sicherung. Prüft unterwegs Siegel, Kopf und am Ende die Anzahl. */
async function* zeilenLesen(datei: string, schluessel: string): AsyncGenerator<{ tabelle: string; json: string } | { kopf: { stand: number; version: string; zeit: string } }> {
  const gz = createGunzip(), fluss = pipeline(createReadStream(datei), (q: AsyncIterable<Buffer>) => entschluesseln(q, schluessel), gz);
  let fehler: unknown;
  fluss.catch((e) => { fehler = e; gz.destroy(e as Error); });
  const gelesen: Record<string, number> = Object.fromEntries(Object.keys(TABELLEN).map((t) => [t, 0]));
  let kopf = false, ende = '';
  try {
    for await (const zeile of createInterface({ input: gz, crlfDelay: Infinity })) {
      if (!kopf) {
        const k = JSON.parse(zeile);
        if (k.format !== 'elektroplaner-sicherung') throw Error(FREMD);
        kopf = true;
        yield { kopf: k };
        continue;
      }
      const i = zeile.indexOf('\t'), tabelle = zeile.slice(0, i), json = zeile.slice(i + 1);
      if (tabelle === 'ende') { ende = json; continue; }
      if (!Object.hasOwn(TABELLEN, tabelle) || ende) throw Error(FREMD);
      gelesen[tabelle]++;
      yield { tabelle, json };
    }
    await fluss;
  } catch (e) { throw fehler ?? e; } finally { gz.destroy(); }
  const soll = JSON.parse(ende || '{}');
  // Ältere Sicherungen kennen neuere Tabellen noch nicht
  if (!ende || Object.entries(gelesen).some(([t, n]) => n !== (soll[t] ?? 0))) throw Error('Die Sicherung ist unvollständig.');
}
/** Liest die Datei einmal ganz durch, ohne etwas zu ändern */
export async function sicherungPruefen(datei: string, schluessel: string) {
  let stand = { stand: 0, version: '', zeit: '' }, zeilen = 0;
  for await (const z of zeilenLesen(datei, schluessel)) if ('kopf' in z) stand = z.kopf; else zeilen++;
  return { ...stand, zeilen, groesse: (await stat(datei)).size };
}
/**
 * Spielt eine Sicherung ganz oder gar nicht ein. Ein vorhandener Stand wird nur mit `ersetzen` abgelöst
 * und bleibt unter dem zurückgegebenen Schemanamen in der Datenbank liegen.
 */
export async function sicherungZurueck(db: Datenbank, datei: string, schluessel: string, ersetzen = false) {
  const { stand, zeilen, zeit } = await sicherungPruefen(datei, schluessel);
  if (stand > SCHEMA_STAND) throw Error('Die Sicherung stammt aus einer neueren Version. Bitte zuerst die App aktualisieren.');
  return db.tx(async (a) => {
    await a.q('SELECT pg_advisory_xact_lock(471100)');
    let vorher: string | null = null;
    if ((await a.q("SELECT to_regclass('public.nutzer') IS NOT NULL AS da"))[0].da) {
      if ((await a.q('SELECT 1 FROM nutzer LIMIT 1')).length) {
        if (!ersetzen) throw Error('In der Datenbank gibt es schon Konten. Mit --ersetzen wird dieser Stand beiseitegelegt und durch die Sicherung abgelöst.');
        vorher = 'vorher_' + new Date().toISOString().slice(0, 19).replace(/\D/g, '');
        await a.q(`ALTER SCHEMA public RENAME TO ${vorher}`);
      } else await a.q('DROP SCHEMA public CASCADE');
      await a.q('CREATE SCHEMA public');
    }
    await schemaBis(a, stand);
    let sammlung: string[] = [], tabelle = '', laenge = 0;
    const weg = async () => {
      if (sammlung.length) await a.q(`INSERT INTO ${tabelle} SELECT * FROM jsonb_populate_recordset(NULL::${tabelle}, $1::jsonb)`, [`[${sammlung.join(',')}]`]);
      sammlung = [];
      laenge = 0;
    };
    for await (const z of zeilenLesen(datei, schluessel)) {
      if ('kopf' in z) continue;
      if (z.tabelle !== tabelle || laenge > 4e6 || sammlung.length >= 200) { await weg(); tabelle = z.tabelle; }
      sammlung.push(z.json);
      laenge += z.json.length;
    }
    await weg();
    await schemaBis(a);
    return { zeilen, zeit, vorher };
  });
}

/* Zweiter Ort: ein Ordner hinter WebDAV, zum Beispiel Nextcloud, Netzwerkspeicher oder Speicher beim Anbieter */

export interface Ablageort { url: URL; anmeldung?: string }
/** Nur verschlüsselt, sonst liefe das Passwort offen durchs Netz */
export function ablageLesen(adresse: string, unverschluesselt = false): Ablageort {
  const url = new URL(adresse.endsWith('/') ? adresse : adresse + '/');
  if (url.protocol !== 'https:' && !(unverschluesselt && url.protocol === 'http:')) throw Error('SICHERUNG_WEBDAV_URL muss mit https:// beginnen.');
  const anmeldung = url.username ? `${decodeURIComponent(url.username)}:${decodeURIComponent(url.password)}` : undefined;
  url.username = url.password = '';
  return { url, anmeldung };
}
function webdav(methode: string, ort: Ablageort, name: string, datei?: { weg: string; groesse: number }) {
  return new Promise<{ status: number; laenge: number }>((ok, nein) => {
    const url = new URL(encodeURIComponent(name), ort.url), r = (url.protocol === 'https:' ? mitTls : ohneTls)(url, { method: methode, auth: ort.anmeldung, timeout: 120_000, headers: datei ? { 'content-length': datei.groesse, 'content-type': 'application/octet-stream' } : {} }, (a) => {
      a.resume();
      a.on('end', () => ok({ status: a.statusCode ?? 0, laenge: Number(a.headers['content-length'] ?? NaN) }));
      a.on('error', nein);
    });
    r.on('timeout', () => r.destroy(Error('keine Antwort')));
    r.on('error', nein);
    if (datei) { const q = createReadStream(datei.weg); q.on('error', (e) => r.destroy(e)); q.pipe(r); } else r.end();
  });
}
async function hochladen(ort: Ablageort, name: string, weg: string) {
  const groesse = (await stat(weg)).size, p = await webdav('PUT', ort, name, { weg, groesse });
  if (p.status < 200 || p.status > 299) throw Error(`Der zweite Ort hat die Sicherung nicht angenommen (Antwort ${p.status}).`);
  const h = await webdav('HEAD', ort, name);
  if (h.status !== 200 || (!Number.isNaN(h.laenge) && h.laenge !== groesse)) throw Error('Am zweiten Ort ist die Sicherung nicht vollständig angekommen.');
}

/* Zeitplan */

export interface SicherungsStand {
  /** neu: gerade erst eingerichtet, fehlt: die letzte ist zu alt */
  lage: 'ok' | 'neu' | 'fehlt';
  laeuft: boolean; zweiterOrt: boolean; behalten: number;
  letzte?: { zeit: string; name: string; groesse: number; zeilen: number };
  /** Zuletzt am zweiten Ort angekommen */
  drueben?: string;
  fehler?: { zeit: string; text: string };
}
export interface SicherungsOptionen {
  ordner: string; schluessel: string; version: string; behalten?: number; ort?: Ablageort;
  /** Wird beim ersten Fehler nach einem Erfolg gerufen */
  melden?: (text: string) => Promise<unknown>;
  /** Für die Tests */
  takt?: number;
}
const DATEI = /^elektroplaner-\d{4}-\d\d-\d\d-\d{6}\.epa$/;
/** Sichert täglich nach 1 Uhr (UTC) und sofort, wenn die letzte Sicherung älter ist. Ein Fehler wird stündlich neu versucht. */
export function sicherungStarten(db: Datenbank, o: SicherungsOptionen) {
  const behalten = o.behalten ?? 30, beginn = Date.now();
  let lauf: Promise<void> | null = null;
  type Merker = Pick<SicherungsStand, 'letzte' | 'drueben' | 'fehler'>;
  const lesen = async (): Promise<Merker> => (await db.q("SELECT wert FROM betrieb WHERE k = 'sicherung'"))[0]?.wert ?? {};
  const merken = (m: Merker) => db.q("INSERT INTO betrieb VALUES ('sicherung', $1) ON CONFLICT (k) DO UPDATE SET wert = excluded.wert", [JSON.stringify(m)]);

  /** Der letzte Zeitpunkt, zu dem eine Sicherung fällig war */
  const seit = () => { const d = new Date(), soll = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 1); return soll > d.getTime() ? soll - TAG : soll; };
  async function sichern(vonHand: boolean) {
    const m = await lesen(), vorherGut = !m.fehler;
    try {
      await mkdir(o.ordner, { recursive: true });
      // Kam die heutige nur am zweiten Ort nicht an, genügt das Nachreichen. Sonst verdrängten stündliche Versuche die älteren.
      if (vonHand || !m.letzte || Date.parse(m.letzte.zeit) < seit() || !existsSync(join(o.ordner, m.letzte.name))) {
        const zeit = new Date().toISOString(), name = `elektroplaner-${zeit.slice(0, 10)}-${zeit.slice(11, 19).replace(/:/g, '')}.epa`;
        const s = await sicherungSchreiben(db, join(o.ordner, name), o.schluessel, o.version);
        m.letzte = { zeit, name, groesse: s.groesse, zeilen: s.zeilen };
        await merken(m);
        console.log(`Sicherung ${name} geschrieben und geprüft, ${s.zeilen} Einträge.`);
      }
      if (o.ort) { await hochladen(o.ort, m.letzte.name, join(o.ordner, m.letzte.name)); m.drueben = m.letzte.zeit; }
      // Erst aufräumen, wenn die neue sicher liegt
      const alt = (await readdir(o.ordner)).filter((f) => DATEI.test(f)).sort().slice(0, -behalten);
      for (const f of alt) {
        if (o.ort) { const r = await webdav('DELETE', o.ort, f); if (r.status > 299 && r.status !== 404) throw Error(`Eine alte Sicherung ließ sich am zweiten Ort nicht löschen (Antwort ${r.status}).`); }
        await rm(join(o.ordner, f));
      }
      delete m.fehler;
    } catch (e) {
      m.fehler = { zeit: new Date().toISOString(), text: (e as Error).message };
      console.error('Sicherung fehlgeschlagen:', m.fehler.text);
      if (vorherGut) await o.melden?.(m.fehler.text).catch((x: Error) => console.error('E-Mail nicht verschickt:', x.message));
    }
    await merken(m);
  }
  const starten = (vonHand: boolean) => (lauf ??= sichern(vonHand).catch((e: Error) => console.error('Sicherung:', e.message)).finally(() => { lauf = null; }));
  const faellig = async () => {
    const m = await lesen();
    if (m.fehler) return Date.now() - Date.parse(m.fehler.zeit) > STUNDE;
    return !m.letzte || Date.parse(m.letzte.zeit) < seit();
  };
  const schauen = () => void faellig().then((ja) => (ja ? starten(false) : undefined)).catch((e: Error) => console.error('Sicherung:', e.message));
  const uhr = setInterval(schauen, o.takt ?? 600_000);
  uhr.unref();
  schauen();
  return {
    jetzt: () => starten(true),
    async stand(): Promise<SicherungsStand> {
      const m = await lesen(), jung = (t?: string) => !!t && Date.now() - Date.parse(t) < 26 * STUNDE, ok = jung(m.letzte?.zeit) && (!o.ort || jung(m.drueben));
      return { ...m, lage: ok ? 'ok' : Date.now() - beginn < 2 * STUNDE ? 'neu' : 'fehlt', laeuft: !!lauf, zweiterOrt: !!o.ort, behalten };
    },
    async beenden() { clearInterval(uhr); await lauf; },
  };
}
