import { describe, expect, test } from 'vitest';
import regelDatei from '../public/regeln/regeln.json' with { type: 'json' };
import { KATALOG } from '../src/modell/grossgeraete';
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { projektLesen } from '../src/modell/pruefen';
import { beispielProjekt } from '../src/modell/projekt';
import type { Energie, Projekt, WandGeraet } from '../src/modell/typen';
import { freigabeErstellen } from '../src/rechnen/freigabe';
import { materialErmitteln } from '../src/rechnen/material';
import { projektPruefen } from '../src/rechnen/pruefung';
import { regelnPruefen } from '../src/rechnen/regeln';

const r = regelnPruefen(regelDatei);
const rechnen = (S: Projekt, regeln = r) => { const wege = wegeBerechnen(S), p = projektPruefen(S, wege, stromkreiseBilden(S), regeln); return { p, wege }; };
const neu = (S: Projekt, energie: Energie, mehr: Partial<WandGeraet> = {}, an = 20) => {
  const d: WandGeraet = { id: ++S.n, t: 'big', w: 1, s: 3 + S.n / 100, d: 1, h: 1, p: 6900, ph: 3, energie, ...mehr };
  S.devs.push(d);
  S.cables.push({ id: ++S.n, a: an, b: d.id });
  return d;
};
const haus = () => { const S = beispielProjekt(); S.anschluss = { ph: 3, In: 63, l: 5, A: 16 }; return S; };
const summe = (x: number[]) => x.reduce((a, b) => a + b, 0);
const texte = (l: { text: string }[]) => l.map((m) => m.text).join(' | ');

describe('Bilanz', () => {
  test('Photovoltaik ändert den Bedarf nicht, auch nicht nach unten', () => {
    const S = haus(), vorher = rechnen(S).p.anschluss!.bedarf;
    neu(S, { art: 'pv', kwp: 8 });
    const a = rechnen(S).p.anschluss!;
    expect(summe(a.bedarf)).toBeCloseTo(summe(vorher), 6);
    expect(texte(a.meldungen)).toContain('Einspeisung bis 10,0 A je Außenleiter von 63 A');
  });
  test('Speicher zählt beim Laden als Last', () => {
    const S = haus(), vorher = rechnen(S).p.anschluss!.bedarf[0];
    neu(S, { art: 'speicher', kwh: 10 }, { dauer: true });
    expect(rechnen(S).p.anschluss!.bedarf[0]).toBeCloseTo(vorher + 10, 0);
  });
  test('Lastmanagement deckelt die Summe und verteilt nach Rang', () => {
    const S = haus(), vorher = rechnen(S).p.anschluss!.bedarf[1];
    const a = neu(S, { art: 'wallbox', dc: true, rang: 2 }), b = neu(S, { art: 'wallbox', dc: true, rang: 1 });
    expect(rechnen(S).p.anschluss!.bedarf[1]).toBeCloseTo(vorher + 20, 0);
    expect(rechnen(S).p.anschluss!.meldungen.some((m) => m.stufe === 'pruefen' && m.text.includes('Obergrenze'))).toBe(true);
    S.lastmanagement = 16;
    const { p } = rechnen(S);
    expect(p.anschluss!.bedarf[1]).toBeCloseTo(vorher + 16, 0);
    expect(p.zuteilung.map((x) => [x.id, Math.round(x.bekommt)])).toEqual([[b.id, 10], [a.id, 6]]);
    S.anschluss!.ph = 1;
    expect(rechnen(S).p.anschluss!.bedarf[0]).toBeGreaterThan(16);
  });
  test('einphasige Einspeisung wird auf Schieflast geprüft', () => {
    const S = haus();
    neu(S, { art: 'pv', kwp: 8 }, { ph: 1, p: 5500 });
    expect(rechnen(S).p.anschluss!.meldungen.find((m) => m.text.startsWith('Schieflast'))!.stufe).toBe('unzulaessig');
  });
});

