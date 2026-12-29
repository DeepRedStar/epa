import { describe, expect, test } from 'vitest';
import regelDatei from '../public/regeln/regeln.json' with { type: 'json' };
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { projektLesen } from '../src/modell/pruefen';
import { aufraeumen, beispielProjekt, loeschen } from '../src/modell/projekt';
import { adernErmitteln, melderSetzen, artAnpassen, schalterArt } from '../src/modell/schaltung';
import type { Projekt, Schaltgruppe, WandGeraet } from '../src/modell/typen';
import { materialErmitteln } from '../src/rechnen/material';
import { projektPruefen } from '../src/rechnen/pruefung';
import { regelnPruefen } from '../src/rechnen/regeln';
import { strom } from '../src/rechnen/stromkreis';
import { aussenleiter } from '../src/rechnen/verteiler';
import { stromlaufPlan } from '../src/ui/stromlauf';

const r = regelnPruefen(regelDatei);
const rechnen = (S: Projekt) => { const wege = wegeBerechnen(S), kreise = stromkreiseBilden(S), p = projektPruefen(S, wege, kreise, r); return { p, kreise, m: materialErmitteln(S, wege, p, r) }; };
/** Verteiler 20, erster Schalter 24, auf Wunsch ein zweiter dazwischen, dann die Leuchte */
const A = 24;
const mitGruppe = (g: Partial<Schaltgruppe>, zweiter = false) => {
  const S = beispielProjekt(), lampe = S.devs.find((d) => d.t === 'lamp')!.id, zwei = ++S.n;
  S.devs.push({ ...(S.devs.find((d) => d.id === A) as WandGeraet), id: zwei, s: 2 });
  const kette = zweiter ? [20, A, zwei, lampe] : [20, A, lampe];
  S.cables = kette.slice(1).map((b, i) => ({ id: ++S.n, a: kette[i], b }));
  S.gruppen = [{ id: ++S.n, art: 'aus', stellen: zweiter ? [A, zwei] : [A], lasten: [lampe], ...g }];
  return { S, g: S.gruppen[0], lampe, zwei };
};
const adern = (S: Projekt) => adernErmitteln(S, stromkreiseBilden(S).liste[0]);
const pruef = (S: Projekt) => rechnen(S).p.schaltungen[0];

describe('Dimmer, Bewegungsmelder, Zeitschaltung', () => {
  test('Dimmer ersetzt den ersten Schalter und schaltet nur Leuchten', () => {
    const { S, g } = mitGruppe({ dimmen: true });
    expect(schalterArt(S, A)?.art).toBe('dimmer');
    expect(pruef(S).stufe).toBe('ok');
    expect(rechnen(S).m.positionen.find((x) => x.key === 'schalter-dimmer')?.menge).toBe(1);
    g.art = 'treppe';
    expect(pruef(S).stufe).toBe('unzulaessig');
    g.art = 'stromstoss';
    expect(pruef(S).relais?.key).toBe('dimmrelais');
    g.steuerung = 'bus';
    expect(pruef(S).relais?.key).toBe('dimmaktor');
    const l = S.devs.find((d) => d.t === 'lamp')!; l.p = r.schaltungen!.leistungDimmer! + 1;
    expect(pruef(S).stufe).toBe('unzulaessig');
  });
  test('Bewegungsmelder braucht den Neutralleiter, mehrere liegen nebeneinander', () => {
    const { S, g, zwei } = mitGruppe({}, true);
    g.art = 'wechsel';
    expect(adern(S)[0]).toEqual(['L', 'N', 'PE']);
    melderSetzen(g, A, true); artAnpassen(g);
    expect(g.art).toBe('treppe');
    melderSetzen(g, zwei, true); g.art = 'aus'; artAnpassen(g);
    expect(g.art).toBe('aus');
    expect(pruef(S).stufe).toBe('ok');
    expect(adern(S)[1].sort()).toEqual(['L', 'N', 'PE', 'geschaltet a']);
    expect(schalterArt(S, A)?.art).toBe('melder');
    g.art = 'wechsel';
    expect(pruef(S).stufe).toBe('unzulaessig');
    expect(projektLesen(JSON.parse(JSON.stringify(S)))).toEqual(S);
    loeschen(S, zwei); aufraeumen(S);
    expect(S.gruppen[0].melder).toEqual([A]);
  });
  test('Zeitschaltung kommt ohne Taster aus', () => {
    const { S, g, lampe } = mitGruppe({ art: 'uhr', stellen: [] });
    S.cables = [{ id: S.cables[0].id, a: 20, b: lampe }];
    expect(pruef(S).stufe).toBe('pruefen');
    g.uhr = { an: '18:00', aus: '23:30' };
    expect(pruef(S).stufe).toBe('ok');
    expect(pruef(S).kreis).toBe(0);
    expect(adern(S)[0]).toEqual(['geschaltet a', 'N', 'PE']);
    expect(rechnen(S).p.verteiler[0].relais.map((x) => x.key)).toEqual(['uhr']);
    expect(projektLesen(JSON.parse(JSON.stringify(S)))).toEqual(S);
    expect(() => projektLesen({ ...JSON.parse(JSON.stringify(S)), gruppen: [{ ...g, uhr: { an: '25:00' } }] })).toThrow();
  });
  test('Stromlaufplan für jede Schaltung ohne ungültige Zahlen', () => {
    for (const art of ['aus', 'wechsel', 'kreuz', 'stromstoss', 'treppe', 'uhr', 'jalousie'] as const) for (const steuerung of [undefined, 'bus'] as const) for (const n of [0, 1, 2, 5]) {
      const h = stromlaufPlan({ id: 1, art, stellen: Array.from({ length: n }, (_, i) => i + 1), lasten: [8, 9], ...(steuerung ? { steuerung } : {}) }, '1', '10 A', (id) => id === 8);
      expect(h).not.toMatch(/NaN|undefined|Infinity/);
      expect(h).toContain('E2');
    }
  });
});

