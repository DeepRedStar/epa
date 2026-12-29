import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { offeneAnschliessen } from '../src/modell/anschliessen';
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { projektLesen } from '../src/modell/pruefen';
import { beispielProjekt, leeresProjekt, raumAnlegen } from '../src/modell/projekt';
import type { Hausanschluss, Projekt, WandGeraet, WandGeraetTyp } from '../src/modell/typen';
import { gleichVorschlag } from '../src/rechnen/anschluss';
import { freigabeErstellen } from '../src/rechnen/freigabe';
import { projektPruefen } from '../src/rechnen/pruefung';
import { regelnPruefen, type Regeln } from '../src/rechnen/regeln';

const DATEI = JSON.parse(readFileSync('public/regeln/regeln.json', 'utf8')), R = regelnPruefen(DATEI);
const VOLL: Hausanschluss = { ph: 3, In: 63, netz: 'TN-S', Zs: 0.2, Ik: 3, l: 10, A: 25, gleich: 1 };
/** Verteiler und Verbraucher an einer Wand, je eigene Leitung */
function anlage(a: Hausanschluss | undefined, ...geraete: Partial<WandGeraet>[]) {
  const S = leeresProjekt();
  raumAnlegen(S, 1, [0, 0, 30, 5], 'Raum');
  const w = S.walls.find((x) => x.a[1] === 0 && x.b[1] === 0)!, neu = (t: WandGeraetTyp, s: number, mehr = {}) => { S.devs.push({ id: ++S.n, t, w: w.id, s, d: 1, h: 1, ...mehr }); return S.n; };
  const v = neu('board', 1);
  geraete.forEach((g, i) => { const id = neu(g.t ?? 'big', 11 + i * 2, structuredClone(g)); S.cables.push({ id: ++S.n, a: v, b: id }); });
  if (a) S.anschluss = { ...a };
  return S;
}
const pruefen = (S: Projekt, r: Regeln = R) => projektPruefen(S, wegeBerechnen(S), stromkreiseBilden(S), r);
const texte = (m: { stufe: string; text: string }[], stufe?: string) => m.filter((x) => !stufe || x.stufe === stufe).map((x) => x.text).join('\n');

