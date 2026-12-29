import { IfcAPI } from 'web-ifc';
import { beforeAll, describe, expect, it } from 'vitest';
import { ifcLesen } from '../src/import/ifc';
import { projektAusIfc, type IfcErgebnis } from '../src/import/ifcprojekt';
import { flaeche, laenge } from '../src/modell/geometrie';
import { offeneAnschliessen } from '../src/modell/anschliessen';
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { projektLesen, vorlagenDateiLesen } from '../src/modell/pruefen';
import { leeresProjekt, neueId, wandAnlegen } from '../src/modell/projekt';
import { ifcSchreiber, testhaus, type ModellWahl } from './ifcmodell';

let api: IfcAPI;
beforeAll(async () => { api = new IfcAPI(); await api.Init(undefined, true); });
const lesen = (text: string) => projektAusIfc(ifcLesen(api, new TextEncoder().encode(text)));
const FAELLE: [string, ModellWahl][] = [['IFC4 in mm, um 20° gedreht', { winkel: 20 }], ['IFC2X3 in m', { schema: 'IFC2X3', einheit: 1 }], ['IFC4 in Fuß, um 80° gedreht', { winkel: 80, einheit: 'fuss' }]];

describe.each(FAELLE)('Testhaus: %s', (_, wahl) => {
  let r: IfcErgebnis;
  beforeAll(() => { r = lesen(testhaus(wahl))!; });
  const eg = () => r.S.geschosse[0].id;

  it('übernimmt Geschosse mit Raumhöhe und Decke', () => {
    expect(r.S.geschosse.map(({ name, H, decke }) => [name, H, decke])).toEqual([['Erdgeschoss', 2.5, 0.3], ['Obergeschoss', 2.5, 0.3]]);
    expect(r.hinweise.join()).toContain('Dach');
    expect(r.S.name).toBe('Haus');
  });
  it('legt gerade Wände auf ihre Achse und schließt die Ecken', () => {
    const w = r.S.walls.filter((x) => x.g === eg());
    expect(w.map((x) => +laenge(x).toFixed(2)).sort()).toEqual([10, 10, 4, 4, 8, 8].sort());
    expect(w.map((x) => x.t).sort()).toEqual([0.12, 0.12, 0.36, 0.36, 0.36, 0.36]);
    for (const x of w) expect(Math.min(Math.abs(x.a[0] - x.b[0]), Math.abs(x.a[1] - x.b[1]))).toBeLessThan(0.003);
  });
  it('macht aus der runden Wand wenige gerade Stücke', () => {
    const rund = r.S.walls.filter((x) => x.g !== eg() && x.t === 0.2);
    expect(rund.length).toBeGreaterThan(3);
    expect(rund.length).toBeLessThan(13);
    const l = rund.reduce((s, x) => s + laenge(x), 0);
    // Bogen von 3° bis 87° mit Radius 3 m, dazu bis zur Außenwand verlängert
    expect(l).toBeGreaterThan(4.3);
    expect(l).toBeLessThan(4.8);
  });
  it('setzt Türen, Fenster und Durchgang mit Lage und Höhe', () => {
    const o = r.S.opens.map((x) => [x.t, x.l, ...x.z!]).sort();
    expect(o).toEqual([['door', 0.9, 0, 2.1], ['door', 1.01, 0, 2.13], ['window', 1.5, 0.8, 2.2], ['window', 2, 0, 2.2]].sort());
    const tuer = r.S.opens.find((x) => x.l === 1.01)!, L = laenge(r.S.walls.find((w) => w.id === tuer.w)!);
    expect(Math.min(tuer.s, L - tuer.s)).toBeCloseTo(2, 2);
    expect(r.hinweise.join()).toContain('Durchgang');
  });
  it('übernimmt Räume mit Umriss und Umlauten', () => {
    const f = Object.fromEntries(r.S.labels.map((l) => [l.name, +Math.abs(flaeche(l.p!)).toFixed(1)]));
    // Küche 3,76 × 3,76; Wohnen: 5,76 × 7,64 und 3,88 × 3,76
    expect(f).toEqual({ Küche: 14.1, Wohnen: +(5.76 * 7.64 + 3.88 * 3.76).toFixed(1) });
    expect(r.S.labels.find((l) => l.name === 'Wohnen')!.p).toHaveLength(6);
  });
  it('erkennt Elektrogeräte und lässt den Rest als Hinweis stehen', () => {
    const d = r.S.devs.map((x) => x.t).sort();
    expect(d).toEqual(['board', 'lamp', 'socket', 'socket', 'switch']);
    const hoehen = r.S.devs.flatMap((x) => (x.t === 'socket' ? [x.h] : [])).sort();
    expect(hoehen.map((h) => +h.toFixed(2))).toEqual([0.3, 1.15]);
    // Schalter und Steckdose auf verschiedenen Seiten derselben Innenwand
    const s = r.S.devs.find((x) => x.t === 'switch')!, k = r.S.devs.find((x) => x.t === 'socket' && x.h > 1)!;
    expect('w' in s && 'w' in k && s.w === k.w && s.d === -k.d).toBe(true);
    expect(r.hinweise.join()).toContain('Bodendose');
    expect(r.hinweise.join()).toMatch(/1 Daten-/);
  });
  it('legt Treppe und Möbel als Vorlage ab', () => {
    expect(r.vorlagen).toHaveLength(1);
    const v = r.vorlagen[0];
    expect(v.g).toBe(eg());
    expect(Object.keys(v.ebenen).sort()).toEqual(['Möbel', 'Treppen']);
    expect(v.ebenen.Treppen).toHaveLength(4);
    expect(vorlagenDateiLesen({ layers: v.ebenen })).toEqual({ layers: v.ebenen });
  });
  it('ergibt ein gültiges Projekt, in dem Leitungen ihren Weg finden', () => {
    const S = projektLesen(structuredClone(r.S));
    expect(S).toEqual(r.S);
    offeneAnschliessen(S);
    // Die beiden Leuchten teilen sich einen Stromkreis
    expect(stromkreiseBilden(S).liste).toHaveLength(3);
    expect([...wegeBerechnen(S).values()].every(Boolean)).toBe(true);
  });
});

