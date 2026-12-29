import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { neuVerlegen, offeneAnschliessen } from '../src/modell/anschliessen';
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { projektLesen } from '../src/modell/pruefen';
import { aufraeumen, beispielProjekt, leeresProjekt, loeschen, raumAnlegen } from '../src/modell/projekt';
import { adernErmitteln, artVorschlag, kennung, mitgliedUmschalten, schalterArt, schaltungenVorschlagen, umwege, verlegteAdern } from '../src/modell/schaltung';
import type { Projekt, Schaltgruppe, SchaltungsArt, WandGeraetTyp } from '../src/modell/typen';
import { freigabeErstellen } from '../src/rechnen/freigabe';
import { materialErmitteln } from '../src/rechnen/material';
import { projektPruefen } from '../src/rechnen/pruefung';
import { regelnPruefen } from '../src/rechnen/regeln';

const R = regelnPruefen(JSON.parse(readFileSync('public/regeln/regeln.json', 'utf8')));

/** Ein Raum 8 × 4 m; Geräte sitzen an der oberen Wand, je 1 m auseinander */
function flur() {
  const S = leeresProjekt();
  raumAnlegen(S, 1, [0, 0, 8, 4], 'Flur');
  const w = S.walls.find((x) => x.a[1] === 0 && x.b[1] === 0)!;
  const geraet = (t: WandGeraetTyp, s: number, mehr = {}) => { S.devs.push({ id: ++S.n, t, w: w.id, s, d: 1, h: 1, ...mehr }); return S.n; };
  const leuchte = (x: number, y = 2) => { S.devs.push({ id: ++S.n, t: 'lamp', g: 1, x, y }); return S.n; };
  const gruppe = (art: SchaltungsArt, stellen: number[], lasten: number[], mehr: Partial<Schaltgruppe> = {}) => { const g: Schaltgruppe = { id: ++S.n, art, stellen, lasten, ...mehr }; S.gruppen.push(g); return g; };
  return { S, geraet, leuchte, gruppe, v: geraet('board', 0.5) };
}
const legen = (S: Projekt, ...paare: [number, number][]) => { S.cables = paare.map(([a, b]) => ({ id: ++S.n, a, b })); };
/** Leiter je Leitung im ersten Stromkreis, in der Reihenfolge von `legen` */
const adern = (S: Projekt) => {
  const k = stromkreiseBilden(S).liste[0], r = adernErmitteln(S, k);
  return S.cables.map((c) => r[k.abschnitte.findIndex((a) => a.leitung === c.id)].join(' '));
};
const pruefen = (S: Projekt, r = R) => projektPruefen(S, wegeBerechnen(S), stromkreiseBilden(S), r);
const menge = (S: Projekt) => Object.fromEntries(materialErmitteln(S, wegeBerechnen(S), pruefen(S), R).positionen.map((p) => [p.key, p.menge]));

