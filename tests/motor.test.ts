import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { alsVorlage, KATALOG, vorlageAnwenden } from '../src/modell/grossgeraete';
import { geraeteVorlageLesen, projektLesen } from '../src/modell/pruefen';
import { leeresProjekt, raumAnlegen } from '../src/modell/projekt';
import type { KreisVorgaben, WandGeraet } from '../src/modell/typen';
import { freigabeErstellen } from '../src/rechnen/freigabe';
import { materialErmitteln } from '../src/rechnen/material';
import { projektPruefen } from '../src/rechnen/pruefung';
import { regelnPruefen } from '../src/rechnen/regeln';

const R = regelnPruefen(JSON.parse(readFileSync('public/regeln/regeln.json', 'utf8')));

/** Verteiler und Großverbraucher an derselben Wand, jeder mit eigener Leitung */
function halle(...geraete: Partial<WandGeraet>[]) {
  const S = leeresProjekt();
  raumAnlegen(S, 1, [0, 0, 20, 5], 'Halle');
  const w = S.walls.find((x) => x.a[1] === 0 && x.b[1] === 0)!, neu = (t: 'board' | 'big', s: number, mehr = {}) => { S.devs.push({ id: ++S.n, t, w: w.id, s, d: 1, h: 1, ...mehr }); return S.n; };
  const v = neu('board', 1), ids = geraete.map((g, i) => neu('big', 11 + i * 2, structuredClone(g)));
  for (const id of ids) S.cables.push({ id: ++S.n, a: v, b: id });
  return { S, v, ids, d: S.devs.at(-1) as WandGeraet };
}
const pruefen = (S: ReturnType<typeof leeresProjekt>, r = R) => projektPruefen(S, wegeBerechnen(S), stromkreiseBilden(S), r);
const texte = (m: { text: string }[]) => m.map((x) => x.text).join('\n');
const menge = (S: ReturnType<typeof leeresProjekt>) => Object.fromEntries(materialErmitteln(S, wegeBerechnen(S), pruefen(S), R).positionen.map((p) => [p.key, p.menge]));
const voll = { name: 'Säge', p: 4000, ph: 3 as const, cos: 0.8, motor: { eta: 0.85, k: 6, schutz: 'schalter' as const } };

describe('Motor', () => {
  it('rechnet mit abgegebener Leistung, cos φ und Wirkungsgrad', () => {
    const { S } = halle(voll), I = 4000 / (Math.sqrt(3) * 400 * 0.8 * 0.85);
    expect(pruefen(S).kreise[0].Ib).toBeCloseTo(I, 9);
    const einphasig = halle({ ...voll, ph: 1, p: 1000 });
    expect(pruefen(einphasig.S).kreise[0].Ib).toBeCloseTo(1000 / (230 * 0.8 * 0.85), 9);
  });
  it('nimmt den Bemessungsstrom, wenn er bekannt ist', () => {
    const { S } = halle({ ...voll, p: undefined, motor: { I: 8.5, k: 6, schutz: 'eingebaut' } });
    expect(pruefen(S).kreise[0].Ib).toBeCloseTo(8.5, 9);
    expect(pruefen(S).geraete.size).toBe(0);
    expect(menge(S)).toHaveProperty('anschlussdose', 1);
  });
  it('meldet fehlende Angaben, statt Werte zu erfinden', () => {
    const { S, ids } = halle({ name: 'Pumpe', motor: {} });
    const p = pruefen(S), t = texte(p.geraete.get(ids[0])!);
    for (const x of ['cos φ und Wirkungsgrad fehlen', 'Anlaufstrom fehlt', 'Motorschutz']) expect(t).toContain(x);
    expect(p.kreise[0]).toMatchObject({ stufe: 'pruefen' });
    expect(p.kreise[0].kennlinie).toBeUndefined();
    expect(texte(p.kreise[0].meldungen)).toContain('Leistung von „Pumpe“ fehlt');
    const { motoren, ...alt } = R;
    const m = halle(voll);
    expect(texte(pruefen(m.S, regelnPruefen(alt)).kreise[0].meldungen)).toContain('keine Werte für Motoren');
  });
  it('wählt die Kennlinie nach dem Anlaufstrom', () => {
    // 8,5 A im Betrieb, 51 A beim Anlauf: B10 hält 40 A, C10 hält 80 A
    const { S, d } = halle(voll), k = () => pruefen(S).kreise[0];
    expect(k()).toMatchObject({ In: 10, kennlinie: 'C', stufe: 'ok' });
    d.motor!.k = 4;
    expect(k().kennlinie).toBe('B');
    d.motor!.k = 20;
    expect(k()).toMatchObject({ kennlinie: 'D', stufe: 'unzulaessig' });
    d.motor!.k = 6;
    S.cables[0].kreis = { kennlinie: 'B' } satisfies KreisVorgaben;
    expect(k()).toMatchObject({ kennlinie: 'B', stufe: 'unzulaessig' });
    expect(texte(k().meldungen)).toContain('löst aus');
  });
  it('prüft den Spannungsfall beim Anlauf mit dem vollen Anlaufstrom', () => {
    const { S, d } = halle(voll), k = pruefen(S).kreise[0];
    // Wie der Betrieb, nur mit sechsfachem Strom
    expect(texte(k.meldungen)).toContain(`Spannungsfall beim Anlauf ${(k.duMax * 6).toFixed(2).replace('.', ',')} %`);
    // Eine kleine Höchstlast des Raums senkt den Betrieb, nicht den Anlauf
    S.labels[0].max = 1000;
    expect(texte(pruefen(S).kreise[0].meldungen)).toContain(`Spannungsfall beim Anlauf ${(k.duMax * 6 * k.A / pruefen(S).kreise[0].A).toFixed(2).replace('.', ',')} %`);
    delete S.labels[0].max;
    d.motor!.k = 19;
    S.cables[0].kreis = { In: 10, A: 1.5 };
    d.s = 19.5;
    expect(pruefen(S).kreise[0].stufe).toBe('unzulaessig');
  });
  it('rechnet die Zuleitung zum Unterverteiler beim Anlauf mit', () => {
    const { S, v, d } = halle(voll), direkt = pruefen(S).kreise[0];
    S.devs.push({ id: ++S.n, t: 'sub', w: d.w, s: 10, d: 1, h: 1 });
    const sub = S.n, motor = S.cables[0];
    S.cables = [{ id: ++S.n, a: v, b: sub }, { ...motor, a: sub }];
    const p = pruefen(S), k = p.kreise.find((x) => x.kreis.verteiler === sub)!, zahl = (t: string) => +/Anlauf (\d+,\d+) %/.exec(t)![1].replace(',', '.');
    expect(zahl(texte(k.meldungen))).toBeGreaterThan(k.duMax * 5);
    expect(direkt.kennlinie).toBe(k.kennlinie);
  });
  it('führt bei Stern-Dreieck mit Anlasser im Verteiler sechs Leiter', () => {
    const { S, d } = halle(voll), leiter = () => pruefen(S).adern.get(S.cables[0].id)!;
    expect(leiter().leiter).toEqual(['L1', 'L2', 'L3', 'N', 'PE']);
    d.motor!.start = 'sternv';
    expect(leiter()).toEqual({ leiter: ['U1', 'V1', 'W1', 'U2', 'V2', 'W2', 'PE'], verlegt: [7] });
    S.cables[0].kreis = { A: 4 };
    expect(leiter().verlegt).toEqual([5, 3]);
  });
  it('Schutzschalter und Sicherung stehen mit ihren Werten in der Materialliste', () => {
    const { S, d } = halle(voll);
    expect(menge(S)).toMatchObject({ 'motorschutz-8,5': 1, 'ls-3x10-C': 1 });
    delete d.cos;
    expect(menge(S)).toMatchObject({ 'motorschutz-offen': 1 });
  });
});

