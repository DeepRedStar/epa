import { PGlite } from '@electric-sql/pglite';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { apiErstellen, type ApiOptionen } from '../server/api';
import { schemaAktualisieren, type Datenbank } from '../server/datenbank';
import { kettePruefen } from '../server/dokumente';
import { faelligeLoeschen } from '../server/firma';
import { ausPglite } from '../server/lokal';
import { ablageLesen, entschluesseln, NICHT_GESICHERT, sicherungPruefen, sicherungSchreiben, sicherungStarten, sicherungZurueck, TABELLEN, verschluesseln, type SicherungsStand } from '../server/sicherung';
import { base32, einmalcode, zaehlerJetzt } from '../server/zweitfaktor';
import { offeneAnschliessen } from '../src/modell/anschliessen';
import { beispielProjekt } from '../src/modell/projekt';
import { projektdateiLesen } from '../src/modell/projektdatei';
import { regelnPruefen } from '../src/rechnen/regeln';
import { fertigesProtokoll } from './protokollhilfe';

const regeln = { ...regelnPruefen(JSON.parse(readFileSync('public/regeln/regeln.json', 'utf8'))), platzhalter: false, stand: '2026-12-01', freigabe: { name: 'Pia', datum: '2026-12-02' } };
const PW = 'ein langes Passwort', SCHLUESSEL = 'nur für diese Tests gedacht', FENSTER = '1'.repeat(32), foto = { src: 'data:image/jpeg;base64,' + 'A'.repeat(400) };
const briefe: { an: string; betreff: string; text: string }[] = [], ordner = mkdtempSync(join(tmpdir(), 'epa-'));
const neueDb = async () => { const d = ausPglite(new PGlite()); await schemaAktualisieren(d); return d; };
let db: Datenbank, app: ReturnType<typeof apiErstellen>, lage: SicherungsStand['lage'] = 'ok', ip = 0;
const optionen = (): ApiOptionen => ({
  version: '0.45.0', einrichtungscode: 'geheim', adresse: () => `10.0.0.${ip}`, regeln: () => regeln, probeTage: 30,
  post: { senden: async (an, betreff, text) => { briefe.push({ an, betreff, text }); }, url: 'https://app.test', registrierung: true },
  sicherung: { stand: async () => ({ lage, laeuft: false, zweiterOrt: false, behalten: 30 }), jetzt: async () => {} },
});
class Besucher {
  keks = '';
  roh(methode: string, pfad: string, daten?: unknown) {
    return app.request(pfad, { method: methode, body: daten === undefined ? undefined : JSON.stringify(daten), headers: { host: 'app.test', cookie: this.keks, ...(daten === undefined ? {} : { 'content-type': 'application/json' }) } });
  }
  async ruf(methode: string, pfad: string, daten?: unknown) {
    const r = await this.roh(methode, pfad, daten), k = r.headers.get('set-cookie');
    if (k) this.keks = k.split(';')[0];
    return { status: r.status, d: (await r.json()) as any };
  }
}
const chef = new Besucher(), kunde = new Besucher(), azubi = new Besucher();
let firma = '', projekt = '';
const inTagen = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);
const setzen = (d: object) => chef.ruf('PATCH', '/firmen/' + firma, d);

beforeAll(async () => {
  db = await neueDb();
  app = apiErstellen(db, optionen());
  await chef.ruf('POST', '/einrichten', { code: 'geheim', firma: 'Hoster', name: 'Chef', email: 'chef@test.de', passwort: PW });
  const { d } = await chef.ruf('POST', '/einladungen', { art: 'firma' });
  await kunde.ruf('POST', '/einladung/annehmen', { token: d.token, firma: 'Elektro Kunde', name: 'Kim', email: 'kim@test.de', passwort: PW });
  const e = (await kunde.ruf('POST', '/einladungen', { rolle: 'mitarbeiter' })).d;
  await azubi.ruf('POST', '/einladung/annehmen', { token: e.token, name: 'Azubi', email: 'azubi@test.de', passwort: PW });
  firma = (await chef.ruf('GET', '/firmen')).d.find((f: any) => !f.eigene).id;
  projekt = (await kunde.ruf('POST', '/projekte', { daten: { ...beispielProjekt(), name: 'Haus/Müller: "1"' }, schritt: 'devices' })).d.id;
});
afterAll(async () => { await db.ende(); rmSync(ordner, { recursive: true, force: true }); });