describe('Adern je Leitung', () => {
  it('Ausschaltung in der Gerätedose und über eine Abzweigdose', () => {
    const { S, geraet, leuchte, gruppe, v } = flur(), s = geraet('switch', 2), l = leuchte(3), dose = geraet('dose', 2);
    gruppe('aus', [s], [l]);
    legen(S, [v, s], [s, l]);
    expect(adern(S)).toEqual(['L N PE', 'geschaltet a N PE']);
    legen(S, [v, dose], [dose, s], [dose, l]);
    expect(adern(S)).toEqual(['L N PE', 'L geschaltet a PE', 'geschaltet a N PE']);
    S.nSchalter = true;
    expect(adern(S)[1]).toBe('L geschaltet a N PE');
  });
  it('Wechselschaltung', () => {
    const { S, geraet, leuchte, gruppe, v } = flur(), a = geraet('switch', 2), b = geraet('switch', 5), l = leuchte(6);
    gruppe('wechsel', [a, b], [l]);
    legen(S, [v, a], [a, b], [b, l]);
    expect(adern(S)).toEqual(['L N PE', 'korrespondierend a1 korrespondierend a2 N PE', 'geschaltet a N PE']);
    // Liegt die Leuchte zwischen den Schaltern, kommt der geschaltete Leiter zurück
    legen(S, [v, a], [a, l], [l, b]);
    expect(adern(S)[1]).toBe('korrespondierend a1 korrespondierend a2 N PE');
    expect(adern(S)[2]).toBe('korrespondierend a1 korrespondierend a2 geschaltet a PE');
  });
  it('Kreuzschaltung über Abzweigdosen', () => {
    const { S, geraet, leuchte, gruppe, v } = flur(), s = [2, 3, 5].map((x) => geraet('switch', x)), l = leuchte(6), d = geraet('dose', 4);
    gruppe('kreuz', s, [l]);
    legen(S, [v, d], [d, s[0]], [d, s[1]], [d, s[2]], [d, l]);
    const k = stromkreiseBilden(S).liste[0];
    expect(adernErmitteln(S, k).map((x) => x.length)).toEqual([3, 4, 5, 4, 3]);
    expect(s.map((id) => schalterArt(S, id)!.art)).toEqual(['wechsel', 'kreuz', 'wechsel']);
  });
  it('Stromstoßschaltung: Tasterleiter und geschalteter Leiter kommen aus dem Verteiler', () => {
    const { S, geraet, leuchte, gruppe, v } = flur(), a = geraet('switch', 2), b = geraet('switch', 4), l = leuchte(6);
    gruppe('stromstoss', [a, b], [l]);
    legen(S, [v, a], [a, b], [b, l]);
    expect(adern(S)).toEqual(['L Taster a geschaltet a N PE', 'L Taster a geschaltet a N PE', 'geschaltet a N PE']);
  });
  it('Serienschaltung und halb geschaltete Doppelsteckdose', () => {
    const { S, geraet, leuchte, gruppe, v } = flur(), s = geraet('switch', 2), l = leuchte(3), d = geraet('socket', 5);
    gruppe('aus', [s], [l]);
    gruppe('aus', [s], [d], { halb: [d] });
    legen(S, [v, s], [s, l], [s, d]);
    expect(schalterArt(S, s)).toEqual({ art: 'serie' });
    expect(adern(S)).toEqual(['L N PE', 'geschaltet a N PE', 'L geschaltet b N PE']);
    delete S.gruppen[1].halb;
    expect(adern(S)[2]).toBe('geschaltet b N PE');
  });
  it('führt drei Außenleiter nur bis zum dreiphasigen Gerät', () => {
    const { S, geraet, v } = flur(), herd = geraet('big', 2, { ph: 3 }), d = geraet('socket', 4);
    legen(S, [v, herd], [herd, d]);
    expect(adern(S)).toEqual(['L1 L2 L3 N PE', 'L1 N PE']);
  });
  it('wählt handelsübliche Leitungen', () => {
    expect([2, 3, 4, 5, 6, 7, 8, 9].map((n) => verlegteAdern(n, 1.5))).toEqual([[3], [3], [4], [5], [7], [7], [7, 3], [7, 3]]);
    expect(verlegteAdern(7, 4)).toEqual([5, 3]);
  });
});

