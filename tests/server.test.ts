import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { apiErstellen } from '../server/api';
import { smtpAdresse } from '../server/post';
import { schemaAktualisieren, type Datenbank } from '../server/datenbank';
import { readFileSync } from 'node:fs';
import { offeneAnschliessen } from '../src/modell/anschliessen';
import { beispielProjekt } from '../src/modell/projekt';
import { protokollAnlegen } from '../src/modell/protokoll';
import { inhaltSumme } from '../src/rechnen/protokoll';
import { datenPlan, fertigesDatenprotokoll, fertigesProtokoll } from './protokollhilfe';
import { regelnPruefen } from '../src/rechnen/regeln';
import { ABSCHNITTE } from '../src/rechnen/regelfelder';

let regeln = regelnPruefen(JSON.parse(readFileSync('public/regeln/regeln.json', 'utf8')));
const briefe: { an: string; text: string }[] = [];
const post = { senden: async (an: string, _: string, text: string) => { briefe.push({ an, text }); }, url: 'https://app.test', registrierung: true };
const pg = new PGlite();
const db: Datenbank = {
  q: async (sql, w) => (await pg.query(sql, w as unknown[])).rows as Record<string, unknown>[],
  tx: (f) => pg.transaction((t) => f({ q: async (sql, w) => (await t.query(sql, w as unknown[])).rows as Record<string, unknown>[] })) as never,
  ende: () => pg.close(),
};
let app: ReturnType<typeof apiErstellen>;
beforeAll(async () => {
  await schemaAktualisieren(db);
  await schemaAktualisieren(db); // zweiter Start ändert nichts
  app = apiErstellen(db, { version: 'test', einrichtungscode: 'geheim', adresse: () => '1.2.3.4', regeln: () => regeln, post });
});
afterAll(() => db.ende());

/** Ein Browser mit eigenem Keks */
class Besucher {
  keks = '';
  async ruf(methode: string, pfad: string, daten?: unknown, kopf: Record<string, string> = {}) {
    const r = await app.request(pfad, { method: methode, body: daten === undefined ? undefined : JSON.stringify(daten), headers: { host: 'app.test', cookie: this.keks, ...(daten === undefined ? {} : { 'content-type': 'application/json' }), ...kopf } });
    const k = r.headers.get('set-cookie');
    if (k) this.keks = k.split(';')[0];
    return { status: r.status, d: (await r.json()) as any, kopf: r.headers };
  }
}
const F1 = '1'.repeat(32), F2 = '2'.repeat(32);
const PW = 'ein langes Passwort', chef = new Besucher(), azubi = new Besucher(), fremd = new Besucher();
const beitreten = async (b: Besucher, von: Besucher, einladung: object, name: string, mehr: object = {}) => {
  const { d } = await von.ruf('POST', '/einladungen', einladung);
  return { token: d.token, r: await b.ruf('POST', '/einladung/annehmen', { token: d.token, name, email: `${name}@test.de`, passwort: PW, ...mehr }) };
};

describe('Einrichtung und Anmeldung', () => {
  it('verlangt den Einrichtungscode und klappt nur einmal', async () => {
    expect((await chef.ruf('GET', '/status')).d).toMatchObject({ server: true, einrichten: true, nutzer: null });
    const d = { firma: 'Elektro A', name: 'Chef', email: 'Chef@Test.de', passwort: PW };
    expect((await chef.ruf('POST', '/einrichten', { ...d, code: 'falsch' })).status).toBe(403);
    expect((await chef.ruf('POST', '/einrichten', { ...d, code: 'geheim', passwort: 'kurz' })).status).toBe(400);
    const r = await chef.ruf('POST', '/einrichten', { ...d, code: 'geheim' });
    expect(r.status).toBe(200);
    expect(r.kopf.get('set-cookie')).toMatch(/HttpOnly.*SameSite=Lax/);
    expect((await new Besucher().ruf('POST', '/einrichten', { ...d, code: 'geheim' })).status).toBe(409);
    expect((await chef.ruf('GET', '/status')).d).toMatchObject({ einrichten: false, nutzer: { email: 'chef@test.de', rolle: 'admin', betreiber: true, firma: 'Elektro A' } });
  });
  it('speichert weder Passwort noch Sitzungsschlüssel im Klartext', async () => {
    const alles = JSON.stringify([await db.q('SELECT * FROM nutzer'), await db.q('SELECT * FROM sitzung')]);
    expect(alles).not.toContain(PW);
    expect(alles).not.toContain(chef.keks.split('=')[1]);
  });
  it('meldet an und ab', async () => {
    const b = new Besucher();
    expect((await b.ruf('POST', '/anmelden', { email: 'chef@test.de', passwort: 'falsches Passwort' })).status).toBe(401);
    expect((await b.ruf('GET', '/projekte')).status).toBe(401);
    expect((await b.ruf('POST', '/anmelden', { email: ' CHEF@test.de ', passwort: PW })).status).toBe(200);
    const alt = b.keks;
    expect((await b.ruf('GET', '/projekte')).status).toBe(200);
    await b.ruf('POST', '/abmelden', {});
    b.keks = alt;
    expect((await b.ruf('GET', '/projekte')).status).toBe(401);
  });
  it('bremst Rateversuche', async () => {
    const b = new Besucher();
    for (let i = 0; i < 10; i++) await b.ruf('POST', '/anmelden', { email: 'niemand@test.de', passwort: 'x' });
    expect((await b.ruf('POST', '/anmelden', { email: 'niemand@test.de', passwort: 'x' })).status).toBe(429);
  });
  it('weist Anfragen fremder Seiten und falsche Formate ab', async () => {
    expect((await chef.ruf('POST', '/abmelden', {}, { origin: 'https://boese.test' })).status).toBe(403);
    expect((await chef.ruf('POST', '/einladungen', { rolle: 'admin' }, { 'content-type': 'text/plain' })).status).toBe(400);
    expect((await chef.ruf('GET', '/projekte', undefined, { origin: 'https://app.test' })).status).toBe(200);
  });
});