describe('Nutzungszeitraum', () => {
  it('neue Firmen starten mit dem Testzeitraum, die des Betreibers ist unbegrenzt', async () => {
    const f = (await chef.ruf('GET', '/firmen')).d;
    expect(f.find((x: any) => x.eigene)).toMatchObject({ bis: null, probe: false, nurLesen: false });
    expect(f.find((x: any) => x.id === firma)).toMatchObject({ probe: true, nurLesen: false });
    expect([29, 30, 31].map(inTagen)).toContain(f.find((x: any) => x.id === firma).bis);
    expect((await kunde.ruf('GET', '/status')).d.nutzer.frist).toMatchObject({ probe: true, nurLesen: false });
    expect((await chef.ruf('GET', '/status')).d.nutzer.frist).toBeUndefined();
  });
  it('setzt nur der Betreiber, und nicht für sich selbst', async () => {
    expect((await kunde.ruf('PATCH', '/firmen/' + firma, { bis: '2099-01-01' })).status).toBe(403);
    expect((await chef.ruf('PATCH', '/firmen/' + (await chef.ruf('GET', '/firmen')).d.find((f: any) => f.eigene).id, { bis: '2020-01-01' })).status).toBe(409);
    for (const bis of ['2026-02-30', '31.12.2026', 5]) expect((await setzen({ bis })).status).toBe(400);
    expect((await setzen({ speicherMb: 0 })).status).toBe(400);
  });
  it('danach bleibt Lesen und Mitnehmen, aber kein Ändern', async () => {
    expect((await setzen({ bis: inTagen(-2), probe: false })).status).toBe(200);
    expect((await kunde.ruf('GET', '/status')).d.nutzer.frist.nurLesen).toBe(true);
    expect((await kunde.ruf('GET', '/projekte/' + projekt)).d.bearbeiten).toBe(false);
    for (const [m, p, d] of [['POST', '/projekte', { daten: beispielProjekt() }], ['PUT', '/projekte/' + projekt, { daten: beispielProjekt(), version: 1, fenster: FENSTER }], ['DELETE', '/projekte/' + projekt], ['POST', '/einladungen', { rolle: 'admin' }], ['PUT', '/firma', { telefon: '1' }], ['PUT', `/projekte/${projekt}/vorlagen/a`, foto]] as const) {
      const r = await kunde.ruf(m, p, d);
      expect([p, r.status]).toEqual([p, 402]);
    }
    expect((await kunde.ruf('POST', `/projekte/${projekt}/sperre`, { art: 'holen', fenster: FENSTER })).d).toMatchObject({ meine: false, bearbeiten: false });
    const zip = await kunde.roh('GET', '/firma/daten.zip');
    expect(zip.status).toBe(200);
    expect((await kunde.ruf('GET', '/firma/daten.zip')).status).toBe(429); // nur einer gleichzeitig
    await zip.body!.cancel();
    expect((await kunde.ruf('POST', '/ich/passwort', { alt: PW, neu: PW })).status).toBe(200);
  });
  it('nach der Verlängerung geht es weiter, Sperren lässt den Zeitraum stehen', async () => {
    await setzen({ bis: inTagen(400) });
    await setzen({ gesperrt: true });
    await setzen({ gesperrt: false });
    expect((await chef.ruf('GET', '/firmen')).d.find((x: any) => x.id === firma)).toMatchObject({ bis: inTagen(400), probe: false, gesperrt: false });
    expect((await kunde.ruf('POST', `/projekte/${projekt}/sperre`, { art: 'holen', fenster: FENSTER })).d.meine).toBe(true);
    await setzen({ bis: null });
    expect((await kunde.ruf('GET', '/status')).d.nutzer.frist).toBeUndefined();
  });
});

