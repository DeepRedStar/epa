import { PGlite } from '@electric-sql/pglite';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { apiErstellen, type ApiOptionen } from '../server/api';
import { schemaAktualisieren, type Datenbank } from '../server/datenbank';
import { kettePruefen } from '../server/dokumente';
import { ausPglite } from '../server/lokal';
import { ablageLesen, entschluesseln, NICHT_GESICHERT, sicherungPruefen, sicherungSchreiben, sicherungStarten, sicherungZurueck, TABELLEN, verschluesseln, type SicherungsStand } from '../server/sicherung';
import { empfaengerLesen, fehlerBereinigen, telemetrieStarten } from '../server/telemetrie';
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
  version: '0.45.0', einrichtungscode: 'geheim', adresse: () => `10.0.0.${ip}`, regeln: () => regeln,
  post: { senden: async (an, betreff, text) => { briefe.push({ an, betreff, text }); }, url: 'https://app.test' },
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
const kim = new Besucher(), azubi = new Besucher();
let firma = '', projekt = '';

beforeAll(async () => {
  db = await neueDb();
  app = apiErstellen(db, optionen());
  await kim.ruf('POST', '/einrichten', { code: 'geheim', firma: 'Elektro Kunde', name: 'Kim', email: 'kim@test.de', passwort: PW });
  const e = (await kim.ruf('POST', '/einladungen', { rolle: 'mitarbeiter' })).d;
  await azubi.ruf('POST', '/einladung/annehmen', { token: e.token, name: 'Azubi', email: 'azubi@test.de', passwort: PW });
  firma = (await db.q('SELECT id FROM firma'))[0].id;
  projekt = (await kim.ruf('POST', '/projekte', { daten: { ...beispielProjekt(), name: 'Haus/Müller: "1"' }, schritt: 'devices' })).d.id;
});
afterAll(async () => { await db.ende(); rmSync(ordner, { recursive: true, force: true }); });

describe('Zweiter Faktor', () => {
  let geheimnis = '', codes: string[] = [];
  it('rechnet wie in RFC 6238 vorgegeben', () => {
    const g = base32(Buffer.from('12345678901234567890'));
    expect([59, 1111111109, 1234567890].map((t) => einmalcode(g, Math.floor(t / 30)))).toEqual(['287082', '081804', '005924']);
  });
  it('lässt sich nur mit Passwort und passendem Code einschalten', async () => {
    expect((await kim.ruf('POST', '/ich/zweitfaktor', { passwort: 'falsch' })).status).toBe(403);
    const r = await kim.ruf('POST', '/ich/zweitfaktor', { passwort: PW });
    geheimnis = r.d.geheimnis;
    expect(r.d.adresse).toContain('secret=' + geheimnis);
    expect((await kim.ruf('POST', '/ich/zweitfaktor/ein', { code: '000' })).status).toBe(400);
    codes = (await kim.ruf('POST', '/ich/zweitfaktor/ein', { code: einmalcode(geheimnis, zaehlerJetzt() - 1) })).d.ersatzcodes;
    expect(codes).toHaveLength(10);
    expect((await kim.ruf('GET', '/status')).d.nutzer.zweitfaktor).toBe(true);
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
    const id = (await kim.ruf('GET', '/status')).d.nutzer.id, { token } = (await kim.ruf('POST', `/nutzer/${id}/passwortlink`, {})).d, b = new Besucher();
    expect((await b.ruf('POST', '/einladung/pruefen', { token })).d.zweitfaktor).toBe(true);
    expect((await b.ruf('POST', '/einladung/annehmen', { token, passwort: PW })).status).toBe(403);
    expect((await b.ruf('POST', '/einladung/annehmen', { token, passwort: PW, code: codes[2] })).status).toBe(200);
    kim.keks = b.keks;
  });
  it('Ausschalten braucht Passwort und Code, ein Admin darf es nur für andere', async () => {
    const id = (await kim.ruf('GET', '/status')).d.nutzer.id;
    expect((await kim.ruf('PATCH', '/nutzer/' + id, { zweitfaktorAus: true })).status).toBe(409);
    expect((await kim.ruf('POST', '/ich/zweitfaktor/aus', { passwort: PW, code: '111' })).status).toBe(403);
    expect((await kim.ruf('POST', '/ich/zweitfaktor/aus', { passwort: PW, code: codes[3] })).status).toBe(200);
    expect(await db.q('SELECT 1 FROM zweitfaktor_code')).toHaveLength(0);
    const g = (await azubi.ruf('POST', '/ich/zweitfaktor', { passwort: PW })).d.geheimnis;
    await azubi.ruf('POST', '/ich/zweitfaktor/ein', { code: einmalcode(g, zaehlerJetzt()) });
    const a = (await kim.ruf('GET', '/firma')).d.nutzer.find((n: any) => n.name === 'Azubi');
    expect(a.zweitfaktor).toBe(true);
    expect((await kim.ruf('PATCH', '/nutzer/' + a.id, { zweitfaktorAus: true })).status).toBe(200);
    expect((await new Besucher().ruf('POST', '/anmelden', { email: 'azubi@test.de', passwort: PW })).d).toEqual({ ok: true });
  });
});