describe('Prüfung', () => {
  it('rechnet den Umweg über den Schalter in den Spannungsfall', () => {
    const { S, geraet, leuchte, gruppe, v } = flur(), s = geraet('switch', 7), l = leuchte(2, 1), d = geraet('dose', 2, { h: 2.2 });
    gruppe('aus', [s], [l]);
    S.devs.find((x) => x.id === l)!.p = 1000;
    legen(S, [v, d], [d, s], [d, l]);
    const wege = wegeBerechnen(S), kreise = stromkreiseBilden(S), stich = wege.get(S.cables[1].id)!.l, u = umwege(S, kreise.liste[0], wege).get(l)!;
    // Hin und zurück durch dieselbe Leitung ist zweimal der Stich, geteilt auf Hin- und Rückleiter
    expect(u.l).toBeCloseTo(stich, 9);
    const p = pruefen(S), I = 1000 / 230, erwartet = (l2: number) => ((2 * I * l2) / (56 * 1.5 * 230)) * 100;
    expect(p.kreise[0].duMax).toBeCloseTo(erwartet(wege.get(S.cables[0].id)!.l + wege.get(S.cables[2].id)!.l + stich), 9);
    expect(p.leitungen.get(S.cables[1].id)!.strom).toBeCloseTo(I, 9);
  });
  it('meldet unpassende Zusammenstellungen', () => {
    const { S, geraet, leuchte, gruppe, v } = flur(), a = geraet('switch', 2), b = geraet('switch', 5), l = leuchte(3), m = leuchte(6);
    const g = gruppe('wechsel', [a], [l]), text = () => pruefen(S).schaltungen[0];
    legen(S, [v, a], [a, l], [v, b], [b, m]);
    expect(text()).toMatchObject({ stufe: 'unzulaessig', kreis: 0 });
    g.stellen.push(b);
    expect(text().meldungen.map((x) => x.text).join()).toContain('Stromkreisen 1 und 2');
    Object.assign(g, { art: 'aus', stellen: [] });
    expect(text().meldungen[0].text).toContain('fehlt eine Bedienstelle');
    expect(pruefen(S).ohneSchaltung).toHaveLength(2);
    // Kreuzschalter lässt sich mit nichts anderem in einem Gerät vereinen
    const c = geraet('switch', 6);
    Object.assign(g, { art: 'kreuz', stellen: [a, b, c] });
    gruppe('aus', [b], [m]);
    expect(schalterArt(S, b)).toMatchObject({ unpassend: true });
  });
  it('prüft die Belastung der Schalter', () => {
    const { S, geraet, gruppe, v } = flur(), s = geraet('switch', 2), d = geraet('socket', 4, { p: 2000 });
    const g = gruppe('aus', [s], [d]), stufe = (r = R) => pruefen(S, r).schaltungen[0].stufe;
    legen(S, [v, s], [s, d]);
    expect(stufe()).toBe('pruefen'); // 16-A-Sicherung vor 10-A-Schalter
    S.devs.at(-1)!.p = 2500;
    expect(stufe()).toBe('unzulaessig');
    g.art = 'stromstoss';
    expect(stufe()).toBe('ok');
    const { schaltungen, ...alt } = R;
    expect(stufe(regelnPruefen(alt))).toBe('pruefen');
  });
  it('Schaltgeräte belegen Platz im Verteiler und stehen in der Materialliste', () => {
    const { S, geraet, leuchte, gruppe, v } = flur(), a = geraet('switch', 2), l = leuchte(3);
    gruppe('aus', [a], [l]);
    legen(S, [v, a], [a, l]);
    const vorher = pruefen(S).verteiler[0].te;
    Object.assign(S.gruppen[0], { art: 'treppe', zeit: 5 });
    expect(pruefen(S).verteiler[0]).toMatchObject({ te: vorher + 1, relais: [{ kennung: 'a', name: 'Treppenlicht-Zeitschalter, 5 min' }] });
    expect(menge(S)).toMatchObject({ treppenlicht: 1, 'schalter-taster': 1 });
  });
});

describe('Bearbeiten', () => {
  it('schlägt die Art nach der Anzahl vor und behält Taster', () => {
    const { S, geraet, leuchte, gruppe } = flur(), l = [2, 4, 6].map((x) => geraet('switch', x)), lid = leuchte(3), lampe = S.devs.find((d) => d.id === lid)!;
    const g = gruppe('aus', [], []), h = gruppe('aus', [], [lampe.id], { halb: [] });
    const arten = l.map((id) => { mitgliedUmschalten(S, g, S.devs.find((d) => d.id === id)!); return g.art; });
    expect(arten).toEqual(['aus', 'wechsel', 'kreuz']);
    g.art = 'stromstoss';
    mitgliedUmschalten(S, g, S.devs.find((d) => d.id === l[0])!);
    expect(g).toMatchObject({ art: 'stromstoss', stellen: [l[1], l[2]] });
    // Eine Leuchte wechselt die Gruppe
    mitgliedUmschalten(S, g, lampe);
    expect([g.lasten, h.lasten]).toEqual([[lampe.id], []]);
    loeschen(S, lampe.id);
    aufraeumen(S);
    expect(S.gruppen).toEqual([{ id: g.id, art: 'stromstoss', stellen: [l[1], l[2]], lasten: [] }]);
    expect(artVorschlag(5)).toBe('kreuz');
  });
  it('schlägt je Raum eine Schaltung vor', () => {
    const { S, geraet, leuchte } = flur(), a = geraet('switch', 2), b = geraet('switch', 6), l = leuchte(3), m = leuchte(5);
    expect(schaltungenVorschlagen(S)).toBe(1);
    expect(S.gruppen[0]).toMatchObject({ art: 'wechsel', stellen: [a, b], lasten: [l, m] });
    expect(schaltungenVorschlagen(S)).toBe(0);
  });
  it('benennt fortlaufend', () => {
    const { S, gruppe } = flur();
    for (let i = 0; i < 28; i++) gruppe('aus', [], []);
    expect([0, 25, 26, 27].map((i) => kennung(S, S.gruppen[i]))).toEqual(['a', 'z', 'aa', 'ab']);
  });
});