describe('Großverbraucher', () => {
  it('meldet fremde Verbraucher am eigenen Stromkreis', () => {
    const { S, ids } = halle({ name: 'Backofen', p: 3000, eigen: true }, { name: 'Trockner', p: 100 });
    expect(texte(pruefen(S).kreise[0].meldungen)).not.toContain('eigenen Stromkreis');
    S.cables[1].a = ids[0];
    expect(texte(pruefen(S).kreise[0].meldungen)).toContain('„Backofen“ soll einen eigenen Stromkreis haben');
  });
  it('verlangt den höchsten FI-Typ der Geräte dahinter', () => {
    const { S } = halle({ p: 1000, fi: 'A' }, { p: 1000, fi: 'B' }, { p: 1000, fi: 'F' });
    S.belegung = { fis: [{ id: ++S.n, In: 40, kreise: S.cables.map((c) => c.id) }], leiter: {} };
    expect(pruefen(S).verteiler[0].gruppen[0]).toMatchObject({ fiArt: 'B' });
    expect(menge(S)).toMatchObject({ 'fi-40-B': 1 });
  });
  it('schließt über Steckdosen an', () => {
    const { S } = halle({ p: 100, steck: true }, { p: 100, ph: 3, steck: true }, { p: 100 });
    expect(menge(S)).toMatchObject({ steckdose: 1, geraetedose: 1, cee: 1, anschlussdose: 1 });
    // An einer Steckdose kann mehr hängen als das geplante Gerät
    expect(pruefen(S).kreise.map((k) => k.In)).toEqual([16, 16, 10]);
  });
  it('Vorlagen ersetzen alle Angaben und passen die Höhe an den Raum an', () => {
    const { d } = halle(voll), wb = KATALOG.flatMap((k) => k.geraete).find((g) => g.name === 'Wallbox')!, meine = alsVorlage(d, 'Säge');
    expect(meine).toEqual({ ...voll, h: 1 });
    vorlageAnwenden(d, wb, 1);
    expect(d).toMatchObject({ name: 'Wallbox', p: 11000, h: 1, eigen: true });
    expect(d.motor ?? d.cos).toBeUndefined();
    vorlageAnwenden(d, meine, 2.4);
    d.motor!.k = 9;
    expect(meine.motor!.k).toBe(6);
    for (const g of KATALOG.flatMap((k) => k.geraete)) expect(geraeteVorlageLesen(g)).toEqual(g);
  });
  it('prüft gespeicherte Angaben streng und gibt sie nicht an Kunden', () => {
    const { S, d } = halle({ ...voll, typ: 'Muster GmbH S4', link: 'https://example.org/s4.pdf', eigen: true, steck: true, fi: 'B' });
    expect(projektLesen(structuredClone(S))).toEqual(S);
    expect(JSON.stringify(freigabeErstellen(S, R).kunde.projekt)).not.toMatch(/Muster|example|motor/);
    for (const boese of [{ link: 'javascript:alert(1)' }, { link: 'https://x"onclick=1' }, { fi: 'X' }, { motor: { k: '6' } }, { motor: { start: '<b>' } }, { motor: 5 }]) {
      const T = structuredClone(S);
      Object.assign(T.devs.find((x) => x.id === d.id)!, boese);
      expect(() => projektLesen(T), JSON.stringify(boese)).toThrow('Ungültige Projektdaten');
    }
  });
});