describe('Einladungen und Rollen', () => {
  it('lädt Mitarbeiter ein, jeder Link gilt einmal', async () => {
    const { token, r } = await beitreten(azubi, chef, { rolle: 'mitarbeiter' }, 'azubi');
    expect(r.status).toBe(200);
    expect((await azubi.ruf('GET', '/status')).d.nutzer).toMatchObject({ rolle: 'mitarbeiter', betreiber: false, firma: 'Elektro A' });
    expect((await new Besucher().ruf('POST', '/einladung/annehmen', { token, name: 'x', email: 'x@test.de', passwort: PW })).status).toBe(404);
  });
  it('verbraucht den Link nicht, wenn die E-Mail-Adresse vergeben ist', async () => {
    const { d } = await chef.ruf('POST', '/einladungen', { rolle: 'meister' }), b = new Besucher();
    expect((await b.ruf('POST', '/einladung/annehmen', { token: d.token, name: 'x', email: 'chef@test.de', passwort: PW })).status).toBe(409);
    expect((await b.ruf('POST', '/einladung/pruefen', { token: d.token })).d).toMatchObject({ art: 'mitarbeit', rolle: 'meister' });
  });
  it('lässt Mitarbeiter nichts verwalten', async () => {
    const id = (await chef.ruf('GET', '/status')).d.nutzer.id;
    for (const [m, p, d] of [['GET', '/firma'], ['POST', '/einladungen', { rolle: 'admin' }], ['PATCH', '/nutzer/' + id, { rolle: 'mitarbeiter' }], ['POST', `/nutzer/${id}/passwortlink`, {}]] as [string, string, object?][]) {
      expect((await azubi.ruf(m, p, d)).status).toBe(403);
    }
  });
  it('trennt Firmen und lässt nur den Betreiber neue einladen', async () => {
    expect((await beitreten(fremd, chef, { art: 'firma' }, 'fremd', { firma: 'Elektro B' })).r.status).toBe(200);
    expect((await fremd.ruf('GET', '/firma')).d.nutzer.map((n: any) => n.email)).toEqual(['fremd@test.de']);
    expect((await fremd.ruf('POST', '/einladungen', { art: 'firma' })).status).toBe(403);
    const id = (await azubi.ruf('GET', '/status')).d.nutzer.id;
    expect((await fremd.ruf('PATCH', '/nutzer/' + id, { aktiv: false })).status).toBe(404);
    expect((await fremd.ruf('POST', `/nutzer/${id}/passwortlink`, {})).status).toBe(404);
  });
  it('behält immer einen Admin', async () => {
    const id = (await chef.ruf('GET', '/status')).d.nutzer.id;
    expect((await chef.ruf('PATCH', '/nutzer/' + id, { rolle: 'mitarbeiter' })).status).toBe(409);
    expect((await chef.ruf('GET', '/status')).d.nutzer.rolle).toBe('admin');
  });
  it('setzt ein Passwort zurück und beendet alte Sitzungen', async () => {
    const id = (await azubi.ruf('GET', '/status')).d.nutzer.id, { d } = await chef.ruf('POST', `/nutzer/${id}/passwortlink`, {}), b = new Besucher();
    expect((await b.ruf('POST', '/einladung/annehmen', { token: d.token, passwort: 'ganz neues Passwort' })).status).toBe(200);
    expect((await azubi.ruf('GET', '/projekte')).status).toBe(401);
    expect((await azubi.ruf('POST', '/anmelden', { email: 'azubi@test.de', passwort: 'ganz neues Passwort' })).status).toBe(200);
  });
  it('sperrt deaktivierte Nutzer sofort aus', async () => {
    const b = new Besucher();
    await beitreten(b, chef, { rolle: 'meister' }, 'weg');
    const id = (await b.ruf('GET', '/status')).d.nutzer.id;
    await chef.ruf('PATCH', '/nutzer/' + id, { aktiv: false });
    expect((await b.ruf('GET', '/projekte')).status).toBe(401);
    expect((await b.ruf('POST', '/anmelden', { email: 'weg@test.de', passwort: PW })).status).toBe(401);
  });
});

describe('Eigene Gerätevorlagen', () => {
  const saege = { name: 'Säge', p: 4000, ph: 3, motor: { k: 6 }, boese: 1 };
  it('gelten für die ganze Firma, ändern dürfen sie Meister und Admins', async () => {
    expect((await new Besucher().ruf('GET', '/geraetevorlagen')).status).toBe(401);
    expect((await azubi.ruf('POST', '/geraetevorlagen', saege)).status).toBe(403);
    const { d } = await chef.ruf('POST', '/geraetevorlagen', saege);
    expect((await azubi.ruf('GET', '/geraetevorlagen')).d).toEqual([{ id: d.id, name: 'Säge', p: 4000, ph: 3, motor: { k: 6 } }]);
    expect((await fremd.ruf('GET', '/geraetevorlagen')).d).toEqual([]);
    // Gleicher Name ersetzt
    expect((await chef.ruf('POST', '/geraetevorlagen', { name: 'Säge', p: 5000 })).d.id).toBe(d.id);
    expect((await chef.ruf('GET', '/geraetevorlagen')).d).toEqual([{ id: d.id, name: 'Säge', p: 5000 }]);
    expect((await chef.ruf('POST', '/geraetevorlagen', { name: ' ' })).status).toBe(400);
    expect((await chef.ruf('POST', '/geraetevorlagen', { name: 'x', link: 'javascript:1' })).status).toBe(400);
    expect((await azubi.ruf('DELETE', '/geraetevorlagen/' + d.id)).status).toBe(403);
    expect((await fremd.ruf('DELETE', '/geraetevorlagen/' + d.id)).status).toBe(404);
    expect((await chef.ruf('DELETE', '/geraetevorlagen/' + d.id)).status).toBe(200);
    expect((await chef.ruf('GET', '/geraetevorlagen')).d).toEqual([]);
  });
});

describe('Projekte', () => {
  let id = '';
  it('legt an, speichert und erkennt veraltete Stände', async () => {
    const S = beispielProjekt(), neu = await azubi.ruf('POST', '/projekte', { daten: S, schritt: 'devices' });
    id = neu.d.id;
    expect(neu.d.version).toBe(1);
    S.name = 'Geändert';
    expect((await azubi.ruf('PUT', '/projekte/' + id, { daten: S, schritt: 'check', version: 1, fenster: F1 })).d.version).toBe(2);
    expect((await azubi.ruf('PUT', '/projekte/' + id, { daten: S, schritt: 'check', version: 1, fenster: F1 })).status).toBe(409);
    expect((await azubi.ruf('GET', '/projekte/' + id)).d).toMatchObject({ daten: S, schritt: 'check', version: 2 });
  });
  it('zeigt Projekte dem Besitzer und Admins seiner Firma, sonst niemandem', async () => {
    const kollege = new Besucher();
    await beitreten(kollege, chef, { rolle: 'meister' }, 'kollege');
    expect((await chef.ruf('GET', '/projekte')).d[0]).toMatchObject({ id, besitzer: 'azubi', eigenes: false, raeume: 3 });
    for (const b of [kollege, fremd]) {
      expect((await b.ruf('GET', '/projekte')).d).toEqual([]);
      expect((await b.ruf('GET', '/projekte/' + id)).status).toBe(404);
      expect((await b.ruf('PUT', '/projekte/' + id, { daten: beispielProjekt(), version: 2, fenster: F1 })).status).toBe(404);
      expect((await b.ruf('PUT', `/projekte/${id}/vorlagen/f1`, { layers: {} })).status).toBe(404);
      expect((await b.ruf('DELETE', '/projekte/' + id)).status).toBe(404);
    }
  });
  it('speichert Vorlagen und löscht sie mit dem Projekt', async () => {
    const v = { src: 'data:image/jpeg;base64,AAAA' }, pfad = `/projekte/${id}/vorlagen/f1`;
    expect((await azubi.ruf('PUT', pfad, v)).status).toBe(200);
    expect((await azubi.ruf('GET', pfad)).d).toEqual(v);
    expect((await fremd.ruf('GET', pfad)).status).toBe(404);
    expect((await azubi.ruf('PUT', pfad, { src: 'https://boese.test/x.jpg' })).status).toBe(400);
    expect((await azubi.ruf('DELETE', '/projekte/' + id)).status).toBe(200);
    expect(await db.q('SELECT * FROM vorlage')).toEqual([]);
  });
});

