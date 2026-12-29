import { describe, expect, it } from 'vitest';
import { neuVerlegen } from '../src/modell/anschliessen';
import { geschossAnlegen } from '../src/modell/geschosse';
import { steckdosenHoehe, steckdosenHoeheSetzen } from '../src/modell/hoehen';
import { wegeBerechnen, type Weg } from '../src/modell/leitungswege';
import { beispielProjekt, leeresProjekt } from '../src/modell/projekt';
import { projektLesen } from '../src/modell/pruefen';
import type { Projekt, Punkt, WandGeraet } from '../src/modell/typen';
import { leitungsZuege } from '../src/ui/grundriss';

/** Strecken, die in mehr als einer Richtung zugleich laufen; gilt für Häuser mit rechten Winkeln */
const schraeg = (pts: number[][]) => pts.slice(1).filter((p, i) => p.filter((v, a) => Math.abs(v - pts[i][a]) > 0.002).length > 1);
function pruefen(S: Projekt) {
  const wege = wegeBerechnen(S);
  expect(S.cables.length).toBeGreaterThan(0);
  S.cables.forEach((c, nr) => {
    const w = wege.get(c.id) as Weg;
    expect(w, `Leitung ${c.id}`).toBeTruthy();
    expect(w.g).toHaveLength(w.pts.length);
    expect(schraeg(w.pts)).toEqual([]);
    expect(w.l).toBeCloseTo(w.pts.slice(1).reduce((s, p, i) => s + Math.hypot(...p.map((v, a) => v - w.pts[i][a])), 0), 6);
    for (const f of S.geschosse) for (const z of leitungsZuege(S, f.id, c, w, nr)) expect(schraeg(z)).toEqual([]);
  });
  return wege;
}
const raum = (...waende: [Punkt, Punkt][]): Projekt => {
  const S = leeresProjekt();
  S.n = 100;
  S.walls = waende.map(([a, b], i) => ({ id: 10 + i, g: 1, a, b }));
  S.devs = [{ id: 50, t: 'board', w: 10, s: 1, d: 1, h: 1.4 }];
  return S;
};

describe('Leitungen laufen waagerecht und senkrecht', () => {
  it('in der Beispielwohnung, mit beiden Klemmstellen', () => {
    const S = beispielProjekt();
    pruefen(S);
    for (const k of [undefined, 'abzweig'] as const) { if (k) S.klemmen = k; neuVerlegen(S); pruefen(S); }
  });
  it('zu einer Leuchte neben dem Ende der Wand', () => {
    const S = raum([[0, 0], [4, 0]]);
    S.devs.push({ id: 51, t: 'lamp', g: 1, x: 5, y: 2 });
    S.cables = [{ id: 60, a: 50, b: 51 }];
    // 0,80 m hoch, 3 m an der Wand, 0,30 m zur Decke, dann 2 m und 1 m im rechten Winkel
    expect(pruefen(S).get(60)!.l).toBeCloseTo(0.8 + 3 + 0.3 + 2 + 1, 5);
  });
  it('über einen Steigpunkt neben der Wand', () => {
    const S = raum([[0, 0], [4, 0]]), og = geschossAnlegen(S, 1, 'oben', 'alles').id, w = S.walls.find((x) => x.g === og)!;
    S.steig = [{ id: 70, x: 4.2, y: 0.3 }];
    S.devs.push({ id: 51, t: 'socket', w: w.id, s: 1, d: 1, h: 0.3 });
    S.cables = [{ id: 60, a: 50, b: 51 }];
    pruefen(S);
  });
  it('von der Wand in den Graben', () => {
    const S = raum([[0, 0], [4, 0]]);
    S.trassen = [{ id: 80, g: 1, a: [4.1, -0.3], b: [4.1, -5] }];
    S.devs.push({ id: 51, t: 'lamp', g: 1, x: 4.2, y: -5.1, h: 0.5 });
    S.cables = [{ id: 60, a: 50, b: 51 }];
    expect(pruefen(S).get(60)!.erd).toBeCloseTo(4.7, 5);
  });
  it('im Plan auch an schrägen Wänden im rechten Winkel zur Wand', () => {
    const S = raum([[0, 0], [3, 4]]);
    S.devs.push({ id: 51, t: 'socket', w: 10, s: 4, d: 1, h: 0.3 });
    S.cables = [{ id: 60, a: 50, b: 51 }];
    const w = wegeBerechnen(S).get(60)!;
    for (const z of leitungsZuege(S, 1, S.cables[0], w, 0)) z.slice(1).forEach((p, i) => {
      const x = p[0] - z[i][0], y = p[1] - z[i][1], l = Math.hypot(x, y), an = Math.abs((x * 3 + y * 4) / 5);
      expect(Math.min(an, Math.abs(l - an))).toBeLessThan(0.002);
    });
  });
});

describe('Höhe der Steckdosen', () => {
  const hoehen = (S: Projekt) => S.devs.filter((d): d is WandGeraet => d.t === 'socket').map((d) => d.h);
  it('ändert geplante Steckdosen auf der bisherigen Höhe', () => {
    const S = beispielProjekt(), vorher = hoehen(S), n = vorher.filter((h) => h === 0.3).length;
    expect(steckdosenHoeheSetzen(S, 'normal', 0.4)).toEqual({ mit: n, geblieben: 0 });
    expect(hoehen(S)).toEqual(vorher.map((h) => (h === 0.3 ? 0.4 : h)));
    expect(steckdosenHoehe(S, 'normal')).toBe(0.4);
    steckdosenHoeheSetzen(S, 'arbeit', 1.2);
    expect(hoehen(S)).toEqual(vorher.map((h) => (h === 0.3 ? 0.4 : 1.2)));
    expect(projektLesen(JSON.parse(JSON.stringify(S))).steckdosen).toEqual({ normal: 0.4, arbeit: 1.2 });
    steckdosenHoeheSetzen(S, 'normal', 0.3);
    steckdosenHoeheSetzen(S, 'arbeit', 1.15);
    expect(S.steckdosen).toBeUndefined();
    expect(hoehen(S)).toEqual(vorher);
  });
  it('lässt vorhandene und von Hand gesetzte stehen und setzt keine ins Fenster', () => {
    const S = raum([[0, 0], [6, 0]]);
    S.opens = [{ id: 40, t: 'window', w: 10, s: 4, l: 1 }];
    S.devs.push({ id: 51, t: 'socket', w: 10, s: 2, d: 1, h: 0.3 }, { id: 52, t: 'socket', w: 10, s: 4, d: 1, h: 0.3 }, { id: 53, t: 'socket', w: 10, s: 5, d: 1, h: 0.3, status: 'bestand' }, { id: 54, t: 'socket', w: 10, s: 5.5, d: 1, h: 0.6 });
    expect(steckdosenHoeheSetzen(S, 'normal', 1)).toEqual({ mit: 1, geblieben: 1 });
    expect(hoehen(S)).toEqual([1, 0.3, 0.3, 0.6]);
  });
  it('verschiebt nichts, wenn beide Höhen gleich waren', () => {
    const S = beispielProjekt();
    steckdosenHoeheSetzen(S, 'normal', 1.15);
    const vorher = hoehen(S);
    expect(steckdosenHoeheSetzen(S, 'normal', 0.3)).toEqual({ mit: 0, geblieben: 0 });
    expect(hoehen(S)).toEqual(vorher);
  });
  it('lehnt unsinnige Höhen in einer Datei ab', () => {
    expect(() => projektLesen({ ...beispielProjekt(), steckdosen: { normal: -1 } })).toThrow();
  });
});