describe('Leistungsbilanz', () => {
  it('summiert je Außenleiter und rechnet die Gleichzeitigkeit ein', () => {
    const S = anlage({ ...VOLL, gleich: 0.5 }, { p: 11000, ph: 3 }, { p: 2300 }), e = pruefen(S).anschluss!, drei = 11000 / (Math.sqrt(3) * 400);
    expect([...e.bedarf].sort((a, b) => b - a)[0]).toBeCloseTo((drei + 10) / 2, 9);
    expect(Math.min(...e.bedarf)).toBeCloseTo(drei / 2, 9);
    expect(e.reserve).toBeCloseTo(63 - (drei + 10) / 2, 9);
    delete S.anschluss!.gleich;
    expect(pruefen(S).anschluss!.gleich).toBe(R.hausanschluss!.gleichzeitigkeit);
  });
  it('zählt Unterverteiler ohne deren Gleichzeitigkeit doppelt abzuziehen', () => {
    const S = anlage(VOLL, { t: 'sub' }, { p: 2300 });
    S.cables[1].a = S.devs[1].id;
    expect(Math.max(...pruefen(S).anschluss!.bedarf)).toBeCloseTo(10, 9);
  });
  it('meldet einen zu kleinen Anschluss und wenig Reserve', () => {
    const S = anlage({ ...VOLL, In: 35 }, { p: 21000, ph: 3 });
    expect(pruefen(S).anschluss!.stufe).toBe('pruefen'); // 30,3 von 35 A
    S.devs.push({ ...(S.devs[1] as WandGeraet), id: ++S.n, s: 15 });
    S.cables.push({ id: ++S.n, a: S.devs[0].id, b: S.devs[2].id });
    expect(texte(pruefen(S).anschluss!.meldungen, 'unzulaessig')).toContain('Der Anschluss reicht nicht');
  });
  it('warnt nur, wenn der Bedarf knapp über der Sicherung liegt', () => {
    const t = (In: number, r = R) => pruefen(anlage({ ...VOLL, In }, { p: 25000, ph: 3 }), r).anschluss!, ohne = structuredClone(DATEI); // 36,1 A
    expect(texte(t(35).meldungen, 'pruefen')).toContain('knapp darüber');
    expect(texte(t(32).meldungen, 'unzulaessig')).toContain('Der Anschluss reicht nicht');
    delete ohne.hausanschluss.ueberlastToleranz;
    expect(texte(t(35, regelnPruefen(ohne)).meldungen, 'unzulaessig')).toContain('Der Anschluss reicht nicht');
  });
  it('schlägt den Faktor nach Wohnungen vor und rechnet Dauerläufer voll', () => {
    expect([undefined, 1, 4, 5, 99].map((n) => gleichVorschlag(n, R))).toEqual([0.7, 0.7, 0.6, 0.5, 0.4]);
    const { gleich, ...a } = VOLL, S = anlage({ ...a, wohnungen: 2 }, { p: 11000, ph: 3, dauer: true }, { p: 11000, ph: 3 }), I = 11000 / (Math.sqrt(3) * 400);
    expect(pruefen(S).anschluss!.bedarf[0]).toBeCloseTo(I + 0.6 * I, 9);
    expect(pruefen(S).anschluss!.dauer[0]).toBeCloseTo(I, 9);
    S.anschluss!.gleich = 0.3;
    expect(pruefen(S).anschluss!.bedarf[0]).toBeCloseTo(1.3 * I, 9);
  });
  it('rechnet Dauerläufer auch in der Zuleitung voll', () => {
    const S = anlage(VOLL, { t: 'sub' }, { p: 11000, ph: 3, dauer: true }, { p: 11000, ph: 3 }), I = 11000 / (Math.sqrt(3) * 400);
    S.cables[1].a = S.cables[2].a = S.devs[1].id;
    const zu = pruefen(S).kreise.find((k) => k.kreis.speist != null)!;
    expect(zu.Ib).toBeCloseTo(I * (1 + zu.bedingungen.gleich), 9);
    expect(zu.bedingungen.gleich).toBeLessThan(1);
    expect(pruefen(S).anschluss!.bedarf[0]).toBeCloseTo(2 * I, 9);
  });
  it('legt bei einphasigem Anschluss alles auf einen Außenleiter', () => {
    const S = anlage({ ...VOLL, ph: 1 }, { p: 2300 }, { p: 2300 }), p = pruefen(S);
    expect(Object.values(p.verteiler[0].leiter)).toEqual([1, 1]);
    expect(p.anschluss!.bedarf[0]).toBeCloseTo(20, 9);
    // Hin- und Rückleiter tragen denselben Strom
    expect(p.anschluss!.du).toBeCloseTo((2 * 20 * 10) / (56 * 25 * 230) * 100, 9);
    (S.devs[1] as WandGeraet).ph = 3;
    expect(texte(pruefen(S).anschluss!.meldungen, 'unzulaessig')).toContain('einphasig');
  });
});

describe('Fehlerfall', () => {
  it('rechnet Schleifenimpedanz und Abschaltung bis zum Ende der Leitung', () => {
    const S = anlage(VOLL, { p: 2000 }), p = pruefen(S), k = p.kreise[0], w = 1.3;
    const haupt = 0.2 + ((2 * 10) / (56 * 25)) * w, ende = haupt + ((2 * k.laenge!) / (56 * k.A)) * w;
    expect(p.anschluss!.Zs).toBeCloseTo(haupt, 9);
    expect(k.fehlerfall!.Zs).toBeCloseTo(ende, 9);
    expect(k.fehlerfall!.Ik).toBeCloseTo(230 / ende, 9);
    expect(k.fehlerfall!.Ia).toBe(k.In * 6);
    expect(texte(k.meldungen, 'ok')).toContain('Kennlinie B (angenommen)');
  });
  it('unterscheidet, ob ein FI den Rest abdeckt', () => {
    const S = anlage({ ...VOLL, Zs: 4 }, { p: 2000 });
    expect(pruefen(S).kreise[0].stufe).toBe('pruefen');
    S.belegung = { fis: [], leiter: {} };
    expect(texte(pruefen(S).kreise[0].meldungen, 'unzulaessig')).toContain('löst nicht sofort aus');
  });
  it('zählt die Zuleitung eines Unterverteilers mit', () => {
    const S = anlage(VOLL, { t: 'sub' }, { p: 2000 });
    S.cables[1].a = S.devs[1].id;
    const p = pruefen(S), zu = p.kreise.find((k) => k.kreis.speist != null)!, k = p.kreise.find((x) => x.kreis.speist == null)!;
    expect(zu.fehlerfall!.Zs).toBeGreaterThan(p.anschluss!.Zs!);
    expect(k.fehlerfall!.Zs).toBeCloseTo(zu.fehlerfall!.Zs + ((2 * k.laenge!) / (56 * k.A)) * 1.3, 9);
    expect(texte(zu.meldungen)).toContain('Selektivität: Vorsicherung');
  });
  it('prüft Schaltvermögen und Erwärmung', () => {
    const S = anlage({ ...VOLL, Ik: 20, l: 1 }, { p: 2000 });
    expect(pruefen(S).anschluss!.Ik).toBeCloseTo(230 / (230 / 20000 + 1 / (56 * 25)) / 1000, 9);
    expect(texte(pruefen(S).anschluss!.meldungen, 'unzulaessig')).toContain('schalten 5 kA');
    S.cables[0].kreis = { In: 32, A: 1.5 };
    expect(texte(pruefen(S).kreise[0].meldungen, 'unzulaessig')).toContain('Kurzschlussschutz: 1,5 mm²');
  });
  it('verlangt im TT-Netz FI und Erdungswiderstand', () => {
    const S = anlage({ ...VOLL, netz: 'TT' }, { p: 2000 });
    expect(texte(pruefen(S).anschluss!.meldungen, 'pruefen')).toContain('Erdungswiderstand');
    S.anschluss!.RA = 100;
    expect(texte(pruefen(S).anschluss!.meldungen, 'ok')).toContain('5,0 V von höchstens 60 V');
    S.anschluss!.RA = 2000;
    expect(texte(pruefen(S).anschluss!.meldungen, 'unzulaessig')).toContain('Berührungsspannung');
    S.belegung = { fis: [], leiter: {} };
    expect(texte(pruefen(S).kreise[0].meldungen, 'unzulaessig')).toContain('Im TT-Netz');
  });
});