describe('Teilen und Sperre', () => {
  const kollege = new Besucher(), meister = new Besucher();
  let id = '', kId = '', mId = '';
  const teilen = (firma: string | null, personen: object = {}) => azubi.ruf('PUT', `/projekte/${id}/freigaben`, { firma, personen });
  const sperre = async (b: Besucher, art: string, fenster: string, ruhe = 0) => (await b.ruf('POST', `/projekte/${id}/sperre`, { art, fenster, ruhe })).d;
  const sichern = (b: Besucher, version: number, fenster: string) => b.ruf('PUT', '/projekte/' + id, { daten: beispielProjekt(), version, fenster });
  beforeAll(async () => {
    id = (await azubi.ruf('POST', '/projekte', { daten: beispielProjekt() })).d.id;
    await beitreten(kollege, chef, { rolle: 'mitarbeiter' }, 'berta');
    await beitreten(meister, chef, { rolle: 'meister' }, 'meister');
    kId = (await kollege.ruf('GET', '/status')).d.nutzer.id;
    mId = (await meister.ruf('GET', '/status')).d.nutzer.id;
  });
  it('ist anfangs privat', async () => {
    expect((await kollege.ruf('GET', '/projekte')).d).toEqual([]);
    expect((await kollege.ruf('POST', `/projekte/${id}/sperre`, { art: 'schauen', fenster: F1 })).status).toBe(404);
  });
  it('erlaubt mit Leserecht nur das Ansehen', async () => {
    expect((await teilen(null, { [kId]: 'lesen' })).status).toBe(200);
    expect((await kollege.ruf('GET', '/projekte')).d[0]).toMatchObject({ id, verwalten: false, bearbeiten: false, geteilt: true });
    expect((await kollege.ruf('GET', '/projekte/' + id)).status).toBe(200);
    expect(await sperre(kollege, 'holen', F1)).toMatchObject({ meine: false, bearbeiten: false });
    expect(await sperre(kollege, 'uebernehmen', F1)).toMatchObject({ meine: false });
    expect((await sichern(kollege, 1, F1)).status).toBe(403);
    expect((await kollege.ruf('PUT', `/projekte/${id}/vorlagen/f1`, { layers: {} })).status).toBe(404);
    expect((await kollege.ruf('DELETE', '/projekte/' + id)).status).toBe(404);
    expect((await meister.ruf('GET', '/projekte')).d).toEqual([]);
  });
  it('lässt nur Ersteller und Admins teilen und nur innerhalb der Firma', async () => {
    await teilen('bearbeiten');
    expect((await kollege.ruf('GET', `/projekte/${id}/freigaben`)).status).toBe(404);
    expect((await meister.ruf('PUT', `/projekte/${id}/freigaben`, { firma: null })).status).toBe(404);
    expect((await chef.ruf('GET', `/projekte/${id}/freigaben`)).d.firma).toBe('bearbeiten');
    const f = (await fremd.ruf('GET', '/status')).d.nutzer.id;
    expect((await teilen('lesen', { [f]: 'lesen' })).status).toBe(400);
    expect((await chef.ruf('GET', `/projekte/${id}/freigaben`)).d.firma).toBe('bearbeiten'); // nichts halb gespeichert
    expect((await teilen('alles')).status).toBe(400);
    expect((await fremd.ruf('GET', '/projekte')).d).toEqual([]);
    expect((await fremd.ruf('POST', `/projekte/${id}/sperre`, { art: 'uebernehmen', fenster: F1 })).status).toBe(404);
  });
  it('lässt immer nur einen bearbeiten', async () => {
    expect(await sperre(azubi, 'holen', F1)).toMatchObject({ meine: true });
    for (const art of ['schauen', 'holen', 'halten', 'uebernehmen']) expect(await sperre(kollege, art, F2)).toMatchObject({ meine: false, frei: false, von: 'azubi', sofort: false });
    expect((await sichern(kollege, 1, F2)).status).toBe(423);
    expect((await sichern(azubi, 1, F1)).d.version).toBe(2);
    expect((await kollege.ruf('GET', '/projekte')).d[0].bearbeiter).toBe('azubi');
    expect(await sperre(kollege, 'freigeben', F2)).toMatchObject({ von: 'azubi' }); // fremde Sperre bleibt
    await sperre(azubi, 'freigeben', F1);
    expect(await sperre(kollege, 'schauen', F2)).toMatchObject({ frei: true, version: 2 });
    expect(await sperre(kollege, 'holen', F2)).toMatchObject({ meine: true });
  });
  it('gibt nach 10 Minuten ohne Eingabe frei', async () => {
    expect(await sperre(kollege, 'halten', F2, 590)).toMatchObject({ meine: true });
    expect(await sperre(azubi, 'holen', F1)).toMatchObject({ meine: false, von: 'berta' });
    expect(await sperre(kollege, 'halten', F2, 610)).toMatchObject({ meine: true });
    expect(await sperre(azubi, 'schauen', F1)).toMatchObject({ frei: true, von: null });
    expect(await sperre(azubi, 'holen', F1)).toMatchObject({ meine: true });
    expect(await sperre(kollege, 'halten', F2)).toMatchObject({ meine: false, von: 'azubi' });
  });
  it('gibt frei, wenn sich das Fenster nicht mehr meldet', async () => {
    await db.q("UPDATE sperre SET gesehen = now() - interval '3 minutes'");
    expect(await sperre(kollege, 'holen', F2)).toMatchObject({ meine: true });
  });
  it('lässt Meister und Admins sofort übernehmen, eigene Fenster auch', async () => {
    expect(await sperre(meister, 'holen', F1)).toMatchObject({ meine: false, sofort: true });
    expect(await sperre(meister, 'uebernehmen', F1)).toMatchObject({ meine: true });
    expect((await sichern(kollege, 2, F2)).status).toBe(423);
    expect(await sperre(chef, 'uebernehmen', F1)).toMatchObject({ meine: true });
    await sperre(chef, 'freigeben', F1);
    await sperre(kollege, 'holen', F1);
    expect(await sperre(kollege, 'holen', F2)).toMatchObject({ meine: false, eigen: true });
    expect(await sperre(kollege, 'uebernehmen', F2)).toMatchObject({ meine: true });
  });
  it('nimmt mit dem Recht auch die Sperre', async () => {
    await teilen('lesen');
    expect(await sperre(azubi, 'schauen', F1)).toMatchObject({ frei: true });
    expect(await sperre(meister, 'uebernehmen', F1)).toMatchObject({ meine: false, sofort: false });
    await teilen('lesen', { [mId]: 'bearbeiten' });
    expect(await sperre(meister, 'holen', F1)).toMatchObject({ meine: true });
    await chef.ruf('PATCH', '/nutzer/' + mId, { aktiv: false });
    expect(await sperre(azubi, 'holen', F1)).toMatchObject({ meine: true });
    await teilen(null);
    expect((await kollege.ruf('GET', '/projekte/' + id)).status).toBe(404);
  });
});

