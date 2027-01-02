/** Angriffe aus der Sicherheitsprüfung, die vor der Korrektur gelangen, und einige Gegenproben. Beschrieben in docs/sicherheit.md. */
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { request } from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { apiErstellen } from '../server/api';
import { schemaAktualisieren } from '../server/datenbank';
import { ausPglite } from '../server/lokal';
import { rechnerStarten, ZuAufwendig } from '../server/rechner';
import { serverStarten } from '../server/start';
import { fehlerBereinigen } from '../server/telemetrie';
import { einmalcode, zaehlerJetzt } from '../server/zweitfaktor';
import { dxfLesen } from '../src/import/dxf';
import { projektLesen } from '../src/modell/pruefen';
import { beispielProjekt } from '../src/modell/projekt';
import { freigabeErstellen } from '../src/rechnen/freigabe';
import { allesRechnen, protokollPruefen } from '../src/rechnen/protokoll';
import { regelnPruefen } from '../src/rechnen/regeln';
import { fertigesProtokoll } from './protokollhilfe';

const regeln = { ...regelnPruefen(JSON.parse(readFileSync('public/regeln/regeln.json', 'utf8'))), platzhalter: false, freigabe: { name: 'Pia', datum: '2026-01-01' } };
const db = ausPglite(new PGlite());
let app: ReturnType<typeof apiErstellen>;
const PW = 'ein langes Passwort', HIER = '198.51.100.1';

class Besucher {
  keks = '';
  constructor(public ip = HIER) {}
  async ruf(methode: string, pfad: string, daten?: unknown, kopf: Record<string, string> = {}) {
    const r = await app.request(pfad, { method: methode, body: daten === undefined ? undefined : typeof daten === 'string' ? daten : JSON.stringify(daten), headers: { host: 'app.test', 'x-test-ip': this.ip, cookie: this.keks, ...(daten === undefined ? {} : { 'content-type': 'application/json' }), ...kopf } });
    const k = r.headers.get('set-cookie');
    if (k) this.keks = k.split(';')[0];
    return { status: r.status, d: (await r.json().catch(() => null)) as any, kopf: r.headers };
  }
}
const chef = new Besucher();
const anmelden = (ip: string, email: string, passwort: string, mehr: object = {}) => new Besucher(ip).ruf('POST', '/anmelden', { email, passwort, ...mehr });
const dazu = async (name: string, rolle: string) => {
  const b = new Besucher(), { token } = (await chef.ruf('POST', '/einladungen', { rolle })).d;
  expect((await b.ruf('POST', '/einladung/annehmen', { token, name, email: `${name}@test.de`, passwort: PW })).status).toBe(200);
  return b;
};
const idVon = async (email: string) => (await db.q('SELECT id FROM nutzer WHERE email = $1', [email]))[0].id as string;
const zaehlen = (l: { status: number }[]) => l.reduce<Record<number, number>>((s, r) => ({ ...s, [r.status]: (s[r.status] ?? 0) + 1 }), {});

beforeAll(async () => {
  await schemaAktualisieren(db);
  app = apiErstellen(db, { version: 'test', einrichtungscode: 'geheim', adresse: (c) => c.req.header('x-test-ip') ?? '', regeln: () => regeln });
  await chef.ruf('POST', '/einrichten', { code: 'geheim', firma: 'A', name: 'Chef', email: 'chef@test.de', passwort: PW });
});
afterAll(() => db.ende());