describe('Automatisch anschließen', () => {
  const haus = () => {
    const x = flur(), s = [2, 4, 6].map((p) => x.geraet('switch', p)), l = [x.leuchte(7), x.leuchte(3)], d = x.geraet('socket', 5);
    x.gruppe('kreuz', s, l);
    return { ...x, s, l, d };
  };
  it('von Gerät zu Gerät, eine Schaltung bleibt an einem Stromkreis', () => {
    const { S, v, s, l, d } = haus();
    offeneAnschliessen(S);
    // Nach dem letzten Schalter bei 6 m erst die Leuchte bei 7 m
    expect(S.cables.map((c) => [c.a, c.b])).toEqual([[s[0], s[1]], [s[1], s[2]], [s[2], l[0]], [l[0], l[1]], [v, s[0]], [v, d]]);
    expect(pruefen(S).schaltungen[0]).toMatchObject({ stufe: 'ok' });
    const vorher = structuredClone(S);
    offeneAnschliessen(S);
    expect(S).toEqual(vorher);
  });
  it('über Abzweigdosen, eine je Raum', () => {
    const { S, s, l } = haus();
    S.klemmen = 'abzweig';
    neuVerlegen(S);
    const dosen = S.devs.filter((d) => d.t === 'dose');
    expect(dosen).toHaveLength(1);
    expect(dosen[0]).toMatchObject({ s: 2, h: 2.2 });
    for (const id of s) expect(S.cables.some((c) => c.a === dosen[0].id && c.b === id)).toBe(true);
    // Leuchten hängen aneinander: ein Kabel aus der Dose, dann von Leuchte zu Leuchte
    expect(S.cables.filter((c) => c.a === dosen[0].id && l.includes(c.b))).toHaveLength(1);
    expect(S.cables.filter((c) => l.includes(c.a) && l.includes(c.b))).toHaveLength(l.length - 1);
    expect(stromkreiseBilden(S).liste).toHaveLength(2);
    expect([...wegeBerechnen(S).values()].every(Boolean)).toBe(true);
    expect(menge(S)).toMatchObject({ abzweigdose: 1, geraetedose: 4, 'schalter-wechsel': 2, 'schalter-kreuz': 1 });
    expect(menge(S)).not.toHaveProperty('geraetedose-tief');
    // Nachträglich gesetzte Leuchte kommt in die vorhandene Dose
    S.devs.push({ id: ++S.n, t: 'lamp', g: 1, x: 1, y: 1 });
    S.gruppen[0].lasten.push(S.n);
    offeneAnschliessen(S);
    expect(S.devs.filter((d) => d.t === 'dose')).toHaveLength(1);
    delete S.klemmen;
    neuVerlegen(S);
    expect(S.devs.some((d) => d.t === 'dose')).toBe(false);
  });
});

describe('Gespeicherte Projekte', () => {
  it('ältere ohne Schaltungen bleiben lesbar', () => {
    const { gruppen, ...alt } = beispielProjekt();
    expect(projektLesen(alt).gruppen).toEqual([]);
  });
  it('prüft Schaltungen streng und gibt sie Kunden mit', () => {
    const S = beispielProjekt();
    Object.assign(S, { klemmen: 'abzweig', nSchalter: true });
    S.gruppen.push({ id: ++S.n, art: 'treppe', stellen: [], lasten: [21], halb: [21], zeit: 2.5 });
    expect(projektLesen(structuredClone(S))).toEqual(S);
    expect(freigabeErstellen(S, R).kunde.projekt.gruppen).toEqual(S.gruppen);
    for (const boese of [{ stellen: [25] }, { lasten: [24] }, { art: '<b>' }, { halb: [22] }, { zeit: 'x' }, { stellen: [24, 24] }, { id: 24 }]) {
      const T = structuredClone(S) as any;
      Object.assign(T.gruppen[1], boese);
      expect(() => projektLesen(T), JSON.stringify(boese)).toThrow('Ungültige Projektdaten');
    }
  });
});