describe('Versionen und Kundenlink', () => {
  const meister = new Besucher(), kunde = new Besucher();
  let id = '', token = '', version = 1;
  const S = beispielProjekt();
  offeneAnschliessen(S);
  Object.assign(S, { name: 'Haus K', kunde: 'Familie Muster', preise: { steckdose: 47.11 } });
  Object.assign(S.geschosse[0], { bg: { id: 'f1', k: 'img', w: 1, h: 1, s: 1, on: true, off: [] } });
  S.devs[0].name = 'Internes Gerät';
  const freigeben = (b: Besucher, mehr: object = {}) => b.ruf('POST', `/projekte/${id}/versionen`, { version, notiz: 'Geheime Notiz', ...mehr });
  const sichern = async () => { version = (await azubi.ruf('PUT', '/projekte/' + id, { daten: S, version, fenster: F1 })).d.version; };
  const ansehen = () => kunde.ruf('POST', '/kunde', { token });
  beforeAll(async () => {
    id = (await azubi.ruf('POST', '/projekte', { daten: S })).d.id;
    await beitreten(meister, chef, { rolle: 'meister' }, 'max');
    await azubi.ruf('PUT', `/projekte/${id}/freigaben`, { firma: 'lesen', personen: { [(await meister.ruf('GET', '/status')).d.nutzer.id]: 'bearbeiten' } });
  });
  it('lässt nur Meister und Admins freigeben', async () => {
    expect((await azubi.ruf('GET', `/projekte/${id}/versionen`)).d).toMatchObject({ freigeben: false, versionen: [] });
    expect((await freigeben(azubi)).status).toBe(403);
    expect((await azubi.ruf('POST', `/projekte/${id}/link`, {})).status).toBe(403);
    expect((await freigeben(fremd)).status).toBe(404);
    expect((await meister.ruf('POST', `/projekte/${id}/link`, {})).status).toBe(409); // noch keine Version
    expect((await freigeben(meister, { version: 99 })).status).toBe(409);
    expect((await freigeben(meister)).d).toEqual({ nr: 1 });
  });
  it('zeigt dem Kunden nur erlaubte Daten', async () => {
    token = (await meister.ruf('POST', `/projekte/${id}/link`, {})).d.token;
    expect((await meister.ruf('POST', `/projekte/${id}/link`, {})).d.token).toBe(token); // bleibt gleich
    await chef.ruf('PUT', '/firma', { telefon: '0123 456', email: 'info@test.de' });
    const { d } = await ansehen();
    expect(d).toMatchObject({ nr: 1, firma: 'Elektro A', telefon: '0123 456', email: 'info@test.de', stand: { projekt: { name: 'Haus K', kunde: 'Familie Muster' }, platzhalter: true } });
    expect(d.stand.positionen.length).toBeGreaterThan(5);
    const alles = JSON.stringify(d);
    for (const x of ['47.11', 'preis', 'Geheime Notiz', 'Internes Gerät', '"bg"', 'belegung', 'hinweise', 'ersteller', id]) expect(alles).not.toContain(x);
  });
  it('hält Versionen fest, auch bei neuem Arbeitsstand und neuer Regeldatei', async () => {
    const vorher = (await ansehen()).d, alt = regeln;
    S.name = 'Neuer Stand';
    await sichern();
    regeln = { ...regeln, platzhalter: false };
    expect((await ansehen()).d).toEqual(vorher);
    expect((await freigeben(chef)).d).toEqual({ nr: 2 });
    expect((await ansehen()).d).toMatchObject({ nr: 2, stand: { projekt: { name: 'Neuer Stand' }, platzhalter: false } });
    expect((await azubi.ruf('GET', `/projekte/${id}/versionen/1`)).d.daten).toMatchObject({ name: 'Haus K', preise: { steckdose: 47.11 } });
    expect((await fremd.ruf('GET', `/projekte/${id}/versionen/1`)).status).toBe(404);
    regeln = alt;
  });
  it('verlangt bei offenen Prüfhinweisen eine Bestätigung und vermerkt sie nur intern', async () => {
    S.cables.pop();
    await sichern();
    const { hinweise } = (await freigeben(meister)).d;
    expect(hinweise.join()).toContain('nicht angeschlossen');
    expect((await freigeben(meister, { bestaetigt: ['etwas anderes'] })).d).toEqual({ hinweise });
    expect((await freigeben(meister, { bestaetigt: hinweise })).d).toEqual({ nr: 3 });
    expect((await azubi.ruf('GET', `/projekte/${id}/versionen`)).d.versionen[0]).toMatchObject({ nr: 3, ersteller: 'max', notiz: 'Geheime Notiz', hinweise });
    expect(JSON.stringify((await ansehen()).d)).not.toContain('nicht angeschlossen');
  });
  it('holt die Zustimmung des Kunden zu genau einer Version ein', async () => {
    const antworten = (mehr: object) => kunde.ruf('POST', '/kunde/zustimmung', { token, nr: 4, ja: true, name: 'Familie Muster', ...mehr });
    expect((await ansehen()).d.anfrage).toBe(null);
    expect((await antworten({ nr: 3 })).status).toBe(409); // keine Anfrage
    S.devs.push({ id: ++S.n, t: 'socket', w: S.walls[0].id, s: 1.1, d: 1, h: 0.3 } as never);
    await sichern();
    const { hinweise } = (await freigeben(meister)).d;
    expect((await freigeben(meister, { bestaetigt: hinweise, anfrage: ' Eine Steckdose mehr ' })).d).toEqual({ nr: 4 });
    const { d } = await ansehen();
    expect(d).toMatchObject({ nr: 4, anfrage: 'Eine Steckdose mehr', antwort: null, seit: 3 });
    const x = d.aenderungen.find((y: { name: string }) => y.name.includes('teckdose'));
    expect(x.neu - x.alt).toBe(1);
    expect(JSON.stringify(d)).not.toMatch(new RegExp(`preis|Geheime Notiz|${id}`));
    expect((await antworten({ name: ' ' })).status).toBe(400);
    expect((await antworten({ ja: 'ja' })).status).toBe(400);
    expect((await antworten({ nr: 3 })).status).toBe(409);
    expect((await antworten({ token: 'falsch' })).status).toBe(404);
    expect((await antworten({ bemerkung: 'Gern' })).d).toMatchObject({ ja: true, name: 'Familie Muster', bemerkung: 'Gern' });
    await expect.poll(() => briefe.at(-1)?.text).toMatch(/Version 4 .*zugestimmt/);
    expect(briefe.at(-1)!.text).not.toContain('Muster');
    expect((await antworten({ ja: false })).status).toBe(409); // steht fest
    expect((await ansehen()).d.antwort).toMatchObject({ ja: true, bemerkung: 'Gern' });
    expect((await azubi.ruf('GET', `/projekte/${id}/versionen`)).d.versionen[0].antwort).toMatchObject({ ja: true, name: 'Familie Muster' });
    // Verglichen wird mit der letzten Version, der zugestimmt wurde, nicht mit einer abgelehnten
    await freigeben(meister, { bestaetigt: hinweise, anfrage: '' });
    expect((await antworten({ nr: 5, ja: false })).d.ja).toBe(false);
    await freigeben(meister, { bestaetigt: hinweise, anfrage: '' });
    expect((await ansehen()).d).toMatchObject({ nr: 6, seit: 4, aenderungen: [], antwort: null });
    await expect.poll(() => briefe.length).toBe(2); // je Antwort eine Nachricht
    expect(briefe[1].text).toContain('abgelehnt');
    briefe.length = 0;
  });
  it('zeigt den Link nur, wem er zusteht, und lässt ihn widerrufen', async () => {
    expect((await azubi.ruf('GET', `/projekte/${id}/versionen`)).d).toMatchObject({ link: true, token: null });
    expect((await azubi.ruf('DELETE', `/projekte/${id}/link`)).status).toBe(403);
    expect((await meister.ruf('DELETE', `/projekte/${id}/link`)).status).toBe(200);
    expect((await ansehen()).status).toBe(404);
    const neu = (await meister.ruf('POST', `/projekte/${id}/link`, {})).d.token;
    expect(neu).not.toBe(token);
    expect((await kunde.ruf('POST', '/kunde', { token: '' })).status).toBe(404);
    token = neu;
    await azubi.ruf('DELETE', '/projekte/' + id);
    expect((await ansehen()).status).toBe(404);
  });
  it('lässt nur Admins die Kontaktdaten ändern', async () => {
    expect((await meister.ruf('PUT', '/firma', { telefon: '1', email: '' })).status).toBe(403);
    expect((await chef.ruf('PUT', '/firma', { telefon: '', email: 'kaputt' })).status).toBe(400);
    expect((await chef.ruf('PUT', '/firma', { telefon: '', email: '' })).status).toBe(200);
  });
});

