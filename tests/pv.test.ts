import { expect, test } from 'vitest';
import regelDatei from '../public/regeln/regeln.json' with { type: 'json' };
import { projektLesen } from '../src/modell/pruefen';
import { beispielProjekt } from '../src/modell/projekt';
import type { Energie } from '../src/modell/typen';
import { notbetrieb, pvRechnen } from '../src/rechnen/pv';
import { regelnPruefen } from '../src/rechnen/regeln';

const r = regelnPruefen(regelDatei);
r.energie!.pv = { kalt: -15, warm: 65, spannungsfall: 1 };
r.leitfaehigkeit = 50;
const pv: Energie = { art: 'pv', module: 10, uoc: 40, ump: 30, isc: 14, imp: 12, tk: 0.25, umax: 600, umin: 200, iein: 15, dcq: 4, dcl: 20 };
const stufen = (e: Energie) => pvRechnen(e, r)!.meldungen.map((m) => m.stufe);

test('Spannung bei Kälte und Hitze, Strom und Spannungsfall', () => {
  const x = pvRechnen(pv, r)!;
  expect(x.kalt).toBeCloseTo(440); // 400 V, 40 Grad kälter, 10 % mehr
  expect(x.warm).toBeCloseTo(270);
  expect(x.du).toBeCloseTo(0.8); // 2 · 20 m · 12 A / (50 · 4) = 2,4 V von 300 V
  expect(stufen(pv)).toEqual(['ok', 'ok', 'ok', 'ok']);
});
test('zu viele Module sind unzulässig, zu wenige kosten Ertrag', () => {
  expect(stufen({ ...pv, module: 14 })[0]).toBe('unzulaessig');
  expect(stufen({ ...pv, module: 7 })[1]).toBe('pruefen');
  expect(stufen({ ...pv, isc: 16 })[2]).toBe('unzulaessig');
  expect(stufen({ ...pv, dcl: 40 })[3]).toBe('pruefen');
});
test('ohne Angaben keine Prüfung, unvollständige werden benannt', () => {
  expect(pvRechnen({ art: 'pv', kwp: 8 }, r)).toBeNull();
  const x = pvRechnen({ art: 'pv', module: 10 }, r)!;
  expect(x.meldungen).toHaveLength(1);
  expect(x.meldungen[0]).toMatchObject({ stufe: 'pruefen' });
  expect(x.fehlt).toContain('Höchste Eingangsspannung in V');
});
test('ohne Temperaturen in der Regeldatei bleibt es bei einem Hinweis', () => {
  const alt = structuredClone(r);
  delete alt.energie!.pv;
  expect(pvRechnen(pv, alt)!.meldungen.map((m) => m.stufe)).toEqual(['pruefen']);
});
test('Ersatzbetrieb: Leistung und Dauer', () => {
  const e: Energie = { art: 'speicher', kwh: 10, ersatz: true, notlast: 2000 };
  expect(notbetrieb(e, 5000)).toMatchObject({ stunden: 5, meldung: { stufe: 'ok' } });
  expect(notbetrieb({ ...e, notlast: 6000 }, 5000)!.meldung.stufe).toBe('unzulaessig');
  expect(notbetrieb({ ...e, ersatz: undefined }, 5000)).toBeNull();
});
test('Angaben überstehen Speichern und Laden', () => {
  const S = beispielProjekt();
  S.devs.push({ id: ++S.n, t: 'big', w: 1, s: 3, d: 1, h: 1, p: 6900, ph: 3, energie: pv }, { id: ++S.n, t: 'big', w: 1, s: 3.5, d: 1, h: 1, p: 5000, ph: 3, energie: { art: 'speicher', ersatz: true, notlast: 2000 } });
  expect(projektLesen(JSON.parse(JSON.stringify(S)))).toEqual(S);
});
