import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { geschossAnlegen } from '../src/modell/geschosse';
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { projektLesen } from '../src/modell/pruefen';
import { leeresProjekt, raumAnlegen } from '../src/modell/projekt';
import type { WandGeraet } from '../src/modell/typen';
import { freigabeErstellen } from '../src/rechnen/freigabe';
import { projektPruefen } from '../src/rechnen/pruefung';
import { raumlasten } from '../src/rechnen/raumlast';
import { raumVon } from '../src/modell/raeume';
import { regelnPruefen } from '../src/rechnen/regeln';

const R = regelnPruefen(JSON.parse(readFileSync('public/regeln/regeln.json', 'utf8')));

/** Zwei Räume nebeneinander; Unterverteiler mit drei Stromkreisen, zwei davon im linken Raum */
function wohnung() {
  const S = leeresProjekt(), links = raumAnlegen(S, 1, [0, 0, 4, 4], 'links'), rechts = raumAnlegen(S, 1, [4, 0, 8, 4], 'rechts');
  const mitte = S.walls.find((w) => w.a[0] === 4 && w.b[0] === 4)!, oben = S.walls.find((w) => w.a[1] === 0 && w.b[1] === 0 && Math.min(w.a[0], w.b[0]) < 1)!;
  const dazu = (t: WandGeraet['t'], w: number, s: number, d: 1 | -1, mehr = {}) => { const g: WandGeraet = { id: ++S.n, t, w, s, d, h: 1, ...mehr }; S.devs.push(g); return g; };
  const hv = dazu('board', oben.id, 0.5, 1), uv = dazu('sub', oben.id, 1, 1);
  const a = dazu('socket', mitte.id, 1, 1, { p: 2000 }), b = dazu('socket', mitte.id, 2, 1, { p: 1500 }), c = dazu('socket', mitte.id, 3, -1, { p: 1000 });
  const leitung = (x: number, y: number) => S.cables.push({ id: ++S.n, a: x, b: y });
  leitung(hv.id, uv.id);
  for (const d of [a, b, c]) leitung(uv.id, d.id);
  const raumA = raumVon(S, a)!;
  const pruefen = () => projektPruefen(S, wegeBerechnen(S), stromkreiseBilden(S), R);
  return { S, a, b, c, raumA, raumC: raumVon(S, c)!, links, rechts, pruefen };
}

describe('Höchstlast je Raum', () => {
  it('ordnet Geräte an einer gemeinsamen Wand dem richtigen Raum zu', () => {
    const { S, a, b, raumA, raumC, links, rechts } = wohnung();
    expect(raumVon(S, b)).toBe(raumA);
    expect(new Set([raumA, raumC])).toEqual(new Set([links, rechts]));
    expect(raumlasten(S, R).get(raumVon(S, a)!.id)).toMatchObject({ summe: 3500, max: 3500 });
  });
  it('ordnet Geräte an dicken Wänden und in Räumen mit eigenem Umriss zu', () => {
    const { S, a, c, raumA, raumC } = wohnung();
    S.walls.find((w) => w.id === a.w)!.t = 0.5;
    for (const l of [raumA, raumC]) {
      const [x0, y0, x1, y1] = l.r!, innen = x0 < 1 ? [x0, x1 - 0.25] : [x0 + 0.25, x1];
      l.p = [[innen[0], y0], [innen[1], y0], [innen[1], y1], [innen[0], y1]];
      delete l.r;
    }
    expect([raumVon(S, a), raumVon(S, c)]).toEqual([raumA, raumC]);
    expect(raumlasten(S, R).get(raumA.id)!.summe).toBe(3500);
  });
  it('trennt Räume nach Geschoss', () => {
    const { S, raumA } = wohnung();
    raumA.max = 1500;
    const g = geschossAnlegen(S, 1, 'oben', 'alles').id;
    S.devs.push({ id: ++S.n, t: 'lamp', g, x: 2, y: 2 });
    expect(raumVon(S, S.devs.at(-1)!)!.g).toBe(g);
    expect(S.labels.filter((l) => l.g === g).every((l) => l.max === undefined)).toBe(true);
  });
  it('kleinere Höchstlast begrenzt jeden Stromkreis und je Außenleiter die Zuleitung', () => {
    const { S, a, b, raumA, pruefen } = wohnung(), vorher = pruefen();
    raumA.max = 1500;
    const p = pruefen(), von = (d: { id: number }, q = p) => q.kreise.find((k) => k.kreis.abschnitte[0].nach === d.id)!;
    expect(von(a, vorher).Ib).toBeCloseTo(2000 / 230, 8);
    expect(von(a).Ib).toBeCloseTo(1500 / 230, 8);
    expect(von(b).Ib).toBeCloseTo(1500 / 230, 8);
    expect(von(a).meldungen.map((m) => m.text).join()).toMatch(/kleiner als das größte Gerät.*1500 W statt 2000 W/);
    expect(von(a).stufe).toBe('pruefen');
    // Beide Stromkreise auf L1: Der Raum zählt dort nur einmal
    const uv = S.devs.find((d) => d.t === 'sub') as WandGeraet, kreise = p.verteiler[1].gruppen.flatMap((g) => g.kreise);
    uv.belegung = { fis: [{ id: ++S.n, In: 40, kreise: kreise.map((k) => k.id) }], leiter: Object.fromEntries(kreise.map((k) => [k.id, 1])) };
    const f = R.unterverteiler!.gleichzeitigkeit;
    expect(pruefen().kreise[0].Ib).toBeCloseTo(((1500 + 1000) / 230) * f, 8);
    delete raumA.max;
    expect(pruefen().kreise[0].Ib).toBeCloseTo(((3500 + 1000) / 230) * f, 8);
  });
  it('größere Höchstlast rechnet mit Reserve', () => {
    const { a, b, raumA, pruefen } = wohnung();
    raumA.max = 7000;
    const p = pruefen(), Ib = (d: { id: number }) => p.kreise.find((k) => k.kreis.abschnitte[0].nach === d.id)!.Ib;
    expect(Ib(a)).toBeCloseTo(4000 / 230, 8);
    expect(Ib(b)).toBeCloseTo(3000 / 230, 8);
  });
  it('ohne Eintrag ändert sich nichts, gespeichert wird geprüft, Kunden sehen sie nicht', () => {
    const { S, raumA, pruefen } = wohnung(), vorher = pruefen().kreise.map((k) => [k.Ib, k.In, k.A]);
    raumA.max = 3500;
    expect(pruefen().kreise.map((k) => [k.Ib, k.In, k.A])).toEqual(vorher);
    expect(projektLesen(structuredClone(S))).toEqual(S);
    expect(JSON.stringify(freigabeErstellen(S, R).kunde)).not.toContain('"max"');
    raumA.max = -5;
    expect(() => projektLesen(structuredClone(S))).toThrow();
  });
});
