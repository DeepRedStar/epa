import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import paket from '../package.json' with { type: 'json' };
import desktopPaket from '../desktop/package.json' with { type: 'json' };
import { desktopStarten, type Desktop } from '../server/desktop';
import { SCHEMA_STAND } from '../server/datenbank';
import { verbindenLokal } from '../server/lokal';
import { beispielProjekt } from '../src/modell/projekt';

const ordner = mkdtempSync(join(tmpdir(), 'epa-')), datei = join(ordner, 'Meine Sicherung.tar.gz');
let d: Desktop, keks = '';
const starten = async () => { d = await desktopStarten({ ordner, oberflaeche: 'public', port: 0 }); };
const ruf = async (pfad: string, daten?: unknown) => {
  const u = new URL(d.url), r = await fetch(`${u.origin}/api${pfad}`, { method: daten ? 'POST' : 'GET', headers: { cookie: keks, 'content-type': 'application/json', origin: u.origin }, body: daten ? JSON.stringify(daten) : undefined });
  keks = r.headers.get('set-cookie')?.split(';')[0] ?? keks;
  return { status: r.status, d: (await r.json()) as any };
};
const namen = async () => (await ruf('/projekte')).d.map((p: any) => p.name).sort();
const anlegen = (name: string) => ruf('/projekte', { daten: { ...beispielProjekt(), name }, schritt: 'rooms' });
beforeAll(starten);
afterAll(async () => { await d.beenden(); rmSync(ordner, { recursive: true, force: true }); });

test('Programm und App tragen dieselbe Version', () => { expect(desktopPaket.version).toBe(paket.version); });
test('ist nur auf diesem Gerät erreichbar und lässt sich nur mit dem mitgegebenen Code einrichten', async () => {
  expect(d.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/#code=.{40,}$/);
  expect(await d.passwortLink()).toBeNull();
  const wer = { firma: 'Muster', name: 'Pia', email: 'pia@example.org', passwort: 'ein langes Passwort' };
  expect((await ruf('/einrichten', { ...wer, code: 'falsch' })).status).toBe(403);
  expect((await ruf('/einrichten', { ...wer, code: d.url.split('#code=')[1] })).status).toBe(200);
  expect((await anlegen('Eins')).status).toBe(200);
});
test('Daten und Anmeldung überstehen einen Neustart', async () => {
  await d.beenden();
  await starten();
  expect(d.url).not.toContain('#');
  expect(await namen()).toEqual(['Eins']);
});
test('Sicherung zurückspielen ersetzt den Stand beim nächsten Start und behält den alten', async () => {
  await d.sichern(datei);
  await anlegen('Zwei');
  await d.zurueckspielen(datei);
  expect(await namen()).toEqual(['Eins', 'Zwei']);
  await d.beenden();
  await starten();
  expect(await namen()).toEqual(['Eins']);
  expect(readdirSync(ordner).filter((f) => f.startsWith('datenbank-alt-'))).toHaveLength(1);
  expect(existsSync(join(ordner, 'datenbank-neu'))).toBe(false);
});
test('Fremdes, Beschädigtes und Neueres spielt es nicht ein', async () => {
  const kaputt = join(ordner, 'kaputt.tar.gz'), inhalt = readFileSync(datei);
  for (const x of [Buffer.from('kein Archiv'), inhalt.subarray(0, inhalt.length / 2)]) { writeFileSync(kaputt, x); await expect(d.zurueckspielen(kaputt)).rejects.toThrow('keine Sicherung'); }
  const neuer = await verbindenLokal(join(ordner, 'neuer'), inhalt);
  await neuer.q('INSERT INTO schema_stand VALUES ($1)', [SCHEMA_STAND + 1]);
  writeFileSync(kaputt, await neuer.sichern());
  await neuer.ende();
  await expect(d.zurueckspielen(kaputt)).rejects.toThrow('neueren Version');
  await d.beenden();
  await starten();
  expect(await namen()).toEqual(['Eins']);
}, 30_000);
test('sichert vor einer Aktualisierung von selbst, aber nicht bei jedem Start', async () => {
  expect(readdirSync(join(ordner, 'sicherungen'))).toEqual([]);
  await d.beenden();
  writeFileSync(join(ordner, 'stand.json'), '{"version":"0.0.1"}');
  await starten();
  expect(readdirSync(join(ordner, 'sicherungen'))).toHaveLength(1);
  expect(await namen()).toEqual(['Eins']);
});
test('der Betreiber kann ein vergessenes Passwort neu setzen', async () => {
  const token = (await d.passwortLink())!.split('#einladung=')[1];
  expect((await ruf('/einladung/pruefen', { token })).d).toMatchObject({ art: 'passwort' });
});