describe('Offene Registrierung', () => {
  const neu = new Besucher(), warten = () => new Promise((ok) => setTimeout(ok, 60));
  const link = () => /https:\/\/app\.test\/#einladung=([\w-]+)/.exec(briefe.at(-1)?.text ?? '')?.[1];
  it('legt das Konto erst über den Link an und nutzt die bestätigte Adresse', async () => {
    expect((await neu.ruf('POST', '/registrieren', { email: 'Neu@Test.de' })).d).toEqual({ ok: true });
    await warten();
    expect(briefe).toHaveLength(1);
    expect(briefe[0].an).toBe('neu@test.de');
    expect(await db.q("SELECT 1 FROM nutzer WHERE email = 'neu@test.de'")).toEqual([]);
    const token = link();
    expect((await neu.ruf('POST', '/einladung/pruefen', { token })).d).toMatchObject({ art: 'firma', email: 'neu@test.de' });
    expect((await neu.ruf('POST', '/einladung/annehmen', { token, firma: 'Elektro Neu', name: 'Neu', email: 'andere@test.de', passwort: PW })).status).toBe(200);
    expect((await neu.ruf('GET', '/status')).d.nutzer).toMatchObject({ email: 'neu@test.de', firma: 'Elektro Neu', rolle: 'admin', betreiber: false });
    expect((await new Besucher().ruf('POST', '/einladung/annehmen', { token, firma: 'x', name: 'x', passwort: PW })).status).toBe(404);
  });
  it('verrät nicht, ob es ein Konto gibt', async () => {
    const b = new Besucher(), n = briefe.length;
    expect((await b.ruf('POST', '/registrieren', { email: 'chef@test.de' })).d).toEqual({ ok: true });
    await warten();
    expect(link()).toBeUndefined(); // nur Hinweis auf das vorhandene Konto
    expect((await b.ruf('POST', '/passwort-vergessen', { email: 'gibtesnicht@test.de' })).d).toEqual({ ok: true });
    await warten();
    expect(briefe).toHaveLength(n + 1);
  });
  it('setzt ein vergessenes Passwort zurück', async () => {
    const b = new Besucher();
    await b.ruf('POST', '/passwort-vergessen', { email: 'neu@test.de' });
    await warten();
    expect((await b.ruf('POST', '/einladung/annehmen', { token: link(), passwort: 'noch ein Passwort' })).status).toBe(200);
    expect((await neu.ruf('GET', '/projekte')).status).toBe(401);
    expect((await neu.ruf('POST', '/anmelden', { email: 'neu@test.de', passwort: 'noch ein Passwort' })).status).toBe(200);
  });
  it('begrenzt E-Mails und weist unklare Adressen ab', async () => {
    const b = new Besucher(), stati: number[] = [];
    for (let i = 0; i < 4; i++) stati.push((await b.ruf('POST', '/registrieren', { email: 'opfer@test.de' })).status);
    expect(stati).toEqual([200, 200, 200, 429]);
    for (const email of ['a,b@test.de', 'a@b.de;c@d.de', 'a@test.de\nBcc: x@y.de', '"a"@test.de']) expect((await b.ruf('POST', '/registrieren', { email })).status).toBe(400);
  });
  it('gibt es nur, wenn der Betreiber sie einschaltet', async () => {
    const b = new Besucher();
    post.registrierung = false;
    expect((await b.ruf('POST', '/registrieren', { email: 'x@test.de' })).status).toBe(403);
    expect((await b.ruf('GET', '/status')).d).toMatchObject({ registrierung: false, post: true });
    post.registrierung = true;
  });
  it('lässt den Betreiber Firmen sperren, aber nicht hineinsehen', async () => {
    expect((await neu.ruf('GET', '/firmen')).status).toBe(403);
    const f = (await chef.ruf('GET', '/firmen')).d as { id: string; name: string; eigene: boolean }[], id = f.find((x) => x.name === 'Elektro Neu')!.id;
    expect((await neu.ruf('PATCH', '/firmen/' + id, { gesperrt: false })).status).toBe(403);
    expect((await chef.ruf('PATCH', '/firmen/' + f.find((x) => x.eigene)!.id, { gesperrt: true })).status).toBe(409);
    const p = (await neu.ruf('POST', '/projekte', { daten: beispielProjekt() })).d;
    const v = (await neu.ruf('POST', `/projekte/${p.id}/versionen`, { version: 1 })).d;
    await neu.ruf('POST', `/projekte/${p.id}/versionen`, { version: 1, bestaetigt: v.hinweise });
    const { token } = (await neu.ruf('POST', `/projekte/${p.id}/link`, {})).d;
    expect((await new Besucher().ruf('POST', '/kunde', { token })).status).toBe(200);
    expect((await chef.ruf('GET', '/projekte/' + p.id)).status).toBe(404);
    await chef.ruf('PATCH', '/firmen/' + id, { gesperrt: true });
    expect((await neu.ruf('GET', '/projekte')).status).toBe(401);
    expect((await new Besucher().ruf('POST', '/anmelden', { email: 'neu@test.de', passwort: 'noch ein Passwort' })).status).toBe(401);
    expect((await new Besucher().ruf('POST', '/kunde', { token })).status).toBe(404);
    await chef.ruf('PATCH', '/firmen/' + id, { gesperrt: false });
    expect((await neu.ruf('GET', '/projekte')).status).toBe(200);
  });
});