describe('Sonderfälle', () => {
  it('führt Leitungen nicht unter bodentiefen Fenstern hindurch', () => {
    const S = leeresProjekt();
    wandAnlegen(S, 1, [0, 0], [6, 0]);
    const w = S.walls[0].id;
    const v = neueId(S), d = neueId(S);
    S.devs.push({ id: v, t: 'board', w, s: 0.5, d: 1, h: 0.3 }, { id: d, t: 'socket', w, s: 5.5, d: 1, h: 0.3 });
    S.cables.push({ id: neueId(S), a: v, b: d });
    const laengeMit = (z?: [number, number]) => { S.opens = [{ id: 99, t: 'window', w, s: 3, l: 1.5, ...(z ? { z } : {}) }]; return [...wegeBerechnen(S).values()][0]!.l; };
    expect(laengeMit([0, 2.1])).toBeGreaterThan(laengeMit() + 1);
  });
  it('meldet Modelle ohne Wände', () => {
    const M = ifcSchreiber(), g = M.geschoss('EG', 0);
    g.teil('IFCFURNISHINGELEMENT', 'Tisch', [0, 0, 0], 0, g.quader(1, 1, 1));
    g.fertig();
    expect(lesen(M.text())).toBeNull();
  });
  it('erkennt Geräte am Namen, aber keine Heizkreisverteiler', () => {
    const M = ifcSchreiber(), g = M.geschoss('EG', 0), proxy = (name: string, x: number) => g.teil('IFCBUILDINGELEMENTPROXY', name, [x, 0.1, 0.3], 0, g.quader(0.08, 0.03, 0.08), ',$');
    g.wand([0, 0], [6, 0], 0.12, 2.5);
    proxy('Steckdose 1-fach:Standard:123456', 1);
    proxy('Heizkreisverteiler', 2);
    proxy('Netzwerkdose Cat7', 3);
    proxy('Unterverteilung Keller', 4);
    g.fertig();
    const r = lesen(M.text())!;
    expect(r.S.devs.map((d) => [d.t, d.name])).toEqual([['board', 'Unterverteilung Keller'], ['socket', undefined]]);
    expect(r.hinweise.join()).toMatch(/2 Elektrogeräte nur am Namen/);
  });
  it('zerlegt abgewinkelte Wände', () => {
    const M = ifcSchreiber(), g = M.geschoss('EG', 0);
    g.wandAus(M.koerper([[0, 0], [5, 0], [5, 0.2], [0.2, 0.2], [0.2, 4], [0, 4]], 2.5));
    g.fertig();
    const w = lesen(M.text())!.S.walls;
    expect(w.map((x) => x.t)).toEqual([0.2, 0.2]);
    const [p, q] = w.map((x) => [x.a, x.b]);
    expect(p.some((a) => q.some((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01))).toBe(true);
  });
  it('trennt Loch und Aussparung: Nischen werden keine Öffnung', () => {
    const M = ifcSchreiber(), g = M.geschoss('EG', 0), w = g.wand([0, 0], [6, 0], 0.3, 2.5);
    g.oeffnung(w, [2, 0.6], 0, 1, 0, 2.1);
    g.oeffnung(w, [4, 0], 0, 0.3, 1, 0.3);
    g.fertig();
    expect(lesen(M.text())!.S.opens).toEqual([]);
  });
});
