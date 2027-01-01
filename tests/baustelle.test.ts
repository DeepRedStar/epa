import { describe, expect, it } from 'vitest';
import regelDatei from '../public/regeln/regeln.json' with { type: 'json' };
import { arbeitsraeume, fortschritt, schrittSetzen, stunden, tagebuchSortiert } from '../src/modell/baustelle';
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { beispielProjekt, leeresProjekt, raumAnlegen } from '../src/modell/projekt';
import { projektLesen } from '../src/modell/pruefen';
import { einsaetzeIn, mitten, MODUL, rahmen } from '../src/modell/rahmen';
import type { Projekt, WandGeraet } from '../src/modell/typen';
import { wandansichten } from '../src/modell/wandansicht';
import { angebotRechnen } from '../src/rechnen/angebot';
import { freigabeErstellen } from '../src/rechnen/freigabe';
import { materialErmitteln } from '../src/rechnen/material';
import { projektPruefen } from '../src/rechnen/pruefung';
import { regelnPruefen } from '../src/rechnen/regeln';
import { rohbauErmitteln } from '../src/rechnen/rohbau';

const R = regelnPruefen(regelDatei);
const planen = (S: Projekt) => { const wege = wegeBerechnen(S), p = projektPruefen(S, wege, stromkreiseBilden(S), R); return { wege, p, m: materialErmitteln(S, wege, p, R) }; };
const menge = (S: Projekt, key: string) => planen(S).m.positionen.find((x) => x.key === key)?.menge ?? 0;
const steckdose = (S: Projekt, id = 21) => S.devs.find((d) => d.id === id) as WandGeraet;

describe('Mehrfachsteckdosen', () => {
  it('zählen in Material und Leistung', () => {
    const S = beispielProjekt(), vorher = menge(S, 'steckdose'), dosen = menge(S, 'geraetedose'), W = (x: Projekt) => planen(x).p.kreise.reduce((s, k) => s + k.Ib, 0), I = W(S);
    steckdose(S).fach = 3;
    expect(menge(S, 'steckdose')).toBe(vorher + 2);
    expect(menge(S, 'geraetedose')).toBe(dosen + 2);
    expect(menge(S, 'rahmen-3')).toBe(1);
    expect(W(S)).toBeGreaterThan(I);
    // Eine eingetragene Leistung gilt für alle zusammen
    steckdose(S).p = R.annahmeLeistung.socket;
    expect(W(S)).toBeCloseTo(I, 5);
    expect((projektLesen(JSON.parse(JSON.stringify(S))).devs.find((d) => d.id === 21) as WandGeraet).fach).toBe(3);
    expect(() => projektLesen({ ...S, devs: [{ ...steckdose(S), fach: 9 }] })).toThrow();
  });
  it('teilen sich mit dem Nachbarn einen Rahmen, aber nur auf gleicher Höhe und bis fünf', () => {
    const S = leeresProjekt(), d = (id: number, s: number, mehr = {}) => ({ id, t: 'socket', w: 1, s, d: 1, h: 0.3, ...mehr }) as WandGeraet;
    S.devs = [d(1, 1), d(2, 1 + 1.5 * MODUL, { fach: 2 }), d(3, 1.5), d(4, 1, { h: 1.05, t: 'switch' }), d(5, 3, { fach: 4 }), d(6, 3 + 3 * MODUL, { fach: 2 })];
    expect(rahmen(einsaetzeIn(S)).map((x) => x.n).sort()).toEqual([1, 1, 2, 3, 4]);
    expect(mitten({ s: 1, n: 3 }).map((x) => +x.toFixed(3))).toEqual([0.929, 1, 1.071]);
  });
});

describe('Wandansicht', () => {
  it('misst von der linken Ecke, wie man davorsteht, ab der fertigen Wand', () => {
    const S = leeresProjekt();
    raumAnlegen(S, 1, [0, 0, 4, 3]);
    const oben = S.walls.find((w) => w.a[1] === 0 && w.b[1] === 0)!, t = oben.t ?? 0.12, links = oben.a[0] < oben.b[0];
    // 1 m ab der Achse der linken Wand; der Raum liegt unterhalb
    S.devs = [{ id: 90, t: 'socket', w: oben.id, s: links ? 1 : 3, d: links ? 1 : -1, h: 0.3 }];
    const [a] = wandansichten(S, S.geschosse[0]);
    expect(a.breite).toBeCloseTo(4 - t, 5);
    expect(a.punkte[0].x).toBeCloseTo(1 - t / 2, 5);
    // Von draußen gesehen ist links und rechts vertauscht
    (S.devs[0] as WandGeraet).d = links ? -1 : 1;
    const [b] = wandansichten(S, S.geschosse[0]);
    expect(b.punkte[0].x).toBeCloseTo(3, 5);
  });
  it('trennt an einer Zwischenwand', () => {
    const S = beispielProjekt(), l = wandansichten(S, S.geschosse[0]), alle = l.flatMap((a) => a.punkte.map((p) => p.id));
    expect(alle.sort()).toEqual(S.devs.filter((d) => d.t !== 'lamp').map((d) => d.id).sort());
    // Küche und Wohnen haben je einen eigenen Abschnitt der oberen Wand
    const oben = l.filter((a) => a.w.id === 1);
    expect(oben.map((a) => a.raum)).toEqual(['Küche', 'Wohnen']);
    expect(oben[0].breite + oben[1].breite).toBeLessThan(8);
    for (const a of l) for (const p of a.punkte) { expect(p.x).toBeGreaterThan(0); expect(p.x).toBeLessThan(a.breite); }
  });
});