describe('Zweiter Faktor', () => {
  let geheimnis = '', codes: string[] = [];
  it('rechnet wie in RFC 6238 vorgegeben', () => {
    const g = base32(Buffer.from('12345678901234567890'));
    expect([59, 1111111109, 1234567890].map((t) => einmalcode(g, Math.floor(t / 30)))).toEqual(['287082', '081804', '005924']);
  });
  it('lässt sich nur mit Passwort und passendem Code einschalten', async () => {
    expect((await kunde.ruf('POST', '/ich/zweitfaktor', { passwort: 'falsch' })).status).toBe(403);
    const r = await kunde.ruf('POST', '/ich/zweitfaktor', { passwort: PW });
    geheimnis = r.d.geheimnis;
    expect(r.d.adresse).toContain('secret=' + geheimnis);
    expect((await kunde.ruf('POST', '/ich/zweitfaktor/ein', { code: '000' })).status).toBe(400);
    codes = (await kunde.ruf('POST', '/ich/zweitfaktor/ein', { code: einmalcode(geheimnis, zaehlerJetzt() - 1) })).d.ersatzcodes;
    expect(codes).toHaveLength(10);
    expect((await kunde.ruf('GET', '/status')).d.nutzer.zweitfaktor).toBe(true);
    expect(JSON.stringify(await db.q('SELECT * FROM zweitfaktor_code'))).not.toContain(codes[0].replace('-', ''));
  });
  it('fragt beim Anmelden nach dem Code, jeder gilt nur einmal', async () => {
    const b = new Besucher(), an = (code?: string) => b.ruf('POST', '/anmelden', { email: 'kim@test.de', passwort: PW, code });
    expect((await an()).d).toEqual({ zweitfaktor: true });
    expect(b.keks).toBe('');
    expect((await an(einmalcode(geheimnis, zaehlerJetzt() - 1))).status).toBe(401); // beim Einschalten verbraucht
    const c = einmalcode(geheimnis, zaehlerJetzt());
    expect((await an(c.slice(0, 3) + ' ' + c.slice(3))).d).toEqual({ ok: true });
    expect((await an(c)).status).toBe(401);
    expect((await an(codes[0].toLowerCase())).d).toEqual({ ok: true });
    expect((await an(codes[0])).status).toBe(401);
    expect((await b.ruf('POST', '/anmelden', { email: 'kim@test.de', passwort: 'falsch', code: codes[1] })).d.fehler).toContain('Passwort');
  });
  it('ein Passwort-Link umgeht ihn nicht', async () => {
    ip = 2;
    const id = (await kunde.ruf('GET', '/status')).d.nutzer.id, { token } = (await kunde.ruf('POST', `/nutzer/${id}/passwortlink`, {})).d, b = new Besucher();
    expect((await b.ruf('POST', '/einladung/pruefen', { token })).d.zweitfaktor).toBe(true);
    expect((await b.ruf('POST', '/einladung/annehmen', { token, passwort: PW })).status).toBe(403);
    expect((await b.ruf('POST', '/einladung/annehmen', { token, passwort: PW, code: codes[2] })).status).toBe(200);
    kunde.keks = b.keks;
  });
  it('Ausschalten braucht Passwort und Code, ein Admin darf es nur für andere', async () => {
    const id = (await kunde.ruf('GET', '/status')).d.nutzer.id;
    expect((await kunde.ruf('PATCH', '/nutzer/' + id, { zweitfaktorAus: true })).status).toBe(409);
    expect((await kunde.ruf('POST', '/ich/zweitfaktor/aus', { passwort: PW, code: '111' })).status).toBe(403);
    expect((await kunde.ruf('POST', '/ich/zweitfaktor/aus', { passwort: PW, code: codes[3] })).status).toBe(200);
    expect(await db.q('SELECT 1 FROM zweitfaktor_code')).toHaveLength(0);
    const g = (await azubi.ruf('POST', '/ich/zweitfaktor', { passwort: PW })).d.geheimnis;
    await azubi.ruf('POST', '/ich/zweitfaktor/ein', { code: einmalcode(g, zaehlerJetzt()) });
    const a = (await kunde.ruf('GET', '/firma')).d.nutzer.find((n: any) => n.name === 'Azubi');
    expect(a.zweitfaktor).toBe(true);
    expect((await kunde.ruf('PATCH', '/nutzer/' + a.id, { zweitfaktorAus: true })).status).toBe(200);
    expect((await new Besucher().ruf('POST', '/anmelden', { email: 'azubi@test.de', passwort: PW })).d).toEqual({ ok: true });
  });
});