describe('Passwörter raten', () => {
  it('bremst auch gleichzeitige Versuche', async () => {
    const r = zaehlen(await Promise.all(Array.from({ length: 30 }, () => anmelden('203.0.113.1', 'chef@test.de', 'falsches Passwort'))));
    expect(r).toEqual({ 401: 10, 429: 20 });
  });
  it('sperrt das Konto dabei nicht für andere Anschlüsse', async () => {
    expect((await anmelden('203.0.113.1', 'chef@test.de', PW)).status).toBe(429);
    expect((await anmelden('203.0.113.2', 'chef@test.de', PW)).status).toBe(200);
  });
  it('begrenzt Versuche von vielen Anschlüssen auf ein Konto', async () => {
    await dazu('ziel', 'mitarbeiter');
    const r: { status: number }[] = [];
    for (let i = 0; i < 11; i++) r.push(...(await Promise.all(Array.from({ length: 10 }, () => anmelden(`192.0.2.${i}`, 'ziel@test.de', 'falsches Passwort')))));
    expect(zaehlen(r)).toEqual({ 401: 100, 429: 10 });
  }, 30_000);
  it('zählt erfolgreiche Anmeldungen nicht', async () => {
    for (let i = 0; i < 12; i++) expect((await anmelden('203.0.113.3', 'chef@test.de', PW)).status).toBe(200);
  });
  it('zählt Adressen eines IPv6-Anschlusses zusammen', async () => {
    const r: { status: number }[] = [];
    for (let i = 0; i < 12; i++) r.push(...(await Promise.all(Array.from({ length: 10 }, (_, j) => anmelden(`2001:db8:1:2::${i}:${j}`, `k${i}@test.de`, 'falsches Passwort')))));
    expect(zaehlen(r)).toEqual({ 401: 100, 429: 20 });
    expect((await anmelden('2001:db8:1:3::1', 'k@test.de', 'falsches Passwort')).status).toBe(401);
  }, 30_000);
  it('bremst gleichzeitige Versuche für den zweiten Faktor', async () => {
    const b = await dazu('zwei', 'mitarbeiter'), { geheimnis } = (await b.ruf('POST', '/ich/zweitfaktor', { passwort: PW })).d;
    await b.ruf('POST', '/ich/zweitfaktor/ein', { code: einmalcode(geheimnis, zaehlerJetzt() - 1) });
    const r = zaehlen(await Promise.all(Array.from({ length: 30 }, () => anmelden('203.0.113.4', 'zwei@test.de', PW, { code: 'AAAAA-AAAAA' }))));
    expect(r).toEqual({ 401: 10, 429: 20 });
    const aus = zaehlen(await Promise.all(Array.from({ length: 30 }, () => b.ruf('POST', '/ich/zweitfaktor/aus', { passwort: PW, code: 'AAAAA-AAAAA' }))));
    expect(aus[403]).toBeLessThanOrEqual(10);
    expect((await db.q('SELECT zf_geheim FROM nutzer WHERE email = $1', ['zwei@test.de']))[0].zf_geheim).toBe(geheimnis);
  });
  it('bremst die Nachfrage nach dem Passwort auf einem offenen Gerät', async () => {
    const b = await dazu('offen', 'mitarbeiter');
    expect(zaehlen(await Promise.all(Array.from({ length: 30 }, () => b.ruf('POST', '/ich/passwort', { alt: 'falsches Passwort', neu: PW }))))).toEqual({ 403: 10, 429: 20 });
  });
  it('rechnet bei ungültigen Einladungslinks kein Passwort aus und bremst sie', async () => {
    const fremd = new Besucher('203.0.113.5');
    expect((await fremd.ruf('POST', '/einladung/annehmen', { token: 'falsch', passwort: 'kurz' })).status).toBe(404);
    for (let i = 0; i < 99; i++) await fremd.ruf('POST', '/einladung/annehmen', { token: 'falsch', passwort: PW });
    expect((await fremd.ruf('POST', '/einladung/annehmen', { token: 'falsch', passwort: PW })).status).toBe(429);
  });
});

describe('Rechte entziehen', () => {
  it('macht Einladungen und Passwort-Links eines früheren Admins ungültig', async () => {
    const ex = await dazu('ex', 'admin'), einladung = (await ex.ruf('POST', '/einladungen', { rolle: 'admin' })).d.token, link = (await ex.ruf('POST', `/nutzer/${await idVon('chef@test.de')}/passwortlink`)).d.token;
    expect((await chef.ruf('PATCH', `/nutzer/${await idVon('ex@test.de')}`, { rolle: 'mitarbeiter' })).status).toBe(200);
    const fremd = new Besucher();
    expect((await fremd.ruf('POST', '/einladung/annehmen', { token: einladung, name: 'Hintertür', email: 'h@test.de', passwort: PW })).status).toBe(404);
    expect((await fremd.ruf('POST', '/einladung/annehmen', { token: link, passwort: 'übernommenes Passwort' })).status).toBe(404);
  });
  it('macht offene Passwort-Links ungültig, wenn jemand sein Passwort selbst ändert', async () => {
    const b = await dazu('wechsel', 'mitarbeiter'), { token } = (await chef.ruf('POST', `/nutzer/${await idVon('wechsel@test.de')}/passwortlink`)).d;
    expect((await b.ruf('POST', '/ich/passwort', { alt: PW, neu: 'ein neues Passwort' })).status).toBe(200);
    expect((await new Besucher().ruf('POST', '/einladung/annehmen', { token, passwort: PW })).status).toBe(404);
  });
});

