import { describe, expect, it } from 'vitest';
import regelDatei from '../public/regeln/regeln.json' with { type: 'json' };
import { eigenerKreis, einsatzAbtrennen, offeneAnschliessen } from '../src/modell/anschliessen';
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { beispielProjekt, geraet, leeresProjekt } from '../src/modell/projekt';
import { projektLesen } from '../src/modell/pruefen';
import { einsaetzeIn, rahmen } from '../src/modell/rahmen';
import type { Projekt, WandGeraet } from '../src/modell/typen';
import { freigabeErstellen } from '../src/rechnen/freigabe';
import { materialErmitteln } from '../src/rechnen/material';
import { projektPruefen } from '../src/rechnen/pruefung';
import { regelnPruefen } from '../src/rechnen/regeln';
import { rohbauErmitteln } from '../src/rechnen/rohbau';

const R = regelnPruefen(regelDatei);
const planen = (S: Projekt) => { const wege = wegeBerechnen(S), kreise = stromkreiseBilden(S), p = projektPruefen(S, wege, kreise, R); return { wege, kreise, p, m: materialErmitteln(S, wege, p, R), roh: rohbauErmitteln(S, wege)[0] }; };
const menge = (S: Projekt, key: string) => planen(S).m.positionen.find((x) => x.key === key)?.menge ?? 0;
/** Eine Wand mit Verteiler und zwei Steckdosen hintereinander */
const reihe = () => {
  const S = leeresProjekt();
  S.n = 50;
  S.walls = [{ id: 10, g: 1, a: [0, 0], b: [8, 0] }];
  S.devs = [{ id: 20, t: 'board', w: 10, s: 1, d: 1, h: 1.4 }, { id: 21, t: 'socket', w: 10, s: 4, d: 1, h: 0.3, fach: 3 }, { id: 22, t: 'socket', w: 10, s: 6, d: 1, h: 0.3 }];
  S.cables = [{ id: 30, a: 20, b: 21, kreis: { A: 2.5 } }, { id: 31, a: 21, b: 22 }];
  return S;
};

describe('Bauform der Wand', () => {
  it('bestimmt Verlegeart, Dosen und Schlitze', () => {
    const S = reihe(), vorher = planen(S);
    expect(vorher.p.kreise[0].bedingungen.verlegeart).toBe('C');
    expect(vorher.roh.waagerecht).toBeGreaterThan(0);
    S.walls[0].bauform = 'hohl';
    const n = planen(S);
    expect(n.p.kreise[0].bedingungen.verlegeart).toBe('A2');
    expect([n.roh.waagerecht, n.roh.senkrecht, n.roh.dosen]).toEqual([0, 0, 4]);
    expect(menge(S, 'geraetedose-hohl') + menge(S, 'geraetedose-tief-hohl')).toBe(4);
    expect(menge(S, 'geraetedose')).toBe(0);
    // Wer selbst wählt, behält recht
    S.cables[0].kreis = { verlegeart: 'C' };
    expect(planen(S).p.kreise[0].bedingungen.verlegeart).toBe('C');
    S.walls[0].bauform = 'auf';
    expect(rohbauErmitteln(S, wegeBerechnen(S))).toEqual([]);
    expect(menge(S, 'gehaeuse-auf')).toBe(4);
  });
  it('nennt Schlitze in tragenden Wänden gesondert', () => {
    const S = reihe();
    expect(planen(S).roh.tragend).toBe(0);
    S.walls[0].tragend = true;
    const { roh } = planen(S);
    expect(roh.tragend).toBeCloseTo(roh.waagerecht + roh.senkrecht, 5);
    const T = projektLesen(JSON.parse(JSON.stringify(S)));
    expect(T.walls[0].tragend).toBe(true);
    expect(JSON.stringify(freigabeErstellen(S, R).kunde)).not.toContain('tragend');
    expect(() => projektLesen({ ...S, walls: [{ ...S.walls[0], bauform: 'pappe' }] })).toThrow();
  });
  it('eine nur gekreuzte Hohlwand zählt nicht', () => {
    const S = beispielProjekt();
    S.walls.push({ id: 900, g: 60, a: [2, 0], b: [2, 2], bauform: 'hohl' });
    expect(planen(S).p.kreise.every((k) => k.bedingungen.verlegeart === 'C')).toBe(true);
  });
});