/** Zerlegt ein ZIP ohne Verdichtung */
function zipLesen(b: Buffer) {
  const r: Record<string, Buffer> = {};
  for (let i = 0; b.readUInt32LE(i) === 0x04034b50;) { const n = b.readUInt16LE(i + 26), l = b.readUInt32LE(i + 18); r[b.subarray(i + 30, i + 30 + n).toString()] = b.subarray(i + 30 + n, i + 30 + n + l); i += 30 + n + l; }
  return r;
}

describe('Daten der Firma', () => {
  const dokument = async () => {
    const S = beispielProjekt();
    offeneAnschliessen(S);
    S.name = 'Haus/Müller: "1"';
    S.geschosse[0].bg = { id: 'plan1', k: 'img', w: 10, h: 10, s: 1, on: true, off: [] };
    const x = fertigesProtokoll(S, regeln);
    const { version } = (await kim.ruf('GET', '/projekte/' + projekt)).d, r = await kim.ruf('PUT', '/projekte/' + projekt, { daten: S, schritt: 'protokolle', version, fenster: FENSTER });
    expect(r.status).toBe(200);
    const d = await kim.ruf('POST', `/projekte/${projekt}/dokumente`, { protokoll: x.id, version: r.d.version, fenster: FENSTER });
    expect(d).toMatchObject({ status: 200 });
  };
  it('der Platz zählt auch abgeschlossene Dokumente und lässt sich begrenzen', async () => {
    const ich = (await kim.ruf('GET', '/status')).d.nutzer.id;
    await kim.ruf('PATCH', '/nutzer/' + ich, { pruefer: true, qualifikation: 'Meister' });
    await dokument();
    expect((await kim.ruf('PUT', `/projekte/${projekt}/vorlagen/plan1`, foto)).status).toBe(200);
    const { belegt } = (await kim.ruf('GET', '/firma')).d.stand;
    expect(belegt).toBeGreaterThan(10_000);
    await db.q('UPDATE vorlage SET groesse = 2000000');
    app = apiErstellen(db, { ...optionen(), speicherMb: 1 });
    expect((await kim.ruf('PUT', `/projekte/${projekt}/vorlagen/b`, foto)).d.fehler).toContain('1 MB');
    expect((await kim.ruf('PUT', `/projekte/${projekt}/vorlagen/plan1`, foto)).status).toBe(200); // kleiner werden geht immer
    app = apiErstellen(db, optionen());
  });
  it('das Archiv enthält alles und lässt sich wieder öffnen', async () => {
    expect((await azubi.ruf('GET', '/firma/daten.zip')).status).toBe(403);
    const d = zipLesen(Buffer.from(await (await kim.roh('GET', '/firma/daten.zip')).arrayBuffer())), namen = Object.keys(d);
    const p = namen.filter((n) => n.startsWith('projekte/'));
    expect(p).toEqual(['projekte/001 Haus Müller 1.elektroplan.json']);
    const gelesen = projektdateiLesen(d[p[0]].toString(), '0.45.0', (i) => 'neu' + i);
    expect(gelesen).toMatchObject({ fehlend: 0, dateien: { neu0: foto } });
    expect(namen).toEqual(expect.arrayContaining(['LIESMICH.txt', 'firma.json', 'abgeschlossen/kette.csv', 'abgeschlossen/dokumente/001.json', 'abgeschlossen/dokumente/001.html']));
    const f = d['firma.json'].toString();
    expect(JSON.parse(f).nutzer).toHaveLength(2);
    expect(f).not.toMatch(/scrypt1|passwort|zf_/);
    const zip = await kim.roh('GET', '/firma/daten.zip');
    expect((await kim.ruf('GET', '/firma/daten.zip')).status).toBe(429); // nur einer gleichzeitig
    await zip.body!.cancel();
  });
  it('abgeschlossene Dokumente lassen sich nicht löschen', async () => {
    for (const t of ['dokument', 'kette']) await expect(db.q(`DELETE FROM ${t} WHERE firma_id = $1`, [firma])).rejects.toThrow('Abgeschlossene');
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
    expect(s.zeilen).toBeGreaterThan(5);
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
    expect((await ziel.q(`SELECT count(*)::int AS n FROM ${r.vorher}.nutzer`))[0].n).toBe(2);
    expect((await ziel.q('SELECT count(*)::int AS n FROM nutzer'))[0].n).toBe(2);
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
    expect((await azubi.ruf('GET', '/betrieb')).status).toBe(403);
    expect((await kim.ruf('GET', '/betrieb')).d).toMatchObject({ nutzer: 2, sicherung: { lage: 'ok' }, telemetrie: null });
  });
});

