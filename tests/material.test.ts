import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { offeneAnschliessen } from '../src/modell/anschliessen';
import { beispielProjekt } from '../src/modell/projekt';
import { betrag, materialErmitteln } from '../src/rechnen/material';
import { projektPruefen } from '../src/rechnen/pruefung';
import { regelnPruefen } from '../src/rechnen/regeln';

const R = regelnPruefen(JSON.parse(readFileSync('public/regeln/regeln.json', 'utf8')));
function liste(S = beispielProjekt()) {
  const wege = wegeBerechnen(S), p = projektPruefen(S, wege, stromkreiseBilden(S), R);
  return { m: materialErmitteln(S, wege, p, R), wege, S };
}
const menge = (m: ReturnType<typeof liste>['m'], key: string) => m.positionen.find((p) => p.key === key)?.menge;

it('zählt Geräte, Schutzgeräte und Leitungen', () => {
  const S = beispielProjekt();
  S.cables.forEach((c) => { if (c.id !== 41 && c.id !== 43) c.kreis = { A: 6 }; });
  const { m, wege } = liste(S), l = (...ids: number[]) => Math.ceil(ids.reduce((s, id) => s + wege.get(id)!.l, 0) * 1.1);
  expect(menge(m, 'leitung-3x6')).toBe(l(40, 41, 42, 43));
  expect(menge(m, 'leitung-5x6')).toBe(l(44));
  expect(menge(m, 'steckdose')).toBe(5);
  // Zwei Dosen klemmen weiter: Steckdose 21 und Schalter 24
  expect([menge(m, 'geraetedose'), menge(m, 'geraetedose-tief')]).toEqual([4, 2]);
  expect(m.positionen.filter((p) => p.key.startsWith('fi-')).reduce((s, p) => s + p.menge, 0)).toBe(2);
  expect(m.positionen.filter((p) => p.key.startsWith('ls-')).reduce((s, p) => s + p.menge, 0)).toBe(3);
});
it('weist auf nicht angeschlossene Geräte hin', () => {
  expect(liste().m.hinweise[0]).toContain('3 Geräte');
  const S = beispielProjekt();
  offeneAnschliessen(S);
  expect(liste(S).m.hinweise).toEqual([]);
});
it('rechnet mit eingetragenen Preisen', () => {
  const S = beispielProjekt();
  S.preise = { steckdose: 4.35, schalter: 0, unbekannt: 99 };
  const { m } = liste(S);
  expect(m.summe).toBeCloseTo(21.75);
  expect(m.ohnePreis).toBe(m.positionen.length - 2);
  expect(betrag({ key: '', gruppe: 'Geräte', name: '', einheit: 'm', menge: 3, preis: 0.335 })).toBe(1.01);
});