/** Zerlegt ein ZIP ohne Verdichtung */
function zipLesen(b: Buffer) {
  const r: Record<string, Buffer> = {};
  for (let i = 0; b.readUInt32LE(i) === 0x04034b50;) { const n = b.readUInt16LE(i + 26), l = b.readUInt32LE(i + 18); r[b.subarray(i + 30, i + 30 + n).toString()] = b.subarray(i + 30 + n, i + 30 + n + l); i += 30 + n + l; }
  return r;
}

describe('Firma mitnehmen und löschen', () => {
  const dokument = async () => {
    const S = beispielProjekt();
    offeneAnschliessen(S);
    S.name = 'Haus/Müller: "1"';
    S.geschosse[0].bg = { id: 'plan1', k: 'img', w: 10, h: 10, s: 1, on: true, off: [] };
    const x = fertigesProtokoll(S, regeln);
    const { version } = (await kunde.ruf('GET', '/projekte/' + projekt)).d, r = await kunde.ruf('PUT', '/projekte/' + projekt, { daten: S, schritt: 'protokolle', version, fenster: FENSTER });
    expect(r.status).toBe(200);
    const d = await kunde.ruf('POST', `/projekte/${projekt}/dokumente`, { protokoll: x.id, version: r.d.version, fenster: FENSTER });
    expect(d).toMatchObject({ status: 200 });
  };
  it('der Platz je Firma zählt auch abgeschlossene Dokumente und lässt sich einzeln begrenzen', async () => {
    const ich = (await kunde.ruf('GET', '/status')).d.nutzer.id;
    await kunde.ruf('PATCH', '/nutzer/' + ich, { pruefer: true, qualifikation: 'Meister' });
    await dokument();
    expect((await kunde.ruf('PUT', `/projekte/${projekt}/vorlagen/plan1`, foto)).status).toBe(200);
    const { belegt } = (await kunde.ruf('GET', '/firma')).d.stand;
    expect(belegt).toBeGreaterThan(10_000);
    await db.q('UPDATE vorlage SET groesse = 2000000');
    await setzen({ speicherMb: 1 });
    expect((await kunde.ruf('PUT', `/projekte/${projekt}/vorlagen/b`, foto)).d.fehler).toContain('1 MB');
    expect((await kunde.ruf('PUT', `/projekte/${projekt}/vorlagen/plan1`, foto)).status).toBe(200); // kleiner werden geht immer
    await setzen({ speicherMb: null });
  });
  it('das Archiv enthält alles und lässt sich wieder öffnen', async () => {
    expect((await azubi.ruf('GET', '/firma/daten.zip')).status).toBe(403);
    const d = zipLesen(Buffer.from(await (await kunde.roh('GET', '/firma/daten.zip')).arrayBuffer())), namen = Object.keys(d);
    const p = namen.filter((n) => n.startsWith('projekte/'));
    expect(p).toEqual(['projekte/001 Haus Müller 1.elektroplan.json']);
    const gelesen = projektdateiLesen(d[p[0]].toString(), '0.45.0', (i) => 'neu' + i);
    expect(gelesen).toMatchObject({ fehlend: 0, dateien: { neu0: foto } });
    expect(namen).toEqual(expect.arrayContaining(['LIESMICH.txt', 'firma.json', 'abgeschlossen/kette.csv', 'abgeschlossen/dokumente/001.json', 'abgeschlossen/dokumente/001.html']));
    const f = d['firma.json'].toString();
    expect(JSON.parse(f).nutzer).toHaveLength(2);
    expect(f).not.toMatch(/scrypt1|passwort|zf_/);
    expect(f).not.toContain('Hoster');
  });
  it('löschen erst nach dem Mitnehmen, mit Passwort und Namen, und es lässt sich zurücknehmen', async () => {
    await dokument();
    const weg = (d: object) => kunde.ruf('POST', '/firma/loeschen', { passwort: PW, name: 'Elektro Kunde', ...d });
    expect((await weg({ passwort: 'x' })).status).toBe(403);
    expect((await weg({ name: 'Hoster' })).status).toBe(400);
    expect((await weg({})).d.fehler).toContain('mitgenommen');
    await (await kunde.roh('GET', '/firma/daten.zip')).arrayBuffer();
    expect((await weg({})).status).toBe(200);
    expect((await weg({})).status).toBe(409);
    expect(briefe.at(-1)).toMatchObject({ an: 'kim@test.de', betreff: 'Ihre Firma wird gelöscht' });
    expect((await kunde.ruf('POST', '/projekte', { daten: beispielProjekt() })).status).toBe(402);
    expect(await faelligeLoeschen(db)).toBe(0);
    expect((await kunde.ruf('DELETE', '/firma/loeschen')).status).toBe(200);
    expect((await chef.ruf('POST', '/firma/loeschen', { passwort: PW, name: 'Hoster' })).status).toBe(409);
  });
  it('vor Ablauf der Wartezeit verhindert die Datenbank das Löschen weiterhin', async () => {
    for (const t of ['dokument', 'kette']) await expect(db.q(`DELETE FROM ${t} WHERE firma_id = $1`, [firma])).rejects.toThrow('Abgeschlossene');
  });
  it('der Betreiber kann eine Firma löschen, die Firma kann das nicht aufheben', async () => {
    const { d } = await chef.ruf('POST', '/einladungen', { art: 'firma' }), b = new Besucher();
    await b.ruf('POST', '/einladung/annehmen', { token: d.token, firma: 'Zweite', name: 'Z', email: 'z@test.de', passwort: PW });
    const id = (await chef.ruf('GET', '/firmen')).d.find((f: any) => f.name === 'Zweite').id;
    expect((await b.ruf('POST', `/firmen/${firma}/loeschen`, { passwort: PW, name: 'Elektro Kunde' })).status).toBe(403);
    expect((await chef.ruf('POST', `/firmen/${id}/loeschen`, { passwort: PW, name: 'Zweite' })).status).toBe(200);
    expect((await b.ruf('DELETE', '/firma/loeschen')).status).toBe(409);
    expect((await chef.ruf('DELETE', `/firmen/${id}/loeschen`)).status).toBe(200);
    expect((await b.ruf('GET', '/status')).d.nutzer.frist.loeschenAm).toBeNull();
  });
});