describe('Telemetrie', () => {
  const gesendet: { adresse: string; inhalt: any; text: string }[] = [];
  let t: ReturnType<typeof telemetrieStarten>, antwort = 200;
  const aelter = () => db.q(`UPDATE betrieb SET wert = wert || '{"seit":"2026-01-01T00:00:00Z","versuch":"2026-01-01T00:00:00Z"}' WHERE k = 'telemetrie'`);
  beforeAll(() => {
    t = telemetrieStarten(db, { empfaenger: 'https://empfang.test/v1', version: '0.45.0', art: 'docker', holen: (async (adresse: string, o: RequestInit) => { gesendet.push({ adresse, text: o.body as string, inhalt: JSON.parse(o.body as string) }); return new Response('', { status: antwort }); }) as never });
    app = apiErstellen(db, { ...optionen(), telemetrie: t });
  });
  afterAll(() => t.beenden());
  const STAPEL = 'TypeError: Kunde Müller, Musterweg 1\n    at a (https://plan.elektro-kunde.de/assets/index-Ab12.js:10:200)\n    at https://plan.elektro-kunde.de/assets/index-Ab12.js:3:4';

  it('ist ohne Empfänger aus und nimmt nur verschlüsselte Adressen', () => {
    expect(empfaengerLesen('')).toBeUndefined();
    expect(empfaengerLesen('aus')).toBeUndefined();
    expect(empfaengerLesen('https://a.test/x')).toBe('https://a.test/x');
    for (const a of ['http://a.test', 'https://u:p@a.test']) expect(() => empfaengerLesen(a)).toThrow('https');
  });
  it('sendet und sammelt ohne Zustimmung nichts', async () => {
    expect((await kim.ruf('GET', '/status')).d.telemetrie).toBeNull();
    expect((await new Besucher().ruf('GET', '/status')).d).not.toHaveProperty('telemetrie');
    await kim.ruf('POST', '/fehler', { art: 'TypeError', stapel: STAPEL });
    await t.senden();
    expect((await azubi.ruf('POST', '/betrieb/telemetrie', { ja: true })).status).toBe(403);
    await kim.ruf('POST', '/betrieb/telemetrie', { ja: false });
    await aelter();
    expect(await t.senden()).toBe(false);
    expect(gesendet).toEqual([]);
    expect((await t.stand()).naechste).toMatchObject({ fehler: [] });
  });
  it('sendet mit Zustimmung höchstens einmal am Tag genau das Angezeigte', async () => {
    await kim.ruf('POST', '/betrieb/telemetrie', { ja: true });
    for (let i = 0; i < 2; i++) await azubi.ruf('POST', '/fehler', { art: 'TypeError', stapel: STAPEL });
    expect(await t.senden()).toBe(false); // die erste Stunde bleibt Zeit zum Umentscheiden
    await aelter();
    const { naechste } = (await kim.ruf('GET', '/betrieb')).d.telemetrie;
    expect(await t.senden()).toBe(true);
    expect(await t.senden()).toBe(false);
    expect(gesendet).toHaveLength(1);
    expect(gesendet[0].inhalt).toEqual(naechste);
    expect(naechste).toEqual({ format: 1, kennung: expect.stringMatching(/^[0-9a-f-]{36}$/), version: '0.45.0', art: 'docker', nutzer: '2 bis 5', projekte: '1 bis 10', fehler: [{ art: 'TypeError', stelle: 'index-Ab12.js:10:200 < index-Ab12.js:3:4', anzahl: 2 }] });
    expect(gesendet[0].text).not.toMatch(/Kunde|Müller|test\.de|Kim|Haus/);
    expect((await t.stand()).naechste).toMatchObject({ fehler: [] });
  });
  it('wiederholt nicht, wenn der Empfänger ablehnt, und vergisst beim Abschalten die Kennung', async () => {
    antwort = 500;
    await aelter();
    expect(await t.senden()).toBe(false);
    expect(await t.senden()).toBe(false);
    expect(gesendet).toHaveLength(2);
    const alt = (await t.stand()).kennung;
    await kim.ruf('POST', '/betrieb/telemetrie', { ja: false });
    expect(JSON.stringify(await db.q('SELECT * FROM betrieb'))).not.toContain(alt);
    await kim.ruf('POST', '/betrieb/telemetrie', { ja: true });
    expect((await t.stand()).kennung).not.toBe(alt);
  });
  it('behält von Fehlern nur Stellen aus dem Programm', () => {
    expect(fehlerBereinigen('SyntaxError', "x\n    at f (file:///app/dist-server/index.js:5:6)\n    at g (/home/kim/Kunde Müller/app.js:1:1)")).toEqual({ art: 'SyntaxError', stelle: 'index.js:5:6' });
    expect(fehlerBereinigen('Frau Müller', 'f@https://a.test/assets/b-1.js:1:2')).toEqual({ art: 'Error', stelle: 'b-1.js:1:2' });
    expect(fehlerBereinigen('TypeError', 'ohne Stelle, Kunde Müller')).toBeUndefined();
    expect(fehlerBereinigen({}, 5)).toBeUndefined();
  });
});