describe('Stromkreis und Verteiler', () => {
  test('Erzeuger allein am Stromkreis', () => {
    const S = haus(), d = neu(S, { art: 'pv', kwp: 8 }), allein = () => rechnen(S).p.kreise.find((k) => k.kreis.abschnitte.some((x) => x.nach === d.id))!;
    expect(allein().quelle).toBe('nur');
    expect(texte(allein().meldungen)).not.toContain('eigenen Stromkreis');
    neu(S, { art: 'klima' }, {}, d.id);
    expect(allein().meldungen.find((m) => m.text.includes('eigenen Stromkreis'))!.stufe).toBe('unzulaessig');
  });
  test('Einspeisung und Bezug addieren sich nicht im Außenleiter, wohl aber an der Sammelschiene', () => {
    const S = haus(), vorher = rechnen(S).p.verteiler[0].strom;
    neu(S, { art: 'pv', kwp: 8 });
    const v = rechnen(S).p.verteiler[0];
    expect(summe(v.strom)).toBeLessThan(summe(vorher) + 30 - 1);
    expect(texte(v.meldungen)).toContain('63 A aus dem Netz');
  });
  test('Zuleitung trägt die Einspeisung aus dem Unterverteiler', () => {
    const S = haus(), sub: WandGeraet = { id: ++S.n, t: 'sub', w: 1, s: 6, d: 1, h: 1.4 };
    S.devs.push(sub);
    const c = ++S.n;
    S.cables.push({ id: c, a: 20, b: sub.id });
    neu(S, { art: 'pv', kwp: 20 }, { p: 13800 }, sub.id);
    const k = rechnen(S).p.kreise.find((x) => x.kreis.wurzel === c)!;
    expect(k.Ib).toBeCloseTo(20, 0);
    expect(k.zurueck!.map(Math.round)).toEqual([20, 20, 20]);
    expect(k.strom).toEqual([0, 0, 0]);
  });
  test('Bestätigtes wird grün, Heizstab zählt mit', () => {
    const S = haus(), d = neu(S, { art: 'waermepumpe', heizstab: 6900 });
    expect(rechnen(S).p.geraete.get(d.id)!.filter((m) => m.stufe === 'pruefen')).toHaveLength(2);
    d.energie!.geklaert = ['steuerkreis', 'zaehler'];
    const { p } = rechnen(S);
    expect(p.geraete.get(d.id)!.every((m) => m.stufe === 'ok')).toBe(true);
    expect(p.kreise.find((k) => k.kreis.abschnitte[0].nach === d.id)!.Ib).toBeCloseTo(20, 0);
  });
  test('Wallbox ohne FI ist unzulässig', () => {
    const S = haus();
    neu(S, { art: 'wallbox', dc: true });
    S.belegung = { fis: [], leiter: {} };
    expect(rechnen(S).p.kreise.some((k) => texte(k.meldungen).includes('Wallbox braucht einen FI'))).toBe(true);
  });
});

describe('Anmeldungen', () => {
  const punkte = (S: Projekt, regeln = r) => rechnen(S, regeln).p.anmeldungen.map((x) => x.k);
  test('Schwellen gelten erst darüber, Wallboxen zählen für die Zustimmung zusammen', () => {
    const S = haus();
    expect(punkte(S)).toEqual([]);
    const a = neu(S, { art: 'wallbox' }, { p: 4200 });
    expect(punkte(S)).toEqual(['laden']);
    a.p = 11000;
    expect(punkte(S)).toEqual(['laden', 'steuerbar']);
    neu(S, { art: 'wallbox' }, { p: 1100, status: 'bestand' });
    expect(punkte(S)).toEqual(['laden', 'ladenOk', 'steuerbar']);
    a.status = 'bestand';
    expect(punkte(S)).toEqual([]);
  });
  test('Klimageräte zählen zusammen, aber nicht mit der Wärmepumpe', () => {
    const S = haus();
    neu(S, { art: 'klima' }, { p: 2500 });
    neu(S, { art: 'waermepumpe' }, { p: 2500 });
    expect(punkte(S)).toEqual([]);
    neu(S, { art: 'klima' }, { p: 2500 });
    expect(punkte(S)).toEqual(['steuerbar']);
  });
  test('Erzeuger: Netzbetreiber und Register, Stand wird übernommen', () => {
    const S = haus();
    neu(S, { art: 'pv' });
    neu(S, { art: 'speicher' }, { p: 3000 });
    S.anmeldungen = { netz: { stand: 'gestellt', datum: '2026-12-01', text: 'AZ 1' } };
    expect(rechnen(S).p.anmeldungen.map((x) => [x.k, x.stand])).toEqual([['netz', 'gestellt'], ['registerPv', 'offen'], ['registerSp', 'offen']]);
  });
  test('ohne Werte in der Regeldatei wird nachgefragt statt geschwiegen', () => {
    const { energie: _, anmeldung: __, ...alt } = r, S = haus();
    neu(S, { art: 'wallbox' });
    neu(S, { art: 'pv' });
    expect(punkte(S, alt as typeof r)).toEqual(['laden', 'ladenOk', 'steuerbar', 'netz', 'registerPv']);
    expect(texte(rechnen(S, alt as typeof r).p.anschluss!.meldungen)).toContain('keine Werte für die Einspeisung');
  });
});

test('Material, Lesen und Freigabe', () => {
  const S = haus();
  S.waste = 0;
  neu(S, { art: 'pv', kwp: 9.8, strings: 2, dcl: 15, richtung: 'Süd', geklaert: ['zaehler'] });
  neu(S, { art: 'speicher', kwh: 10, ersatz: true, steuer: 8, rang: 3 });
  Object.assign(S, { lastmanagement: 32, anmeldungen: { netz: { stand: 'bestaetigt' } } });
  const { p, wege } = rechnen(S), m = materialErmitteln(S, wege, p, r).positionen;
  expect([m.find((x) => x.key === 'pvleitung')!.menge, m.find((x) => x.key === 'steuerleitung')!.menge]).toEqual([60, 8]);
  expect(projektLesen(JSON.parse(JSON.stringify(S)))).toEqual(S);
  expect(() => projektLesen({ ...S, anmeldungen: { '<b>': { stand: 'offen' } } })).toThrow();
  expect(() => projektLesen({ ...S, anmeldungen: { netz: { stand: 'x' } } })).toThrow();
  const k = freigabeErstellen(S, r).kunde.projekt;
  expect(JSON.stringify(k)).not.toMatch(/energie|anmeldungen|lastmanagement/);
  expect(KATALOG.flatMap((g) => g.geraete).filter((g) => g.energie)).toHaveLength(5);
});