describe('Eingaben, an denen der Server scheiterte', () => {
  it('ersetzt Zeichen, die die Datenbank nicht speichern kann', async () => {
    const S = { ...beispielProjekt(), name: 'a\u0000b\ud800c 😀 \\u0000' };
    const r = await chef.ruf('POST', '/projekte', { daten: S, schritt: 'rooms' });
    expect(r.status).toBe(200);
    expect((await chef.ruf('GET', '/projekte/' + r.d.id)).d.daten.name).toBe('ab\ufffdc 😀 \\u0000');
    expect((await chef.ruf('POST', '/messgeraete', { name: 'x\ud83d', nr: 'N\u0000', bis: '2027-01-01' })).status).toBe(200);
  });
  it('lehnt unmögliche Tage ab', async () => {
    for (const bis of ['2026-99-99', '2026-02-30', '0000-01-01']) expect((await chef.ruf('POST', '/messgeraete', { name: 'x', nr: 'y', bis })).status).toBe(400);
    const S = beispielProjekt(), x = fertigesProtokoll(S, regeln);
    expect(protokollPruefen(S, x, allesRechnen(S, regeln), regeln).fehlt).toEqual([]);
    expect(protokollPruefen(S, { ...x, angaben: { ...x.angaben, naechste: '2026-02-30' } }, allesRechnen(S, regeln), regeln).fehlt).toContain('Nächste Prüfung empfohlen bis: ein gültiges Datum');
    S.protokolle = [{ ...x, datum: '2026-13-01' }];
    expect(() => projektLesen(S)).toThrow('Ungültige Projektdaten');
  });
  it('nimmt keine Messgrößen an, die nur so heißen wie eingebaute Eigenschaften', () => {
    const S = beispielProjekt(), x = fertigesProtokoll(S, regeln), k = Object.keys(x.messung!)[0];
    Object.assign(x.messung![k].werte, { constructor: 5 });
    S.protokolle = [x];
    expect(() => projektLesen(S)).toThrow('Ungültige Projektdaten');
  });
  it('schreibt keine Eingaben ins Protokoll', async () => {
    const zeilen: unknown[] = [], spion = vi.spyOn(console, 'error').mockImplementation((...x) => { zeilen.push(...x); }), heil = db.q;
    db.q = async () => { throw Object.assign(Error('kaputt'), { detail: 'Key (email)=(kunde@geheim.de) already exists.', where: 'GEHEIM' }); };
    try { expect((await new Besucher('203.0.113.9').ruf('POST', '/anmelden', { email: 'a@b.de', passwort: PW })).status).toBe(500); } finally { db.q = heil; spion.mockRestore(); }
    expect(zeilen.every((z) => typeof z === 'string')).toBe(true);
    expect(zeilen.join()).toContain('kaputt');
    expect(zeilen.join()).not.toMatch(/geheim/i);
  });
  it('rechnet weiter, wenn ein Gerät laut Datei neben seiner Wand liegt', () => {
    for (const s of [-1, 99_999]) { const S = beispielProjekt(), d = S.devs.find((x) => x.t === 'socket')!; if (d.t !== 'lamp') d.s = s; expect(freigabeErstellen(projektLesen(S), regeln).kunde.projekt.devs).toHaveLength(S.devs.length); }
  });
  it('bleibt bei Bögen ohne Ende in einer DXF nicht hängen', () => {
    const dxf = (art: string, ...w: [number, string][]) => ['0', 'SECTION', '2', 'ENTITIES', '0', 'LINE', '10', '0', '20', '0', '11', '5', '21', '0', '0', art, ...w.flatMap(([c, v]) => [String(c), v]), '0', 'ENDSEC'].join('\n');
    for (const ende of ['1e12', '1e999']) expect(Object.values(dxfLesen(dxf('ARC', [40, '2'], [50, '0'], [51, ende])).layers).flat().length).toBeLessThan(40);
    expect(Object.values(dxfLesen(dxf('ARC', [40, '2'], [50, '270'], [51, '90'])).layers).flat()).toHaveLength(13);
  }, 5000);
  it('bereinigt auch ungewöhnliche Fehlerberichte schnell', () => {
    const t = performance.now();
    fehlerBereinigen('TypeError', '\n'.repeat(20_000));
    expect(performance.now() - t).toBeLessThan(50);
  });
});