it('verlangt für SMTP-Zugangsdaten eine verschlüsselte Verbindung', () => {
  expect(smtpAdresse('smtp://u:p@mail.test:587')).toContain('requireTLS=true');
  expect(smtpAdresse('smtp://mail.test:25')).not.toContain('requireTLS');
  expect(() => smtpAdresse('https://mail.test')).toThrow();
});

describe('Aufnahme ohne Netz', () => {
  const foto = { src: 'data:image/jpeg;base64,AAAA' };
  it('Platz für Pläne und Fotos je Firma ist begrenzt, Ersetzen zählt nur einmal', async () => {
    const eng = apiErstellen(db, { version: 'test', einrichtungscode: 'geheim', adresse: () => '1.2.3.4', regeln: () => regeln, speicherMb: 0.0002 });
    const { d: p } = await chef.ruf('POST', '/projekte', { daten: { ...beispielProjekt(), name: 'Platz' }, schritt: 'rooms' });
    const legen = (id: string, src = foto.src) => eng.request(`/projekte/${p.id}/vorlagen/${id}`, { method: 'PUT', body: JSON.stringify({ src }), headers: { host: 'app.test', cookie: chef.keks, 'content-type': 'application/json' } });
    await db.q('DELETE FROM vorlage');
    expect((await legen('a', foto.src + 'A'.repeat(120))).status).toBe(200);
    expect((await legen('a', foto.src + 'A'.repeat(124))).status).toBe(200);
    expect((await legen('b', foto.src + 'A'.repeat(40))).status).toBe(413);
    await chef.ruf('DELETE', '/projekte/' + p.id);
  });
  it('eine abgelaufene fremde Sperre hindert nicht am Nachreichen, eine fremde Änderung schon', async () => {
    const { d: p } = await chef.ruf('POST', '/projekte', { daten: { ...beispielProjekt(), name: 'Nachreichen' }, schritt: 'rooms' });
    const legen = (version: number) => chef.ruf('PUT', '/projekte/' + p.id, { daten: { ...beispielProjekt(), name: 'Offline' }, schritt: 'rooms', version, fenster: F2 });
    await chef.ruf('POST', `/projekte/${p.id}/sperre`, { art: 'holen', fenster: F1 });
    expect((await legen(1)).status).toBe(423);
    await db.q("UPDATE sperre SET gesehen = now() - interval '3 minutes'");
    expect((await legen(1)).status).toBe(200);
    expect((await legen(1)).status).toBe(409);
    await chef.ruf('DELETE', '/projekte/' + p.id);
  });
});

