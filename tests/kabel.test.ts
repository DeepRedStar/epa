import { describe, expect, test } from 'vitest';
import regelDatei from '../public/regeln/regeln.json' with { type: 'json' };
import { offeneAnschliessen } from '../src/modell/anschliessen';
import { geschossAnlegen } from '../src/modell/geschosse';
import { nummernFestschreiben, nummernFreigeben } from '../src/modell/kabel';
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { netzVerbinden } from '../src/modell/netz';
import { projektLesen } from '../src/modell/pruefen';
import { aufraeumen, beispielProjekt, loeschen, verteiler } from '../src/modell/projekt';
import type { Projekt, WandGeraet } from '../src/modell/typen';
import { bestellen, csv, kabelPlanen, klemmenMaterial, type Kabel } from '../src/rechnen/kabel';
import { materialErmitteln } from '../src/rechnen/material';
import { projektPruefen } from '../src/rechnen/pruefung';
import { regelnPruefen } from '../src/rechnen/regeln';

const r = regelnPruefen(regelDatei);
const planen = (S: Projekt, regeln = r) => { const wege = wegeBerechnen(S), k = stromkreiseBilden(S), p = projektPruefen(S, wege, k, regeln); return { ...kabelPlanen(S, wege, k, p, regeln), m: materialErmitteln(S, wege, p, regeln) }; };
/** Zweites Geschoss mit einer Steckdose, versorgt über den vorgeschlagenen Steigpunkt */
const zweiGeschosse = () => {
  const S = beispielProjekt(), g = geschossAnlegen(S, 60, 'oben', 'aussen'), w = S.walls.find((x) => x.g === g.id)!;
  S.devs.push({ id: ++S.n, t: 'socket', w: w.id, s: 2, d: 1, h: 0.3 });
  offeneAnschliessen(S);
  return { S, g };
};

describe('Kabelliste', () => {
  test('nummeriert nach Stromkreis und Netz, mit Ort und Länge', () => {
    const S = beispielProjekt();
    S.netz = [{ id: ++S.n, k: 'patch', w: 4, s: 1, d: 1, h: 1.4 }, { id: ++S.n, k: 'daten', w: 1, s: 1, d: 1, h: 0.3 }];
    netzVerbinden(S);
    const p = planen(S);
    expect(p.liste.map((x) => x.nr)).toEqual(['D1', 'W1.1', 'W1.2', 'W2.1', 'W2.2', 'W3']);
    const x = p.liste.find((q) => q.nr === 'W1.1')!;
    expect(x.von).toBe('Verteiler, Wohnen');
    expect(x.nach).toBe('Steckdose, Wohnen');
    expect(x.typen[0]).toMatch(/^Mantelleitung 3 × /);
    expect(x.l).toBeGreaterThan(1);
  });
  test('festgeschriebene Nummern bleiben, neue weichen aus', () => {
    const S = beispielProjekt();
    nummernFestschreiben(S, planen(S).nummern);
    const herd = S.cables.find((c) => c.b === 26)!;
    S.cables = [herd, ...S.cables.filter((c) => c !== herd)];
    expect(planen(S).nummern.get(herd.id)).toBe('W3');
    S.cables.push({ id: ++S.n, a: 20, b: 27 });
    const n = [...planen(S).nummern.values()];
    expect(new Set(n).size).toBe(n.length);
    expect(projektLesen(JSON.parse(JSON.stringify(S)))).toEqual(S);
    nummernFreigeben(S);
    expect(planen(S).nummern.get(herd.id)).toBe('W1');
    S.cables[0].nr = S.cables[1].nr = 'K7';
    expect(planen(S).doppelt).toEqual(['K7']);
  });
  test('CSV mit Komma, Anführungszeichen und ohne Formeln', () => {
    expect(csv([['a;b', 1.5, null, '=1+1', 'x"y']])).toBe('\uFEFF"a;b";1,5;;\'=1+1;"x""y"\r\n');
  });
});

describe('Ringe', () => {
  const kabel = (l: number, t = 'A'): Kabel => ({ id: 1, nr: '', typen: [t], von: '', nach: '', l, verlegeart: '', d: null });
  test('teilt lange Strecken zuerst auf und nimmt Überlanges als Meterware', () => {
    const S = { ...beispielProjekt(), waste: 0, gebinde: 50 };
    expect(bestellen(S, [20, 30, 45, 60].map((l) => kabel(l)))).toEqual([{ typ: 'A', ringe: 2, stuecke: [60], rest: 5, meter: 155 }]);
  });
  test('Bestand wird nicht bestellt', () => {
    expect(bestellen(beispielProjekt(), [{ ...kabel(10), status: 'bestand' }])).toEqual([]);
  });
});

describe('Klemmen', () => {
  test('an der Steckdose, von der es weitergeht', () => {
    const S = beispielProjekt(), p = planen(S), dose = p.klemmen.find((x) => x.id === 21)!;
    // Zwei Leitungen und die Steckdose selbst
    expect(dose.klemmen.map((x) => [x.leiter, x.n])).toEqual([['L', 3], ['N', 3], ['PE', 3]]);
    const schalter = p.klemmen.find((x) => x.id === 24)!;
    expect(schalter.klemmen.map((x) => [x.leiter, x.n])).toEqual([['N', 2], ['PE', 2]]);
    expect(p.m.positionen.some((x) => x.name.startsWith('Verbindungsklemme, 3 Leiter'))).toBe(true);
  });
  test('mehr als fünf Leiter brauchen mehrere Klemmen', () => {
    const m = (n: number) => [...klemmenMaterial([{ id: 1, ort: '', klemmen: [{ leiter: 'L', n, A: 1.5 }] }]).values()].map((x) => [x.n, x.menge]);
    expect([2, 4, 5, 6, 8, 9].map(m)).toEqual([[[2, 1]], [[5, 1]], [[5, 1]], [[5, 2]], [[5, 2]], [[5, 3]]]);
  });
});

