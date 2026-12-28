import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { apiErstellen } from '../server/api';
import { schemaAktualisieren, type Datenbank } from '../server/datenbank';
import { beispielProjekt } from '../src/modell/projekt';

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
  app = apiErstellen(db, { version: 'test', einrichtungscode: 'geheim', adresse: () => '1.2.3.4' });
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

describe('Projekte', () => {
  let id = '';
  it('legt an, speichert und erkennt veraltete Stände', async () => {
    const S = beispielProjekt(), neu = await azubi.ruf('POST', '/projekte', { daten: S, schritt: 'devices' });
    id = neu.d.id;
    expect(neu.d.version).toBe(1);
    S.name = 'Geändert';
    expect((await azubi.ruf('PUT', '/projekte/' + id, { daten: S, schritt: 'check', version: 1 })).d.version).toBe(2);
    expect((await azubi.ruf('PUT', '/projekte/' + id, { daten: S, schritt: 'check', version: 1 })).status).toBe(409);
    expect((await azubi.ruf('GET', '/projekte/' + id)).d).toMatchObject({ daten: S, schritt: 'check', version: 2 });
  });
  it('zeigt Projekte dem Besitzer und Admins seiner Firma, sonst niemandem', async () => {
    const kollege = new Besucher();
    await beitreten(kollege, chef, { rolle: 'meister' }, 'kollege');
    expect((await chef.ruf('GET', '/projekte')).d[0]).toMatchObject({ id, besitzer: 'azubi', eigenes: false, raeume: 3 });
    for (const b of [kollege, fremd]) {
      expect((await b.ruf('GET', '/projekte')).d).toEqual([]);
      expect((await b.ruf('GET', '/projekte/' + id)).status).toBe(404);
      expect((await b.ruf('PUT', '/projekte/' + id, { daten: beispielProjekt(), version: 2 })).status).toBe(404);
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
