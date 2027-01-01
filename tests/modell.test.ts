import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dxfLesen } from '../src/import/dxf';
import { waendeErkennen } from '../src/import/waende';
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { offeneAnschliessen } from '../src/modell/anschliessen';
import { aufraeumen, beispielProjekt, leeresProjekt, loeschen, raumAnlegen, strecken } from '../src/modell/projekt';
import { projektPruefen } from '../src/rechnen/pruefung';
import { regelnPruefen } from '../src/rechnen/regeln';

const R = regelnPruefen(JSON.parse(readFileSync('public/regeln/regeln.json', 'utf8')));
const rechnen = (S = beispielProjekt()) => {
  const wege = wegeBerechnen(S), kreise = stromkreiseBilden(S);
  return { S, wege, kreise, p: projektPruefen(S, wege, kreise, R) };
};

describe('Leitungswege', () => {
  it('läuft an den Wänden wie im Prototyp, zur Leuchte aber geradeaus über die Decke', () => {
    const { S, wege } = rechnen(), l = (id: number) => wege.get(id)!.l;
    expect(l(40)).toBeCloseTo(4.5, 2);
    expect(l(42)).toBeCloseTo(12.15, 2);
    expect(l(44)).toBeCloseTo(13.2, 2);
    expect((S.cables.reduce((a, c) => a + l(c.id), 0) * 1.1).toFixed(1)).toBe('42.0');
  });
  it('findet keinen Weg zwischen getrennten Räumen', () => {
    const S = leeresProjekt();
    raumAnlegen(S, 1, [0, 0, 3, 3]);
    raumAnlegen(S, 1, [10, 0, 13, 3]);
    S.devs.push({ id: 90, t: 'board', w: S.walls[0].id, s: 1, d: 1, h: 1.4 }, { id: 91, t: 'socket', w: S.walls[4].id, s: 1, d: 1, h: 0.3 });
    offeneAnschliessen(S);
    const { p, wege } = rechnen(S);
    expect([...wege.values()]).toEqual([null]);
    expect(p.kreise[0].stufe).toBe('pruefen');
  });
});

describe('Stromkreise', () => {
  it('ordnet Leitungen und Geräte zu', () => {
    const { kreise } = rechnen();
    expect(kreise.liste.map((k) => k.abschnitte.map((a) => a.leitung))).toEqual([[40, 41], [42, 43], [44]]);
    expect(kreise.vonGeraet.get(25)).toBe(1);
    expect(kreise.vonGeraet.has(22)).toBe(false);
  });
  it('erkennt Häufung aus gemeinsamen Wegen', () => {
    // Kreis 1 und 3 laufen gemeinsam in der unteren Zone, Kreis 2 allein in der oberen
    expect(rechnen().p.kreise.map((k) => k.haeufungPlan)).toEqual([2, 1, 2]);
    const S = beispielProjekt();
    S.cables = S.cables.filter((c) => c.id === 40);
    expect(rechnen(S).p.kreise[0].haeufungPlan).toBe(1);
  });
  it('übernimmt Vorgaben von der ersten Leitung', () => {
    const S = beispielProjekt();
    S.cables[0].kreis = { A: 1.5, In: 16 };
    const { p } = rechnen(S);
    expect(p.kreise[0]).toMatchObject({ A: 1.5, In: 16, stufe: 'unzulaessig' });
    expect(p.leitungen.get(41)!.stufe).toBe('unzulaessig');
  });
});

describe('Projekt bearbeiten', () => {
  it('teilt gemeinsame Wände und löscht nur die eigenen', () => {
    const S = leeresProjekt(), a = raumAnlegen(S, 1, [0, 0, 4, 3]);
    raumAnlegen(S, 1, [4, 0, 7, 3]);
    expect(S.walls).toHaveLength(7);
    loeschen(S, a.id);
    expect(S.walls).toHaveLength(4);
  });
  it('entfernt Geräte und Leitungen gelöschter Wände', () => {
    const S = beispielProjekt();
    loeschen(S, 2);
    aufraeumen(S);
    expect(S.devs.some((d) => d.id === 26)).toBe(false);
    expect(S.cables.some((c) => c.b === 26)).toBe(false);
  });
  it('verbreitert einen Raum und schiebt den Rest mit', () => {
    const S = beispielProjekt();
    strecken(S, 60, [1, 0], [4.6, 6], 1);
    expect(S.labels[0].r).toEqual([0, 0, 5.6, 6]);
    expect(S.labels[1].r).toEqual([5.6, 0, 9, 3]);
  });
});

describe('DXF', () => {
  const linie = (x0: number, y0: number, x1: number, y1: number) => `0\nLINE\n8\nWand\n10\n${x0}\n20\n${y0}\n11\n${x1}\n21\n${y1}\n`;
  const datei = (inhalt: string) => `0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${inhalt}0\nENDSEC\n0\nEOF\n`;
  it('liest Linien in Millimetern', () => {
    const d = dxfLesen(datei(linie(100, 100, 5100, 100) + linie(100, 100, 100, 3100)));
    expect(d).toMatchObject({ w: 5000, h: 3000, s: 0.001 });
    expect(d.layers.Wand).toHaveLength(2);
  });
  it('lehnt Dateien ohne Linien ab', () => {
    expect(() => dxfLesen(datei(''))).toThrow();
    expect(() => dxfLesen('Unsinn')).toThrow();
  });
  it('erkennt aus Doppellinien eine Wand mit Tür', () => {
    const { waende, tueren } = waendeErkennen([[0, 0, 2, 0], [0, 0.2, 2, 0.2], [2.9, 0, 5, 0], [2.9, 0.2, 5, 0.2]]);
    expect(waende).toHaveLength(1);
    expect(waende[0]).toMatchObject({ a: [0, 0.1], b: [5, 0.1] });
    expect(tueren[0].l).toBeCloseTo(0.9);
  });
});
