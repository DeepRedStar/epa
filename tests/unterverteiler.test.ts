import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { geschossAnlegen } from '../src/modell/geschosse';
import { offeneAnschliessen } from '../src/modell/anschliessen';
import { stromkreiseBilden, verbindungVerboten, wegeBerechnen } from '../src/modell/leitungswege';
import { projektLesen } from '../src/modell/pruefen';
import { leeresProjekt, loeschen, raumAnlegen } from '../src/modell/projekt';
import type { Projekt, WandGeraet } from '../src/modell/typen';
import { freigabeErstellen } from '../src/rechnen/freigabe';
import { materialErmitteln } from '../src/rechnen/material';
import { projektPruefen } from '../src/rechnen/pruefung';
import { regelnPruefen, type Regeln } from '../src/rechnen/regeln';
import { neutralleiter, zuleitungBerechnen } from '../src/rechnen/zuleitung';

const R = regelnPruefen(JSON.parse(readFileSync('public/regeln/regeln.json', 'utf8')));
const U = R.unterverteiler!;
const rechnen = (S: Projekt, r: Regeln = R) => { const wege = wegeBerechnen(S); return projektPruefen(S, wege, stromkreiseBilden(S), r); };

/** Unten Hauptverteiler und Dose, oben Unterverteiler, zwei Dosen und ein Herd */
function haus() {
  const S = leeresProjekt();
  raumAnlegen(S, 1, [0, 0, 6, 5]);
  const og = geschossAnlegen(S, 1, 'oben', 'alles').id, wand = (g: number) => S.walls.find((w) => w.g === g)!.id;
  const dazu = (g: number, t: WandGeraet['t'], s: number, mehr = {}) => { const d: WandGeraet = { id: ++S.n, t, w: wand(g), s, d: 1, h: 1, ...mehr }; S.devs.push(d); return d.id; };
  const hv = dazu(1, 'board', 1), a = dazu(1, 'socket', 3), uv = dazu(og, 'sub', 1), b = dazu(og, 'socket', 2), c = dazu(og, 'socket', 3), herd = dazu(og, 'big', 5, { p: 9000, ph: 3 });
  return { S, og, hv, uv, a, b, c, herd };
}

describe('Stromkreise mit Unterverteiler', () => {
  it('schließt Geräte an den Verteiler ihres Geschosses an', () => {
    const { S, hv, uv } = haus();
    offeneAnschliessen(S);
    const k = stromkreiseBilden(S);
    expect(k.liste.map((x) => [x.verteiler, x.speist])).toEqual([[hv, uv], [hv, undefined], [uv, undefined], [uv, undefined]]);
    expect(k.vonGeraet.size).toBe(5);
    offeneAnschliessen(S);
    expect(S.cables).toHaveLength(5);
  });
  it('zählt Stromkreise erst, wenn der Unterverteiler versorgt ist', () => {
    const { S, uv, b, hv } = haus();
    S.cables.push({ id: ++S.n, a: uv, b });
    expect(stromkreiseBilden(S).liste).toEqual([]);
    offeneAnschliessen(S);
    expect(S.cables.filter((c) => c.a === b || c.b === b)).toHaveLength(1);
    expect(stromkreiseBilden(S).liste.find((k) => k.speist === uv)!.verteiler).toBe(hv);
  });
  it('erlaubt Unterverteiler nur direkt am Hauptverteiler', () => {
    const { S, hv, uv, a, b } = haus();
    const uv2 = { ...S.devs.find((d) => d.id === uv)!, id: ++S.n };
    S.devs.push(uv2);
    expect(verbindungVerboten(S, uv, uv2.id)).toContain('Zuleitung');
    expect(verbindungVerboten(S, hv, uv)).toBeNull();
    expect(verbindungVerboten(S, uv, b)).toBeNull();
    S.cables.push({ id: ++S.n, a: hv, b: a }, { id: ++S.n, a: uv, b });
    expect(verbindungVerboten(S, a, uv)).toContain('Zuleitung');
    expect(verbindungVerboten(S, hv, b)).toContain('Zuleitung');
    expect(verbindungVerboten(S, b, uv2.id)).toContain('Zuleitung');
    expect(verbindungVerboten(S, hv, uv)).toBeNull();
    // Fremde Daten mit falscher Verbindung rechnen nicht still weiter
    S.cables.push({ id: ++S.n, a, b: uv });
    expect(rechnen(S).kreise[0]).toMatchObject({ stufe: 'unzulaessig' });
  });
});