describe('Eigener Stromkreis für eine Steckdose', () => {
  it('trennt eine aus dem Rahmen, der Rest bleibt gebrückt', () => {
    const S = reihe(), id = einsatzAbtrennen(S, 21, 'rechts')!, neu = geraet(S, id) as WandGeraet, alt = geraet(S, 21) as WandGeraet;
    expect([alt.fach, neu.fach, neu.eigen]).toEqual([2, undefined, true]);
    expect(neu.s).toBeGreaterThan(alt.s);
    // Weiter ein gemeinsamer Dreifachrahmen an derselben Stelle
    expect(rahmen(einsaetzeIn(S)).map((r) => r.n).sort()).toEqual([1, 3]);
    const { kreise, wege } = planen(S);
    expect(kreise.liste.map((k) => k.abschnitte.map((a) => a.nach))).toEqual([[21, 22], [id]]);
    expect([...wege.values()].every((w) => w)).toBe(true);
    expect(einsatzAbtrennen(S, 22, 'links')).toBeNull();
  });
  it('links und rechts stimmen auch auf der anderen Wandseite', () => {
    const S = reihe();
    (geraet(S, 21) as WandGeraet).d = -1;
    expect((geraet(S, einsatzAbtrennen(S, 21, 'rechts')!) as WandGeraet).s).toBeLessThan((geraet(S, 21) as WandGeraet).s);
  });
  it('schließt die Lücke in der Reihe und behält die Vorgaben', () => {
    const S = reihe();
    expect(eigenerKreis(S, 21)).toBe(true);
    const k = planen(S).kreise.liste;
    expect(k.map((x) => x.abschnitte.map((a) => a.nach)).sort()).toEqual([[21], [22]]);
    expect(S.cables.find((c) => c.b === 22)!.kreis).toEqual({ A: 2.5 });
  });
  it('lässt vorhandene Leitungen in Ruhe', () => {
    const S = reihe();
    S.cables[0].status = 'bestand';
    expect(eigenerKreis(S, 21)).toBe(false);
    expect(S.cables).toHaveLength(2);
  });
  it('gilt auch beim selbsttätigen Anschließen', () => {
    const S = reihe();
    S.cables = [];
    (geraet(S, 22) as WandGeraet).eigen = true;
    offeneAnschliessen(S);
    expect(planen(S).kreise.liste).toHaveLength(2);
  });
});

describe('Von Hand gezogener Weg', () => {
  it('läuft über die gewählte Stelle', () => {
    const S = beispielProjekt(), c = S.cables.find((x) => x.a === 20 && x.b === 21)!, kurz = wegeBerechnen(S).get(c.id)!;
    c.via = [{ w: S.walls[0].id, s: 2, z: 'o' }];
    const w = wegeBerechnen(S).get(c.id)!;
    expect(w.l).toBeGreaterThan(kurz.l);
    expect(w.pts.some((p) => Math.abs(p[2] - 2.2) < 0.01)).toBe(true);
    expect(w.kanten.reduce((s, k) => s + k.l, 0)).toBeCloseTo(w.l, 6);
    for (const [i, p] of w.pts.entries()) if (i) expect(p.filter((v, k) => Math.abs(v - w.pts[i - 1][k]) > 0.001).length).toBeLessThan(2);
    expect(projektLesen(JSON.parse(JSON.stringify(S))).cables.find((x) => x.id === c.id)!.via).toEqual(c.via);
  });
  it('fällt auf den kürzesten Weg zurück, wenn die Stelle nicht erreichbar ist', () => {
    const S = beispielProjekt(), c = S.cables[0], l = wegeBerechnen(S).get(c.id)!.l;
    S.walls.push({ id: 901, g: 60, a: [20, 20], b: [24, 20] });
    c.via = [{ w: 901, s: 2, z: 'o' }];
    expect(wegeBerechnen(S).get(c.id)).toMatchObject({ l, ohneVia: true });
  });
});