describe('Rohbau', () => {
  it('zählt parallele Leitungen nur einmal', () => {
    const S = leeresProjekt();
    S.walls = [{ id: 10, g: 1, a: [0, 0], b: [6, 0] }];
    S.devs = [{ id: 20, t: 'board', w: 10, s: 1, d: 1, h: 1.4 }, { id: 21, t: 'socket', w: 10, s: 4, d: 1, h: 2 }, { id: 22, t: 'socket', w: 10, s: 5, d: 1, h: 2, fach: 2 }];
    S.cables = [{ id: 30, a: 20, b: 21 }, { id: 31, a: 20, b: 22 }];
    const [r] = rohbauErmitteln(S, wegeBerechnen(S));
    // Oben entlang 4 m, am Verteiler 0,8 m hoch, zu beiden Steckdosen je 0,2 m
    expect([r.waagerecht, r.senkrecht, r.decke].map((x) => +x.toFixed(3))).toEqual([4, 1.2, 0]);
    expect([r.dosen, r.hoechstens]).toEqual([3, 2]);
    // Im Kabelkanal entfällt der Schlitz
    S.kanaele = [{ id: 40, art: 'kanal', m: [60, 40], w: 10, a: 1, b: 4 }];
    expect(rohbauErmitteln(S, wegeBerechnen(S))[0].waagerecht).toBeCloseTo(1, 5);
    // Was schon da ist, wird nicht gestemmt
    for (const x of [...S.devs, ...S.cables]) x.status = 'bestand';
    expect(rohbauErmitteln(S, wegeBerechnen(S))).toEqual([]);
  });
  it('nennt die Strecke an der Decke', () => {
    const S = beispielProjekt(), [r] = rohbauErmitteln(S, wegeBerechnen(S));
    expect(r.decke).toBeCloseTo(2.3, 5);
  });
});

describe('Leuchten an der Decke', () => {
  const reihe = () => { const S = leeresProjekt(); raumAnlegen(S, 1, [0, 0, 8, 4]); S.devs = [{ id: 91, t: 'lamp', g: 1, x: 2, y: 2 }, { id: 92, t: 'lamp', g: 1, x: 4, y: 2 }, { id: 93, t: 'lamp', g: 1, x: 6, y: 3 }]; S.cables = [{ id: 95, a: 91, b: 92 }, { id: 96, a: 92, b: 93 }]; return S; };
  it('hängen ohne Umweg über die Wand aneinander', () => {
    const w = wegeBerechnen(reihe());
    expect(w.get(95)!.l).toBeCloseTo(2, 5);
    expect(w.get(96)!.l).toBeCloseTo(3, 5);
  });
  it('gehen nicht durch eine Wand', () => {
    const S = reihe();
    S.walls.push({ id: ++S.n, g: 1, a: [3, 0], b: [3, 4] });
    // An der Wand hinunter in die Zone und dort hindurch
    expect(wegeBerechnen(S).get(95)!.l).toBeCloseTo(2 + 2 * 0.3, 5);
  });
});

describe('Arbeitsstand und Bautagebuch', () => {
  it('zählt Schritte je Raum und erinnert an Fotos', () => {
    const S = beispielProjekt(), [a] = arbeitsraeume(S);
    expect(fortschritt(S).fertig).toBe(0);
    schrittSetzen(S, a.id, 'leitungen', true);
    expect(fortschritt(S).ohneFotos.map((l) => l.id)).toEqual([a.id]);
    schrittSetzen(S, a.id, 'fotos', true);
    expect(fortschritt(S)).toMatchObject({ fertig: 2, ohneFotos: [] });
    expect(projektLesen(JSON.parse(JSON.stringify(S))).arbeiten).toEqual({ [a.id]: ['leitungen', 'fotos'] });
    schrittSetzen(S, a.id, 'leitungen', false);
    schrittSetzen(S, a.id, 'fotos', false);
    expect(S.arbeiten).toBeUndefined();
  });
  it('sortiert nach Datum, trennt Regie und bleibt in der Firma', () => {
    const S = beispielProjekt();
    S.tagebuch = [{ datum: '2027-02-02', wer: 'Kolonne A', stunden: 8, text: 'Dosen gesetzt' }, { datum: '2027-02-01', wer: 'Kolonne B', stunden: 2.5, text: 'Altes Kabel entfernt', regie: true }];
    expect(tagebuchSortiert(S).map((x) => x.i)).toEqual([1, 0]);
    expect(stunden(S)).toEqual({ alle: 10.5, regie: 2.5 });
    expect(projektLesen(JSON.parse(JSON.stringify(S))).tagebuch).toEqual(S.tagebuch);
    expect(JSON.stringify(freigabeErstellen(S, R).kunde)).not.toContain('Kolonne');
    expect(() => projektLesen({ ...S, tagebuch: [{ datum: 'gestern', wer: '', stunden: 1, text: '' }] })).toThrow();
  });
  it('Kleinmaterial ist ein Anteil am Materialwert', () => {
    const S = beispielProjekt(), { m } = planen(S), key = m.positionen[0].key;
    S.preise = { [key]: 10 };
    S.angebot = { aufschlag: 20, klein: 5 };
    const z = angebotRechnen(S, m).zeilen.find((x) => x.name.startsWith('Kleinmaterial'))!;
    expect(z.gp).toBeCloseTo(m.positionen[0].menge * 10 * 1.2 * 0.05, 2);
  });
});
