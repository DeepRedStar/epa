import { expect, test } from 'vitest';
import regelDatei from '../public/regeln/regeln.json' with { type: 'json' };
import { ABSCHNITTE, bestaetigtBleibt, felderVon, regelLuecken, regelnBereinigen, wertSetzen, wertVon, wieVorlage, type Regeldaten } from '../src/rechnen/regelfelder';
import { regelnPruefen } from '../src/rechnen/regeln';

const datei = regelDatei as unknown as Regeldaten, alle = ABSCHNITTE.map((a) => a.k), kopie = () => regelnBereinigen(structuredClone(datei));

test('jeder Wert der Regeldatei hat ein Feld auf der Seite', () => {
  const { platzhalter: _, ...ohne } = datei;
  // Alles, was kein Feld hat, ginge beim Bereinigen verloren und fiele hier auf
  // Bei Ankreuzfeldern zählt die Reihenfolge nicht
  const sortiert = (x: unknown): unknown => (Array.isArray(x) ? (x.every((y) => typeof y === 'string') ? [...x].sort() : x.map(sortiert)) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, sortiert(v)])) : x);
  expect(sortiert(kopie())).toEqual(sortiert({ ...ohne, platzhalter: false }));
});
test('Titel und Wege sind eindeutig', () => {
  const f = ABSCHNITTE.flatMap((a) => felderVon(datei, a));
  expect(new Set(f.map((x) => x.pfad)).size).toBe(f.length);
  expect(new Set(f.map((x) => x.titel)).size).toBe(f.length);
});
test('freigeben geht erst mit Herkunft und allen Bestätigungen', () => {
  const d = kopie();
  expect(regelLuecken(d, alle)).toEqual([]);
  expect(() => regelnPruefen(d)).not.toThrow();
  expect(regelLuecken(d, alle.filter((k) => k !== 'kabel'))).toEqual(['Rohre, Kanäle und Leitungsmaße: noch nicht bestätigt']);
  d.quelle = '';
  expect(regelLuecken(d, alle)).toEqual(['Herkunft der Werte eintragen']);
});
test('leere und unmögliche Werte werden benannt', () => {
  const d = kopie();
  wertSetzen(d, 'verteiler/teJeReihe', null);
  expect(regelLuecken(d, alle)).toEqual(['Verteiler und FI-Schutzschalter: Es fehlt Plätze je Reihe']);
  wertSetzen(d, 'verteiler/teJeReihe', 2);
  expect(regelLuecken(d, alle)).toEqual(['Plätze je Reihe muss mindestens 4 sein']);
});
test('Unbekanntes, falsche Typen und Auszeichnungen kommen nicht hinein', () => {
  const d = regelnBereinigen({ ...structuredClone(datei), boese: 1, leitfaehigkeit: '56', quelle: '<img src=x>', umgebung: { ip: { bad: '<b>' }, fi: ['bad', 'mond'] } });
  expect(d.boese).toBeUndefined();
  expect(d.leitfaehigkeit).toBeNull();
  expect(d.quelle).not.toMatch(/[<>]/);
  expect(wertVon(d, 'umgebung/ip/bad')).toBeNull();
  expect(wertVon(d, 'umgebung/fi')).toEqual(['bad']);
  expect(regelnBereinigen(null).querschnitte).toEqual([]);
});
test('neue Querschnitte bringen ihre Belastbarkeit beim Sortieren mit', () => {
  const x = structuredClone(datei) as { querschnitte: number[]; strombelastbarkeit: Record<string, { zweiAdern: number[]; dreiAdern: number[] }> }, n = x.querschnitte.length;
  x.querschnitte.push(0.75);
  for (const v of Object.values(x.strombelastbarkeit)) { v.zweiAdern.push(7); v.dreiAdern.push(6); }
  const d = regelnBereinigen(x);
  expect((d.querschnitte as number[])[0]).toBe(0.75);
  expect((wertVon(d, 'strombelastbarkeit/C/zweiAdern') as number[]).slice(0, 2)).toEqual([7, x.strombelastbarkeit.C.zweiAdern[0]]);
  expect(d.querschnitte).toHaveLength(n + 1);
});
test('eine Änderung hebt nur die Bestätigung ihres Abschnitts auf', () => {
  const alt = kopie(), neu = kopie();
  wertSetzen(neu, 'motoren/anlaufSpannungsfallProzent', 7);
  expect(bestaetigtBleibt(alt, neu, alle)).toEqual(alle.filter((k) => k !== 'motoren'));
  delete neu.netz;
  expect(bestaetigtBleibt(alt, neu, alle)).not.toContain('netz');
});
test('zählt, was noch wie in der mitgelieferten Datei steht', () => {
  const d = kopie(), a = ABSCHNITTE.find((x) => x.k === 'motoren')!;
  expect(wieVorlage(d, datei, a)).toHaveLength(a.felder.length);
  wertSetzen(d, 'motoren/kennlinien/B', 4.5);
  expect(wieVorlage(d, datei, a).map((f) => f.pfad)).not.toContain('motoren/kennlinien/B');
});
test('weggelassene Abschnitte brauchen keine Bestätigung', () => {
  const d = kopie();
  for (const a of ABSCHNITTE) if (!a.pflicht) delete d[a.k];
  expect(regelLuecken(d, ['grundlagen', 'belastbarkeit', 'stromkreise', 'verteiler'])).toEqual([]);
});

test('jeder Abschnitt hat einen eigenen Namen, denn daran hängen gespeicherte Bestätigungen', () => {
  expect(new Set(alle).size).toBe(alle.length);
});