describe('Abgeschlossene Dokumente', () => {
  const echt = { ...regeln, platzhalter: false, stand: '2026-12-01', freigabe: { name: 'Pia', datum: '2026-12-02' } }, foto = 'data:image/jpeg;base64,AAAA';
  let id = '', echteApp: ReturnType<typeof apiErstellen>, erstes = '';
  const mit = async (b: Besucher, pfad: string, methode = 'GET', daten?: unknown) => {
    const r = await echteApp.request(pfad, { method: methode, body: daten === undefined ? undefined : JSON.stringify(daten), headers: { host: 'app.test', cookie: b.keks, 'content-type': 'application/json' } });
    return { status: r.status, d: (await r.json()) as any };
  };
  const ablegen = async (S: object) => {
    const { d } = await mit(chef, '/projekte/' + id);
    const r = await mit(chef, '/projekte/' + id, 'PUT', { daten: S, schritt: 'protokolle', version: d.version, fenster: F1 });
    expect(r.status).toBe(200);
    return r.d.version as number;
  };
  const mitProtokoll = () => { const S = beispielProjekt(); offeneAnschliessen(S); return { S, x: fertigesProtokoll(S, echt) }; };
  beforeAll(async () => {
    echteApp = apiErstellen(db, { version: 'test', einrichtungscode: 'geheim', adresse: () => '9.9.9.9', regeln: () => echt });
    id = (await mit(chef, '/projekte', 'POST', { daten: beispielProjekt(), schritt: 'rooms' })).d.id;
  });

  it('Prüfprotokolle nur durch eingetragene Prüfer und nie mit Platzhalterwerten', async () => {
    const { S, x } = mitProtokoll(), version = await ablegen(S), ab = { protokoll: x.id, version, fenster: F1 };
    expect((await mit(chef, `/projekte/${id}/dokumente`, 'POST', ab)).d.fehler).toContain('Prüfer');
    const ich = (await chef.ruf('GET', '/status')).d.nutzer.id;
    expect((await chef.ruf('PATCH', '/nutzer/' + ich, { pruefer: true })).status).toBe(400);
    expect((await chef.ruf('PATCH', '/nutzer/' + ich, { pruefer: true, qualifikation: 'Meister' })).status).toBe(200);
    expect((await chef.ruf('POST', `/projekte/${id}/dokumente`, ab)).d.fehler).toContain('Platzhalterwerte');
  });
  it('schließt ab, nimmt den Entwurf aus dem Projekt und weist Unvollständiges zurück', async () => {
    const { S, x } = mitProtokoll();
    x.angaben.ort = '';
    let version = await ablegen(S);
    expect((await mit(chef, `/projekte/${id}/dokumente`, 'POST', { protokoll: x.id, version, fenster: F1 })).d.fehler).toContain('Ort der Anlage');
    const gut = mitProtokoll();
    version = await ablegen(gut.S);
    expect((await mit(chef, `/projekte/${id}/dokumente`, 'POST', { protokoll: gut.x.id, version: version - 1, fenster: F1 })).status).toBe(409);
    const r = await mit(chef, `/projekte/${id}/dokumente`, 'POST', { protokoll: gut.x.id, version, fenster: F1 });
    expect(r).toMatchObject({ status: 200, d: { nr: 1 } });
    erstes = r.d.id;
    expect((await mit(chef, '/projekte/' + id)).d).toMatchObject({ version: r.d.version });
    expect((await mit(chef, '/projekte/' + id)).d.daten.protokolle).toBeUndefined();
    const d = (await mit(chef, '/dokumente/' + erstes)).d;
    expect(d.blatt).toContain('R iso');
    expect((await fremd.ruf('GET', '/dokumente/' + erstes)).status).toBe(404);
    expect((await mit(chef, `/projekte/${id}/dokumente`)).d).toHaveLength(1);
    const beleg = await chef.ruf('POST', '/beleg', { summe: d.summe });
    expect(beleg.d).toMatchObject({ nr: 1, stand: 'echt' });
    expect((await chef.ruf('POST', '/beleg', { summe: '0'.repeat(64) })).status).toBe(404);
  });
  it('die Datenbank selbst verweigert Ändern und Löschen', async () => {
    for (const sql of ['DELETE FROM kette', "UPDATE kette SET wer = 'x'", 'DELETE FROM dokument', "UPDATE dokument SET inhalt = '{}'", 'UPDATE dokument SET inhalt = NULL', "UPDATE dokument SET aufbewahren_bis = '2000-01-01'", 'TRUNCATE kette', 'DELETE FROM projekt']) await expect(db.q(sql), sql).rejects.toThrow();
    expect((await mit(chef, '/projekte/' + id, 'DELETE')).d.fehler).toContain('archivieren');
    expect((await mit(chef, `/projekte/${id}/archiv`, 'POST', { archiviert: true })).status).toBe(200);
    expect((await mit(chef, '/projekte')).d.find((p: any) => p.id === id).archiviert).toBe(true);
    expect((await mit(chef, '/kette')).d).toMatchObject({ dokumente: 1, fehler: [] });
  });
  it('berichtigt nur einmal und nur mit Grund; Fotos der Bestandsaufnahme liegen im Dokument', async () => {
    const { S, x } = mitProtokoll();
    x.korrektur = { id: erstes, nr: 1, grund: 'Zahlendreher' };
    x.unterschriften![0].summe = inhaltSumme(S, x, echt);
    const kopie = structuredClone(x);
    let version = await ablegen(S);
    expect((await mit(chef, `/projekte/${id}/dokumente`, 'POST', { protokoll: x.id, version, fenster: F1 })).d.nr).toBe(2);
    S.protokolle = [kopie];
    version = await ablegen(S);
    expect((await mit(chef, `/projekte/${id}/dokumente`, 'POST', { protokoll: x.id, version, fenster: F1 })).status).toBe(409);
    const B = beispielProjekt(), y = protokollAnlegen(B, 'bestand', [], '2026-01-01');
    B.befunde = [{ id: ++B.n, stufe: 'ok', text: 'Kasten', fotos: ['b1-a'] }];
    Object.assign(y.angaben, { auftraggeber: 'A', ort: 'B' });
    y.unterschriften = [{ k: 'betrieb', name: 'C', zeit: '2026-01-01T10:00:00.000Z', striche: [[1, 1, 2, 2]], summe: inhaltSumme(B, y, echt) }];
    version = await ablegen(B);
    expect((await mit(chef, `/projekte/${id}/dokumente`, 'POST', { protokoll: y.id, version, fenster: F1 })).d.fehler).toContain('Foto');
    await mit(chef, `/projekte/${id}/vorlagen/b1-a`, 'PUT', { src: foto });
    const r = await mit(chef, `/projekte/${id}/dokumente`, 'POST', { protokoll: y.id, version, fenster: F1 });
    expect(r.d.nr).toBe(3);
    expect((await mit(chef, '/dokumente/' + r.d.id)).d.fotos).toEqual({ 'b1-a': foto });
    expect((await mit(chef, '/kette')).d).toMatchObject({ dokumente: 3, fehler: [] });
    const zip = await echteApp.request(`/projekte/${id}/archiv.zip`, { headers: { cookie: chef.keks } });
    expect(Buffer.from(await zip.arrayBuffer()).toString('latin1')).toContain('dokumente/003.html');
  });
  it('entdeckt Eingriffe an der Datenbank vorbei', async () => {
    await db.q('ALTER TABLE dokument DISABLE TRIGGER fest');
    await db.q("UPDATE dokument SET inhalt = replace(inhalt, 'Musterweg', 'Anderweg') WHERE nr = 1");
    expect((await mit(chef, '/kette')).d.fehler).toEqual(['Dokument Nr. 1 wurde verändert.']);
    expect((await mit(chef, '/dokumente/' + erstes)).status).toBe(409);
    await db.q("UPDATE dokument SET inhalt = replace(inhalt, 'Anderweg', 'Musterweg'), aufbewahren_bis = '2020-01-01' WHERE nr = 1");
    await db.q('ALTER TABLE dokument ENABLE TRIGGER fest');
  });
  it('nach Ablauf der Aufbewahrung darf der Inhalt weg, die Kette bleibt vollständig', async () => {
    expect((await mit(chef, `/dokumente/${(await mit(chef, `/projekte/${id}/dokumente`)).d[0].id}/leeren`, 'POST', {})).status).toBe(409);
    expect((await mit(chef, `/dokumente/${erstes}/leeren`, 'POST', {})).status).toBe(200);
    expect((await mit(chef, '/dokumente/' + erstes)).status).toBe(404);
    expect((await mit(chef, '/kette')).d).toMatchObject({ dokumente: 2, fehler: [] });
    expect((await chef.ruf('PUT', '/firma/fristen', { pruefung: 0 })).status).toBe(400);
    expect((await chef.ruf('PUT', '/firma/fristen', { pruefung: 10, abnahme: '' })).status).toBe(200);
  });
  it('das Messprotokoll fürs Datennetz folgt denselben Regeln wie das Prüfprotokoll', async () => {
    const S = datenPlan(), x = fertigesDatenprotokoll(S, echt), version = await ablegen(S), ab = { protokoll: x.id, version, fenster: F1 }, ich = (await chef.ruf('GET', '/status')).d.nutzer.id;
    expect((await chef.ruf('POST', `/projekte/${id}/dokumente`, ab)).d.fehler).toContain('Platzhalterwerte');
    await chef.ruf('PATCH', '/nutzer/' + ich, { pruefer: false });
    expect((await mit(chef, `/projekte/${id}/dokumente`, 'POST', ab)).status).toBe(403);
    await chef.ruf('PATCH', '/nutzer/' + ich, { pruefer: true, qualifikation: 'Meister' });
    const r = await mit(chef, `/projekte/${id}/dokumente`, 'POST', ab);
    expect(r).toMatchObject({ status: 200, d: { nr: 4 } });
    expect((await mit(chef, '/dokumente/' + r.d.id)).d.blatt).toContain('Glasfaserleitung OS2');
  });
});