// Jede Datenbank im Speicher braucht beim Anlegen einen Moment, auf ausgelasteten Rechnern mehrere Sekunden
describe('Sicherung', { timeout: 30_000 }, () => {
  const datei = join(ordner, 'a.epa');
  it('kennt jede Tabelle der Datenbank', async () => {
    const t = (await db.q("SELECT table_name AS n FROM information_schema.tables WHERE table_schema = 'public'")).map((x) => x.n).sort();
    expect([...Object.keys(TABELLEN), ...NICHT_GESICHERT].sort()).toEqual(t);
  });
  it('verschlüsselt über Blockgrenzen hinweg und merkt jede Änderung', async () => {
    const alles = async (g: AsyncIterable<Buffer>) => { const t: Buffer[] = []; for await (const x of g) t.push(x); return Buffer.concat(t); };
    const von = async function* (b: Buffer, n = 70_000) { for (let i = 0; i < b.length; i += n) yield b.subarray(i, i + n); };
    for (const n of [0, 1, 1 << 20, (1 << 20) + 1, 2 << 20]) {
      const klar = Buffer.alloc(n, 'abc'), zu = await alles(verschluesseln(von(klar), SCHLUESSEL));
      expect((await alles(entschluesseln(von(zu), SCHLUESSEL))).equals(klar)).toBe(true);
      await expect(alles(entschluesseln(von(zu.subarray(0, zu.length - 1)), SCHLUESSEL))).rejects.toThrow();
      if (n > 1 << 20) await expect(alles(entschluesseln(von(zu.subarray(0, 24 + (1 << 20) + 16)), SCHLUESSEL))).rejects.toThrow('beschädigt');
    }
  });
  it('spielt denselben Stand in eine leere Datenbank zurück, Dokumentenkette inbegriffen', async () => {
    const s = await sicherungSchreiben(db, datei, SCHLUESSEL, '0.45.0');
    expect(s.zeilen).toBeGreaterThan(10);
    expect(readFileSync(datei).includes('Elektro Kunde')).toBe(false);
    await expect(sicherungPruefen(datei, SCHLUESSEL + '!')).rejects.toThrow('Schlüssel');
    const ziel = await neueDb();
    expect(await sicherungZurueck(ziel, datei, SCHLUESSEL)).toMatchObject({ zeilen: s.zeilen, vorher: null });
    for (const [t, o] of Object.entries(TABELLEN)) {
      const sql = `SELECT to_jsonb(x)::text AS z FROM ${t} x ORDER BY ${o}`;
      expect([t, await ziel.q(sql)]).toEqual([t, await db.q(sql)]);
    }
    expect((await kettePruefen(ziel, firma)).fehler).toEqual([]);
    await expect(ziel.q('DELETE FROM kette')).rejects.toThrow('Abgeschlossene');
    await expect(sicherungZurueck(ziel, datei, SCHLUESSEL)).rejects.toThrow('--ersetzen');
    const r = await sicherungZurueck(ziel, datei, SCHLUESSEL, true);
    expect((await ziel.q(`SELECT count(*)::int AS n FROM ${r.vorher}.nutzer`))[0].n).toBe(4);
    expect((await ziel.q('SELECT count(*)::int AS n FROM nutzer'))[0].n).toBe(4);
    await ziel.ende();
  });
  it('eine beschädigte Datei ändert nichts', async () => {
    const b = readFileSync(datei);
    b[b.length >> 1] ^= 1;
    writeFileSync(join(ordner, 'kaputt.epa'), b);
    const ziel = await neueDb();
    await expect(sicherungZurueck(ziel, join(ordner, 'kaputt.epa'), SCHLUESSEL)).rejects.toThrow('beschädigt');
    expect(await ziel.q('SELECT 1 FROM firma')).toHaveLength(0);
    await ziel.ende();
  });
  describe('am zweiten Ort', () => {
    const drueben = new Map<string, Buffer>();
    let server: Server, adresse = '', voll = false;
    beforeAll(async () => {
      server = createServer((q, a) => {
        const name = decodeURIComponent(q.url!.split('/').at(-1)!), teile: Buffer[] = [];
        if (q.headers.authorization !== 'Basic ' + Buffer.from('n@x:p w').toString('base64')) { a.writeHead(401).end(); return; }
        q.on('data', (t) => teile.push(t));
        q.on('end', () => {
          if (q.method === 'PUT') { if (voll) { a.writeHead(507).end(); return; } drueben.set(name, Buffer.concat(teile)); a.writeHead(201).end(); return; }
          if (q.method === 'DELETE') { a.writeHead(drueben.delete(name) ? 204 : 404).end(); return; }
          const d = drueben.get(name);
          a.writeHead(d ? 200 : 404, { 'content-length': d?.length ?? 0 }).end();
        });
      });
      await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
      adresse = `http://n%40x:p%20w@127.0.0.1:${(server.address() as { port: number }).port}/ordner`;
    });
    afterAll(() => { server.close(); });
    it('lädt hoch, meldet Fehler einmal und räumt an beiden Orten auf', async () => {
      expect(() => ablageLesen(adresse)).toThrow('https');
      const weg = join(ordner, 'taeglich'), meldungen: string[] = [];
      voll = true;
      const s = sicherungStarten(db, { ordner: weg, schluessel: SCHLUESSEL, version: '0.45.0', behalten: 2, ort: ablageLesen(adresse, true), melden: async (t) => meldungen.push(t) });
      await new Promise((ok) => setTimeout(ok, 50));
      await s.jetzt();
      expect(await s.stand()).toMatchObject({ lage: 'neu', fehler: { text: expect.stringContaining('507') } });
      await new Promise((ok) => setTimeout(ok, 1100));
      await s.jetzt();
      expect(meldungen).toHaveLength(1);
      voll = false;
      for (let i = 0; i < 3; i++) { await new Promise((ok) => setTimeout(ok, 1100)); await s.jetzt(); }
      const hier = readdirSync(weg).sort();
      expect(hier).toHaveLength(2);
      expect([...drueben.keys()].sort()).toEqual(hier);
      expect(drueben.get(hier[1])!.equals(readFileSync(join(weg, hier[1])))).toBe(true);
      const stand = await s.stand();
      expect(stand.lage).toBe('ok');
      expect(stand.fehler).toBeUndefined();
      await s.beenden();
    });
  });
});

