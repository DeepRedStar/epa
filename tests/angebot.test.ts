import { expect, test } from 'vitest';
import regelDatei from '../public/regeln/regeln.json' with { type: 'json' };
import { projektLesen } from '../src/modell/pruefen';
import { beispielProjekt } from '../src/modell/projekt';
import { angebotRechnen, aufmassRechnen } from '../src/rechnen/angebot';
import { freigabeErstellen } from '../src/rechnen/freigabe';
import type { Materialliste } from '../src/rechnen/material';
import { regelnPruefen } from '../src/rechnen/regeln';

const m: Materialliste = { positionen: [{ key: 'a', gruppe: 'Geräte', name: 'Dose', menge: 3, einheit: 'Stück' }, { key: 'b', gruppe: 'Leitungen', name: 'Leitung', menge: 10, einheit: 'm' }], summe: 0, ohnePreis: 0, hinweise: [] };
const projekt = () => ({ ...beispielProjekt(), preise: { a: 10, b: 0.5 }, angebot: { satz: 60, aufschlag: 10, zeiten: { a: 15 }, zusatz: [{ text: 'Anfahrt', menge: 1, einheit: 'pauschal', preis: 40 }] } });

test('Einzelpreis aus Material mit Zuschlag und Montage', () => {
  const r = angebotRechnen(projekt(), m);
  expect(r.zeilen.map((x) => [x.ep, x.gp])).toEqual([[26, 78], [0.55, 5.5], [40, 40]]);
  expect(r).toMatchObject({ offen: 0, netto: 123.5, steuer: 23.47, brutto: 146.97, stunden: 0.75 });
});
test('fehlende Preise und fehlender Stundensatz bleiben offen', () => {
  const S = projekt() as ReturnType<typeof beispielProjekt>;
  delete S.preise!.b; delete S.angebot!.satz;
  const r = angebotRechnen(S, m);
  expect(r.zeilen.map((x) => x.ep)).toEqual([null, null, 40]);
  expect(r).toMatchObject({ offen: 2, netto: 40 });
});
test('Umsatzsteuer 0 ist möglich', () => {
  const S = projekt() as ReturnType<typeof beispielProjekt>; S.angebot!.ust = 0;
  expect(angebotRechnen(S, m)).toMatchObject({ steuer: 0, brutto: 123.5 });
});
test('Aufmaß zählt Gemessenes und behält, was aus dem Plan verschwunden ist', () => {
  const S = { ...projekt(), aufmass: [{ key: 'a', name: 'Dose', einheit: 'Stück', menge: 4 }, { key: 'weg', name: 'Alte Dose', einheit: 'Stück', menge: 2 }] };
  const r = aufmassRechnen(S, m);
  expect(r.zeilen.map((x) => [x.name, x.plan, x.menge, x.gemessen])).toEqual([['Dose', 3, 4, true], ['Leitung', 10, 10, false], ['Alte Dose', null, 2, true], ['Anfahrt', 1, 1, true]]);
  expect(r).toMatchObject({ ungemessen: 1, offen: 1, netto: 149.5 });
  expect(projektLesen(JSON.parse(JSON.stringify(S)))).toEqual(S);
});
test('Kunden sehen weder Angebot noch Aufmaß', () => {
  const k = JSON.stringify(freigabeErstellen({ ...projekt(), aufmass: [{ key: 'a', name: 'Dose', einheit: 'Stück', menge: 4 }] }, regelnPruefen(regelDatei)).kunde);
  for (const x of ['angebot', 'aufmass', 'preise', 'Anfahrt']) expect(k).not.toContain(x);
});