describe('Zweiphasige Geräte', () => {
  test('halber Strom je Außenleiter, vier Adern, zwei Plätze', () => {
    const S = beispielProjekt(), herd = S.devs.find((d) => d.id === 26)! as WandGeraet;
    herd.ph = 2; herd.p = 7360;
    S.cables = [{ id: ++S.n, a: 20, b: 26 }];
    expect(strom({ name: '', art: 'big', p: 7360, ph: 2 }, { ...r, spannung: { einphasig: 230, dreiphasig: 400 } })).toBeCloseTo(16);
    const { p, m } = rechnen(S);
    expect(p.kreise[0]).toMatchObject({ zweiphasig: true, dreiphasig: false });
    expect(p.adern.get(S.cables[0].id)!.leiter).toEqual(['L1', 'L2', 'N', 'PE']);
    expect(p.verteiler[0].strom.filter((x) => x > 0)).toHaveLength(2);
    expect(p.verteiler[0].te).toBe(4 + 2);
    expect(m.positionen.some((x) => x.key.startsWith('ls-2x'))).toBe(true);
    expect(aussenleiter({ dreiphasig: false, zweiphasig: true }, 3)).toEqual([1, 3]);
    expect(projektLesen(JSON.parse(JSON.stringify(S)))).toEqual(S);
  });
});

describe('Vorrangschaltung', () => {
  const zwei = () => {
    const S = beispielProjekt(), id = ++S.n;
    S.devs.push({ id, t: 'big', w: 2, s: 3.5, d: 1, h: 0.5, name: 'Durchlauferhitzer', p: 21000, ph: 3 });
    S.cables = [{ id: ++S.n, a: 20, b: 26 }, { id: ++S.n, a: 20, b: id }];
    S.anschluss = { ph: 3, In: 63, gleich: 1, l: 5, A: 16 };
    return { S, id, bedarf: () => Math.max(...rechnen(S).p.anschluss!.bedarf) };
  };
  test('es zählt der größere von beiden', () => {
    const { S, id, bedarf } = zwei(), vorher = bedarf(), herd = S.devs.find((d) => d.id === 26) as WandGeraet;
    herd.vorrang = id;
    const allein = strom({ name: '', art: 'big', p: 21000, ph: 3 }, r);
    expect(vorher).toBeGreaterThan(allein + 1);
    expect(bedarf()).toBeCloseTo(allein);
    const x = rechnen(S);
    expect(x.p.verteiler[0].relais.map((y) => y.key)).toEqual(['vorrang']);
    expect(x.m.positionen.find((y) => y.key === 'zaehlerplatz')?.menge).toBe(1);
    expect(x.m.positionen.find((y) => y.key === 'hauptleitung-5x16')).toBeTruthy();
    expect(projektLesen(JSON.parse(JSON.stringify(S)))).toEqual(S);
    loeschen(S, id); aufraeumen(S);
    expect(herd.vorrang).toBeUndefined();
  });
  test('begrenzt die Höchstlast des Raums das Vorranggerät, zählt trotzdem das andere voll', () => {
    const { S, id, bedarf } = zwei(), herd = S.devs.find((d) => d.id === 26) as WandGeraet;
    herd.vorrang = id;
    const d = S.devs.find((x) => x.id === id)!; d.p = 100;
    expect(bedarf()).toBeCloseTo(strom({ name: '', art: 'big', p: 11000, ph: 3 }, r));
  });
  test('ohne eigenen Stromkreis kein Abzug', () => {
    const { S, id, bedarf } = zwei(), vorher = bedarf();
    (S.devs.find((d) => d.id === 26) as WandGeraet).vorrang = id;
    S.cables.push({ id: ++S.n, a: 26, b: 28 });
    expect(bedarf()).toBeGreaterThanOrEqual(vorher - 1e-9);
    expect(rechnen(S).p.geraete.get(26)!.map((m) => m.text).join()).toContain('nicht eingerechnet');
  });
});
