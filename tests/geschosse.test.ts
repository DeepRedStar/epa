import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { aufNeuenStand, aussenwaende, geschossAnlegen, geschossLoeschen, geschossSicht, hoehenlagen, startGeschoss, steigpunkte } from '../src/modell/geschosse';
import { keinWegText, stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { projektLesen } from '../src/modell/pruefen';
import { offeneAnschliessen } from '../src/modell/anschliessen';
import { beispielProjekt, leeresProjekt, raumAnlegen, strecken } from '../src/modell/projekt';
import type { Projekt, WandGeraet } from '../src/modell/typen';
import { freigabeErstellen } from '../src/rechnen/freigabe';
import { regelnPruefen } from '../src/rechnen/regeln';

/** Stand bis Version 0.8 */
function altesProjekt(): any {
  const { geschosse, steig, ...S } = beispielProjekt() as any;
  for (const e of [...S.walls, ...S.labels, ...S.devs]) delete e.g;
  return { ...S, H: 2.7, bg: { id: 'f1', k: 'img', w: 1, h: 1, s: 1, on: true, off: [] } };
}
/** Zwei Geschosse, Verteiler unten, Steckdose oben an derselben Außenwand 1 m daneben */
function haus(): { S: Projekt; eg: number; og: number; dose: WandGeraet } {
  const S = leeresProjekt(), eg = 1;
  raumAnlegen(S, eg, [0, 0, 5, 4]);
  const og = geschossAnlegen(S, eg, 'oben', 'alles').id;
  const wand = (g: number) => S.walls.find((w) => w.g === g)!.id, id = () => ++S.n;
  S.devs.push({ id: id(), t: 'board', w: wand(eg), s: 2, d: 1, h: 1.4 });
  const dose: WandGeraet = { id: id(), t: 'socket', w: wand(og), s: 3, d: 1, h: 0.3 };
  S.devs.push(dose);
  offeneAnschliessen(S);
  return { S, eg, og, dose };
}
const weg = (S: Projekt) => wegeBerechnen(S).get(S.cables[0].id);

describe('Ältere Projekte', () => {
  it('werden zu Projekten mit einem Geschoss und rechnen gleich', () => {
    const S = projektLesen(altesProjekt());
    expect(S.geschosse).toEqual([{ id: 101, name: 'Erdgeschoss', H: 2.7, decke: 0.3, bg: expect.objectContaining({ id: 'f1' }) }]);
    expect(S).not.toHaveProperty('H');
    expect(S.walls.every((w) => w.g === 101)).toBe(true);
    const n = aufNeuenStand({ ...altesProjekt(), H: 2.5 }), laengen = (P: Projekt) => [...wegeBerechnen(P).values()].map((w) => w!.l);
    expect(laengen(n)).toEqual(laengen(beispielProjekt()));
  });
  it('bleiben unverändert, wenn sie schon Geschosse haben', () => {
    const S = beispielProjekt();
    expect(aufNeuenStand(S)).toBe(S);
  });
  it('lassen sich weiter freigeben', () => {
    const r = regelnPruefen(JSON.parse(readFileSync('public/regeln/regeln.json', 'utf8')));
    const { kunde } = freigabeErstellen(altesProjekt(), r);
    expect(kunde.projekt.geschosse).toEqual([{ id: 101, name: 'Erdgeschoss', H: 2.7, decke: 0.3 }]);
  });
});

describe('Geschosse', () => {
  it('übernimmt Wände und Räume, aber keine Geräte und Öffnungen', () => {
    const S = beispielProjekt(), g = geschossAnlegen(S, 60, 'oben', 'alles'), V = geschossSicht(S, g.id);
    expect([V.walls.length, V.labels.length, V.opens.length, V.devs.length]).toEqual([6, 3, 0, 0]);
    expect(projektLesen(structuredClone(S))).toEqual(S);
    V.walls[0].a[0] = 9;
    expect(S.walls[0].a[0]).toBe(0);
  });
  it('erkennt Außenwände', () => {
    expect(aussenwaende(beispielProjekt().walls).map((w) => w.id)).toEqual([1, 2, 3, 4]);
    // L-förmiger Grundriss mit schräger Innenwand
    const S = leeresProjekt();
    raumAnlegen(S, 1, [0, 0, 4, 4]);
    raumAnlegen(S, 1, [4, 0, 8, 2]);
    S.walls.push({ id: 90, g: 1, a: [0, 0], b: [4, 4] });
    const innen = S.walls.filter((w) => !aussenwaende(S.walls).includes(w)).map((w) => w.id);
    expect(innen).toEqual([90]);
  });
  it('benennt und stapelt Geschosse', () => {
    const S = beispielProjekt();
    geschossAnlegen(S, 60, 'oben', 'leer');
    geschossAnlegen(S, S.geschosse[1].id, 'oben', 'leer');
    geschossAnlegen(S, 60, 'unten', 'leer');
    expect(S.geschosse.map((g) => g.name)).toEqual(['Kellergeschoss', 'Erdgeschoss', '1. Obergeschoss', '2. Obergeschoss']);
    expect([...hoehenlagen(S).values()].map((v) => +v.toFixed(2))).toEqual([0, 2.8, 5.6, 8.4]);
    expect(startGeschoss(S)).toBe(60);
  });
  it('löscht ein Geschoss mit allem darin', () => {
    const { S, og } = haus();
    geschossLoeschen(S, og);
    expect([S.walls.length, S.labels.length, S.devs.length, S.cables.length]).toEqual([4, 1, 1, 0]);
    geschossLoeschen(S, 1);
    expect(S.geschosse).toHaveLength(1);
  });
  it('ändert Maße nur im eigenen Geschoss', () => {
    const { S, eg, og } = haus();
    strecken(S, og, [1, 0], [5, 4], 1);
    expect(geschossSicht(S, eg).labels[0].r![2]).toBe(5);
    expect(geschossSicht(S, og).labels[0].r![2]).toBe(6);
  });
});

describe('Leitungen zwischen Geschossen', () => {
  it('laufen über den Vorschlag am Verteiler', () => {
    const { S, eg, og } = haus(), w = weg(S)!;
    expect(steigpunkte(S)).toEqual([{ id: 0, x: 2, y: 0 }]);
    // Verteiler 1,40 m bis obere Zone 2,20 m, durch die Decke auf 3,10 m, 1 m waagerecht, Dose sitzt in der unteren Zone
    expect(w.l).toBeCloseTo(0.8 + 0.9 + 1, 5);
    expect(new Set(w.g)).toEqual(new Set([eg, og]));
    expect(stromkreiseBilden(S).liste).toHaveLength(1);
  });
  it('nehmen den eigenen Steigpunkt statt des Vorschlags', () => {
    const { S } = haus();
    S.steig.push({ id: ++S.n, x: 5, y: 2 });
    expect(weg(S)!.pts.some((p) => p[0] === 5 && p[1] === 2)).toBe(true);
  });
  it('brauchen in jedem Geschoss eine Wand am Steigpunkt', () => {
    const { S, og } = haus();
    for (const w of S.walls) if (w.g === og) { w.a[1] += 2; w.b[1] += 2; }
    expect(weg(S)).toBeNull();
    expect(keinWegText(S, S.cables[0])).toContain('Steigpunkt');
  });
  it('führen nicht durch ein Fenster', () => {
    const { S, og } = haus();
    S.opens.push({ id: ++S.n, t: 'window', w: S.walls.find((w) => w.g === og)!.id, s: 2, l: 1 });
    expect(weg(S)).toBeNull();
  });
  it('gehen durch ein Geschoss dazwischen, aber nicht darüber hinweg', () => {
    const { S, eg } = haus();
    const mitte = geschossAnlegen(S, eg, 'oben', 'alles');
    expect(weg(S)!.l).toBeCloseTo(0.8 + 0.9 + 1.9 + 0.9 + 1, 5);
    S.walls = S.walls.filter((w) => w.g !== mitte.id);
    expect(weg(S)).toBeNull();
  });
});