describe('Rohre und Kanäle', () => {
  test('erkennt Leitungen an derselben Wand und Höhe und rechnet den Füllgrad', () => {
    const S = beispielProjekt(), frei = planen(S);
    S.kanaele = [{ id: ++S.n, art: 'kanal', m: [60, 40], w: 1, a: 0, b: 8, unten: true }, { id: ++S.n, art: 'kanal', m: [60, 40], w: 6, a: 0, b: 3 }];
    const p = planen(S), [voll, leer] = p.kanaele;
    expect(voll.leitungen.length).toBeGreaterThan(1);
    const soll = voll.leitungen.reduce((s, id) => s + (Math.PI * frei.liste.find((x) => x.id === id)!.d! ** 2) / 4, 0) / 2400;
    expect(voll.belegt).toBeCloseTo(soll);
    expect(leer.leitungen).toEqual([]);
    expect(leer.stufe).toBe('ok');
    S.kanaele[0].m = [15, 15];
    expect(planen(S).kanaele[0].stufe).toBe('unzulaessig');
    expect(projektLesen(JSON.parse(JSON.stringify(S)))).toEqual(S);
    expect(() => projektLesen({ ...S, kanaele: [{ ...S.kanaele![0], w: 999 }] })).toThrow();
  });
  test('Reserve senkt die Grenze, ohne Regelwerte bleibt es offen', () => {
    const S = beispielProjekt();
    S.kanaele = [{ id: ++S.n, art: 'rohr', m: [60], w: 4, a: 0, b: 6 }];
    const ohne = planen(S).kanaele[0].erlaubt!;
    S.kanaele[0].reserve = 50;
    expect(planen(S).kanaele[0].erlaubt).toBeCloseTo(ohne / 2);
    const { kabel, ...alt } = r;
    expect(planen(S, alt as typeof r).kanaele[0].stufe).toBe('pruefen');
  });
  test('Strom und Daten zusammen nur mit Trennsteg', () => {
    const S = beispielProjekt(), v = verteiler(S) as WandGeraet;
    S.netz = [{ id: ++S.n, k: 'patch', w: 4, s: v.s, d: 1, h: 1.4 }, { id: ++S.n, k: 'daten', w: 1, s: 0.8, d: 1, h: 0.3 }];
    netzVerbinden(S);
    S.kanaele = (['o', 'u'] as const).map((x) => ({ id: ++S.n, art: 'kanal', m: [100, 60], w: 4, a: 0, b: 6, ...(x === 'u' ? { unten: true as const } : {}) }));
    const text = () => planen(S).kanaele.flatMap((k) => k.meldungen.map((m) => m.text)).join(' ');
    expect(text()).toContain('Trennsteg');
    for (const k of S.kanaele) k.trenn = true;
    expect(text()).not.toContain('Trennsteg');
  });
  test('verschwindet mit der Wand', () => {
    const S = beispielProjekt();
    S.kanaele = [{ id: ++S.n, art: 'rohr', m: [20], w: 6, a: 0, b: 3 }];
    loeschen(S, 6); aufraeumen(S);
    expect(S.kanaele).toBeUndefined();
  });
});

describe('Durchführungen', () => {
  test('Decke zwischen Geschossen, mit festgehaltener Ausführung', () => {
    const { S } = zweiGeschosse(), d = planen(S).durchfuehrungen;
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ an: 0, g: 60, ort: 'Decke über Erdgeschoss', pflicht: false });
    expect(d[0].leitungen).toHaveLength(1);
    S.durchgaenge = [{ an: 0, g: 60, art: 'ohne', system: 'Einfamilienhaus' }];
    aufraeumen(S);
    expect(planen(S).durchfuehrungen[0]).toMatchObject({ art: 'ohne', eintrag: { system: 'Einfamilienhaus' } });
    expect(projektLesen(JSON.parse(JSON.stringify(S)))).toEqual(S);
  });
  test('Schacht am Steigpunkt nimmt auf, was durch die Decke geht', () => {
    const { S } = zweiGeschosse(), id = ++S.n;
    S.steig = [{ id, x: 0, y: 2.6 }];
    S.kanaele = [{ id: ++S.n, art: 'rohr', m: [40], steig: id }];
    const p = planen(S);
    expect(p.kanaele[0].leitungen).toEqual(p.durchfuehrungen[0].leitungen);
    expect(p.kanaele[0].leitungen).toHaveLength(1);
  });
  test('Brandwand verlangt ein Schott', () => {
    const S = beispielProjekt();
    S.walls.find((w) => w.id === 5)!.brand = true;
    const p = planen(S);
    expect(p.durchfuehrungen[0]).toMatchObject({ an: 5, pflicht: true });
    expect(p.stufe).toBe('pruefen');
    S.durchgaenge = [{ an: 5, art: 'brandschott', system: 'Beispiel' }];
    expect(planen(S).stufe).toBe('ok');
  });
});