describe('Eigene Grenzwerte', () => {
  const meister = new Besucher(), pruefer = new Besucher(), lehrling = new Besucher();
  let version = 0, d: any;
  const alle = ABSCHNITTE.map((a) => a.k), holen = async (b: Besucher) => (await b.ruf('GET', '/regeln/entwurf')).d;
  const sichern = async (b: Besucher, geprueft: string[] = []) => { const r = await b.ruf('PUT', '/regeln/entwurf', { daten: d, geprueft, version }); if (r.status === 200) version = r.d.version; return r; };
  beforeAll(async () => {
    await beitreten(meister, chef, { rolle: 'meister' }, 'gmeister');
    await beitreten(pruefer, chef, { rolle: 'mitarbeiter' }, 'gpruefer');
    await beitreten(lehrling, chef, { rolle: 'mitarbeiter' }, 'glehrling');
    await chef.ruf('PATCH', '/nutzer/' + (await pruefer.ruf('GET', '/status')).d.nutzer.id, { pruefer: true, qualifikation: 'Elektromeister' });
  });
  it('gelten zuerst nicht, und nicht jeder darf sie eintragen', async () => {
    expect((await lehrling.ruf('GET', '/regeln')).d).toEqual({ daten: null });
    expect((await new Besucher().ruf('GET', '/regeln')).status).toBe(401);
    expect((await lehrling.ruf('GET', '/regeln/entwurf')).status).toBe(403);
    expect((await lehrling.ruf('PUT', '/regeln/entwurf', { daten: {}, version: 0 })).status).toBe(403);
    expect(await holen(meister)).toMatchObject({ version: 0, geprueft: [], gilt: null, pruefer: true, fassungen: [] });
  });
  it('lässt Admins eintragen, aber nur Meister und Prüfer bestätigen und freigeben', async () => {
    d = (await holen(meister)).daten;
    d.quelle = 'Eigene Unterlagen';
    d.spannungsfall.grenzeProzent = 2.2;
    const ich = (await chef.ruf('GET', '/status')).d.nutzer;
    await chef.ruf('PATCH', '/nutzer/' + ich.id, { pruefer: false });
    expect((await meister.ruf('GET', '/status')).d.nutzer).toMatchObject({ pruefer: true, qualifikation: 'Meister' });
    expect((await sichern(chef, alle)).d.geprueft).toEqual([]);
    expect((await chef.ruf('POST', '/regeln/freigeben', { version })).status).toBe(403);
    expect((await pruefer.ruf('POST', '/regeln/freigeben', { version })).status).toBe(409);
    expect((await sichern(pruefer, alle)).d.geprueft).toEqual(alle);
    // Ein Admin ohne Prüferlaubnis ändert danach einen Wert: Die Bestätigung dieses Abschnitts ist weg
    d.motoren.anlaufSpannungsfallProzent = 5.5;
    expect((await sichern(chef, alle)).d.geprueft).toEqual(alle.filter((k) => k !== 'motoren'));
    await chef.ruf('PATCH', '/nutzer/' + ich.id, { pruefer: ich.pruefer });
    expect((await pruefer.ruf('POST', '/regeln/freigeben', { version })).d.fehler).toContain('Motoren');
    expect((await pruefer.ruf('PUT', '/regeln/entwurf', { daten: d, geprueft: alle, version: version - 1 })).status).toBe(409);
    await sichern(pruefer, alle);
    expect((await pruefer.ruf('POST', '/regeln/freigeben', { version: version - 1 })).status).toBe(409);
    expect((await pruefer.ruf('POST', '/regeln/freigeben', { version })).d).toEqual({ nr: 1 });
  });
  it('gelten danach für die ganze Firma, aber für keine andere', async () => {
    const { daten } = (await lehrling.ruf('GET', '/regeln')).d;
    expect(daten).toMatchObject({ platzhalter: false, spannungsfall: { grenzeProzent: 2.2 }, freigabe: { name: 'gpruefer, Elektromeister' } });
    expect((await fremd.ruf('GET', '/regeln')).d).toEqual({ daten: null });
    expect((await fremd.ruf('GET', '/regeln/fassungen/1')).status).toBe(404);
    const { d: p } = await meister.ruf('POST', '/projekte', { daten: beispielProjekt() });
    let r = (await meister.ruf('POST', `/projekte/${p.id}/versionen`, { version: p.version })).d;
    if (r.hinweise) r = (await meister.ruf('POST', `/projekte/${p.id}/versionen`, { version: p.version, bestaetigt: r.hinweise })).d;
    expect((await meister.ruf('GET', `/projekte/${p.id}/versionen/${r.nr}`)).d.stand.platzhalter).toBe(false);
  });
  it('schließen kein Protokoll mit anderen Werten ab, als der Prüfer gesehen hat', async () => {
    const S = beispielProjekt();
    protokollAnlegen(S, 'arbeit', [], '2026-12-29');
    const { d: p } = await pruefer.ruf('POST', '/projekte', { daten: S });
    const r = await pruefer.ruf('POST', `/projekte/${p.id}/dokumente`, { protokoll: S.protokolle![0].id, version: p.version, fenster: F1, regelSumme: 'alt' });
    expect(r.status).toBe(409);
    expect(r.d.fehler).toContain('Grenzwerte haben sich geändert');
  });
  it('Fassungen stehen fest und lassen sich nur ablösen oder zurückziehen', async () => {
    await expect(db.q("UPDATE regelfassung SET wer = 'x'")).rejects.toThrow('nicht ändern');
    await expect(db.q('DELETE FROM regelfassung')).rejects.toThrow('nicht ändern');
    expect(await holen(meister)).toMatchObject({ version: 0, gilt: 1, geprueft: alle });
    expect((await lehrling.ruf('POST', '/regeln/zurueckziehen', {})).status).toBe(403);
    expect((await chef.ruf('POST', '/regeln/zurueckziehen', {})).d).toEqual({ nr: 2 });
    expect((await chef.ruf('POST', '/regeln/zurueckziehen', {})).status).toBe(409);
    expect((await lehrling.ruf('GET', '/regeln')).d).toEqual({ daten: null });
    expect((await meister.ruf('GET', '/regeln/fassungen/1')).d.daten.quelle).toBe('Eigene Unterlagen');
  });
});