describe('Aufwendige Projekte', () => {
  // Ein Thread, der rechnet, endlos läuft, einen Fehler meldet oder abstürzt
  const thread = new URL('data:text/javascript,' + encodeURIComponent(`import { parentPort } from 'node:worker_threads';
    parentPort.on('message', ({ art }) => { if (art === 'endlos') for (;;); if (art === 'absturz') setTimeout(() => { throw Error('Absturz'); }); else parentPort.postMessage(art === 'fehler' ? { fehler: 'verrechnet' } : { ergebnis: art }); });`));
  const ruf = (r: ReturnType<typeof rechnerStarten>, art: string) => (r as unknown as (a: string, e: object) => Promise<unknown>)(art, {});
  it('bricht zu lange Berechnungen ab und rechnet danach weiter', async () => {
    const r = rechnerStarten(thread, 400), lang = ruf(r, 'endlos').catch((e) => e), danach = ruf(r, 'gut');
    expect(await lang).toBeInstanceOf(ZuAufwendig);
    expect(await danach).toBe('gut');
    await expect(ruf(r, 'fehler')).rejects.toThrow('verrechnet');
    await expect(ruf(r, 'absturz')).rejects.toThrow('Absturz');
    expect(await ruf(r, 'gut')).toBe('gut');
  });
  it('nimmt nicht beliebig viele Aufträge an', async () => {
    const r = rechnerStarten(thread, 2000), l = await Promise.allSettled(Array.from({ length: 25 }, () => ruf(r, 'gut')));
    expect(l.filter((x) => x.status === 'fulfilled')).toHaveLength(20);
  });
  it('rechnet je Person nur einmal zur selben Zeit und nennt den Grund', async () => {
    let fertig = () => {};
    const warten = new Promise<void>((ok) => { fertig = ok; }), eigene = apiErstellen(db, { version: 'test', einrichtungscode: 'x', adresse: () => '', regeln: () => regeln, rechnen: async () => { await warten; throw new ZuAufwendig('zu groß'); } });
    const { d: p } = await chef.ruf('POST', '/projekte', { daten: beispielProjekt(), schritt: 'rooms' });
    const frei = () => eigene.request(`/projekte/${p.id}/versionen`, { method: 'POST', body: JSON.stringify({ version: p.version }), headers: { cookie: chef.keks, 'content-type': 'application/json' } });
    const erste = frei();
    await new Promise((ok) => setTimeout(ok, 50));
    expect((await frei()).status).toBe(429);
    fertig();
    expect((await erste).status).toBe(413);
    expect((await frei()).status).toBe(413);
  });
});

describe('Fremde Seiten', () => {
  it('weist Aufrufe ab, die eine andere Seite auslöst', async () => {
    for (const von of ['cross-site', 'same-site']) expect((await chef.ruf('GET', '/firma/daten.zip', undefined, { 'sec-fetch-site': von })).status).toBe(403);
    for (const von of ['same-origin', 'none']) expect((await chef.ruf('GET', '/projekte', undefined, { 'sec-fetch-site': von })).status).toBe(200);
  });
  it('schickt Schutzangaben mit jeder Antwort', async () => {
    const { kopf } = await chef.ruf('GET', '/status');
    expect(kopf.get('x-content-type-options')).toBe('nosniff');
    expect(kopf.get('content-security-policy')).toBe("default-src 'none'; frame-ancestors 'none'");
  });
  it('antwortet im Windows-Programm nur unter der eigenen Adresse', async () => {
    const s = await serverStarten({ db, oberflaeche: 'public', einrichtungscode: 'x', port: 0, host: '127.0.0.1', lokal: true });
    const ruf = (host: string, path: string) => new Promise<number>((ok, nein) => request({ host: '127.0.0.1', port: s.port, path, headers: { host } }, (r) => { r.resume(); ok(r.statusCode!); }).on('error', nein).end());
    try {
      for (const weg of ['/api/status', '/symbol.svg']) {
        expect(await ruf('127.0.0.1:' + s.port, weg)).toBe(200);
        expect(await ruf('boese.example:' + s.port, weg)).toBe(403);
      }
    } finally { await s.beenden(); }
  });
});