describe('Zuleitung', () => {
  const b = { verlegeart: 'C' as const, temp: 30, haeufung: 1, gleich: 0.5 };
  it('rechnet den Neutralleiter bei ungleicher Last mit', () => {
    expect(neutralleiter([10, 10, 10])).toBe(0);
    expect(neutralleiter([10, 0, 0])).toBe(10);
    const du = (strom: [number, number, number]) => zuleitungBerechnen({ id: 1, l: 20, strom, groessteSicherung: 16 }, { ...b, A: 10 }, R).duMax;
    // Von Hand: 20 A · 0,5 = 10 A; einseitig 2·10·20/(56·10·230), gleichmäßig die Hälfte
    expect(du([20, 0, 0])).toBeCloseTo((2 * 10 * 20 * 100) / (56 * 10 * 230), 8);
    expect(du([20, 20, 20])).toBeCloseTo((10 * 20 * 100) / (56 * 10 * 230), 8);
  });
  it('hält Mindestwerte ein und wählt die Vorsicherung größer als die Sicherungen dahinter', () => {
    const e = zuleitungBerechnen({ id: 1, l: 5, strom: [4, 4, 4], groessteSicherung: 16 }, b, R);
    expect(e).toMatchObject({ stufe: 'ok', In: U.mindestNennstrom, A: U.mindestQuerschnitt, Ib: 2 });
    expect(zuleitungBerechnen({ id: 1, l: 5, strom: [4, 4, 4], groessteSicherung: 32 }, b, R).In).toBe(50);
    // Ohne Selektivität in der Regeldatei genügt die nächstgrößere, und eine feste Vorgabe bleibt
    expect(zuleitungBerechnen({ id: 1, l: 5, strom: [4, 4, 4], groessteSicherung: 32 }, b, { ...R, kurzschluss: undefined }).In).toBe(40);
    expect(zuleitungBerechnen({ id: 1, l: 5, strom: [4, 4, 4], groessteSicherung: 32 }, { ...b, In: 40 }, R).In).toBe(40);
    const klein = zuleitungBerechnen({ id: 1, l: 5, strom: [4, 4, 4], groessteSicherung: 16 }, { ...b, A: 4, In: 16 }, R);
    expect(klein.stufe).toBe('unzulaessig');
    expect(klein.meldungen.map((m) => m.text).join()).toMatch(/mindestens 10,0 mm².*mindestens 32 A.*nicht größer/);
  });
  it('nimmt bei langer Strecke einen größeren Querschnitt', () => {
    expect(zuleitungBerechnen({ id: 1, l: 70, strom: [40, 40, 40], groessteSicherung: 16 }, b, R).A).toBe(16);
  });
  it('weist auf fehlende Werte in alten Regeldateien hin', () => {
    const { unterverteiler, ...alt } = R, { S } = haus();
    expect(() => regelnPruefen(alt)).not.toThrow();
    offeneAnschliessen(S);
    const k = rechnen(S, alt).kreise[0];
    expect(k.bedingungen.gleich).toBe(1);
    expect(k.meldungen[0]).toMatchObject({ stufe: 'pruefen', text: expect.stringContaining('Regeldatei') });
    expect(() => regelnPruefen({ ...R, unterverteiler: { ...U, gleichzeitigkeit: 1.2 } })).toThrow('gleichzeitigkeit');
  });
});

describe('Ganzes Projekt', () => {
  it('rechnet Last, Zuleitung und Spannungsfall über beide Strecken', () => {
    const { S, uv } = haus();
    offeneAnschliessen(S);
    const p = rechnen(S), z = p.kreise[0], oben = p.kreise.filter((k) => k.kreis.verteiler === uv);
    const [haupt, unter] = p.verteiler;
    expect(unter).toMatchObject({ id: uv, zuleitung: 0 });
    const herd = 9000 / (Math.sqrt(3) * 400), dose = R.annahmeLeistung.socket / 230;
    expect(unter.strom.map((x) => +x.toFixed(6)).sort()).toEqual([herd, herd, herd + 2 * dose].map((x) => +x.toFixed(6)));
    expect(z.Ib).toBeCloseTo((herd + 2 * dose) * U.gleichzeitigkeit, 6);
    for (const k of oben) expect(k.duMax).toBeGreaterThan(z.duMax);
    expect(oben[0].meldungen.at(-1)!.text).toContain('in der Zuleitung');
    // Im Hauptverteiler zählt die Zuleitung mit ihrem Strom je Außenleiter und bleibt ohne FI
    expect(haupt.gruppen.at(-1)).toMatchObject({ fi: null, stufe: 'ok', kreise: [{ zuleitung: true }] });
    expect(Math.max(...haupt.strom)).toBeLessThan(z.Ib + 2 * dose + 1e-9);
    expect(unter.gruppen.every((g) => g.fi)).toBe(true);
  });
  it('kennt ohne Weg der Zuleitung keinen Spannungsfall dahinter', () => {
    const { S, og, uv } = haus();
    offeneAnschliessen(S);
    for (const w of S.walls) if (w.g === og) { w.a[1] += 9; w.b[1] += 9; }
    const oben = rechnen(S).kreise.filter((k) => k.kreis.verteiler === uv);
    expect(oben.every((k) => k.stufe === 'pruefen' && k.teile[0].du === null)).toBe(true);
  });
  it('listet Material beider Verteiler', () => {
    const { S } = haus();
    offeneAnschliessen(S);
    const m = materialErmitteln(S, wegeBerechnen(S), rechnen(S), R), menge = (k: string) => m.positionen.filter((p) => p.key.startsWith(k)).reduce((s, p) => s + p.menge, 0);
    expect([menge('gehaeuse'), menge('vorsicherung-32'), menge('ls-1x'), menge('ls-3x')]).toEqual([2, 1, 2, 1]);
    expect(menge('leitung-5x10')).toBeGreaterThan(0);
    expect(m.hinweise).toEqual([]);
  });
  it('meldet einen Unterverteiler ohne Zuleitung', () => {
    const { S, uv } = haus();
    offeneAnschliessen(S);
    loeschen(S, S.cables[0].id);
    expect(freigabeErstellen(S, R).hinweise.join()).toContain('4 Geräte');
    expect(rechnen(S).verteiler.map((v) => v.id)).not.toContain(uv);
  });
  it('speichert die Belegung am Unterverteiler', () => {
    const { S, uv } = haus();
    offeneAnschliessen(S);
    Object.assign(S.devs.find((d) => d.id === uv)!, { belegung: { fis: [{ id: ++S.n, In: 40, kreise: [] }], leiter: {} }, reihen: 3 });
    expect(projektLesen(structuredClone(S))).toEqual(S);
    const v = rechnen(S).verteiler[1];
    expect([v.automatisch, v.reihen, v.stufe]).toEqual([false, 3, 'unzulaessig']);
  });
});