describe('Angaben und Regeldatei', () => {
  it('nimmt für Fehlendes keine Werte an', () => {
    const S = anlage({ ph: 3 }, { p: 2000 }), p = pruefen(S);
    for (const x of ['Absicherung', 'Hauptleitung', 'Netzform', 'Schleifenimpedanz', 'Kurzschlussstrom']) expect(texte(p.anschluss!.meldungen, 'pruefen')).toContain(x);
    expect(p.kreise[0].fehlerfall).toBeUndefined();
    const ohne = anlage(undefined, { p: 2000 });
    expect(pruefen(ohne).anschluss).toBeUndefined();
    expect(texte(pruefen(ohne).kreise[0].meldungen)).not.toContain('Kurzschluss');
  });
  it('vergleicht die Nennströme hintereinander', () => {
    const t = (a: object, s: string) => texte(pruefen(anlage({ ...VOLL, ...a }, { p: 7000, ph: 3 })).anschluss!.meldungen, s);
    expect(t({ sls: 35 }, 'ok')).toContain('Schutz vor dem Zähler 35 A vor größte Sicherung im Hauptverteiler');
    expect(t({ In: 35, sls: 35 }, 'pruefen')).toContain('Selektivität fraglich');
  });
  it('arbeitet mit älteren Regeldateien und prüft neue', () => {
    const { hausanschluss, kurzschluss, ...alt } = DATEI, p = pruefen(anlage(VOLL, { p: 2000 }), regelnPruefen(alt));
    expect(texte(p.anschluss!.meldungen, 'pruefen')).toContain('keine Werte für den Kurzschluss');
    expect(p.kreise[0].stufe).toBe('ok');
    for (const k of [{ ...kurzschluss, erwaermungsfaktor: 0.5 }, { ...kurzschluss, durchlassenergie: [[16, 5], [10, 6]] }, { ...kurzschluss, ausloesefaktor: { B: 6, C: 5, D: 9 } }]) expect(() => regelnPruefen({ ...DATEI, kurzschluss: k })).toThrow('Regeldatei: kurzschluss');
  });
  it('wird streng gelesen und bleibt in der Firma', () => {
    const S = beispielProjekt();
    offeneAnschliessen(S);
    S.anschluss = { ...VOLL, netz: 'TN-C-S', pen: 'zaehler', kasten: 'KH00', zaehler: 2, zaehlerplatz: 'Keller', netzbetreiber: 'Musternetz', herkunft: 'messung', sls: 50, verlegeart: 'B2' };
    expect(projektLesen(structuredClone(S))).toEqual(S);
    const f = freigabeErstellen({ ...S, anschluss: { ph: 3 } }, R);
    expect(f.hinweise.join()).toContain('Hausanschluss: Absicherung');
    expect(JSON.stringify(freigabeErstellen(S, R).kunde)).not.toContain('Musternetz');
    for (const boese of [{ ph: 2 }, { netz: '<b>' }, { In: '63' }, { zaehler: 1.5 }, { gleich: 2 }]) expect(() => projektLesen({ ...S, anschluss: { ...S.anschluss, ...boese } }), JSON.stringify(boese)).toThrow('Ungültige Projektdaten');
  });
});