describe('Überwachung', () => {
  it('meldet 200 oder 503 und verrät nichts über die Daten', async () => {
    const b = new Besucher();
    expect(await b.ruf('GET', '/gesund')).toEqual({ status: 200, d: { ok: true, datenbank: true, sicherung: 'ok' } });
    lage = 'fehlt';
    expect((await b.ruf('GET', '/gesund')).status).toBe(503);
    lage = 'ok';
    expect((await kunde.ruf('GET', '/betrieb')).status).toBe(403);
    expect((await chef.ruf('GET', '/betrieb')).d).toMatchObject({ firmen: 3, probeTage: 30, sicherung: { lage: 'ok' } });
  });
});

it('löscht nach der Wartezeit alles und behält nur einen Beleg ohne Namen', async () => {
  await (await kunde.roh('GET', '/firma/daten.zip')).arrayBuffer();
  await kunde.ruf('POST', '/firma/loeschen', { passwort: PW, name: 'Elektro Kunde' });
  await db.q("UPDATE firma SET loeschen_am = loeschen_am - 30 WHERE id = $1", [firma]);
  expect(await faelligeLoeschen(db)).toBe(1);
  expect((await kunde.ruf('GET', '/projekte')).status).toBe(401);
  for (const t of ['dokument', 'dokument_foto', 'kette', 'projekt', 'vorlage']) expect([t, await db.q(`SELECT 1 FROM ${t}`)]).toEqual([t, []]);
  expect((await chef.ruf('GET', '/firmen')).d).toHaveLength(2);
  const [l] = await db.q('SELECT * FROM loeschung');
  expect(l).toMatchObject({ firma_id: firma, dokumente: 2 });
  expect(JSON.stringify(l)).not.toContain('Kunde');
});
