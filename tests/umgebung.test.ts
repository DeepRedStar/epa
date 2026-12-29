import { describe, expect, test } from 'vitest';
import regelDatei from '../public/regeln/regeln.json' with { type: 'json' };
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { projektLesen } from '../src/modell/pruefen';
import { aussenAnlegen, beispielProjekt, loeschen, raumAnlegen } from '../src/modell/projekt';
import { bereichVon, ipReicht, ipStrenger, umgebungVon } from '../src/modell/raumarten';
import type { Geraet, Projekt } from '../src/modell/typen';
import { freigabeErstellen } from '../src/rechnen/freigabe';
import { materialErmitteln } from '../src/rechnen/material';
import { projektPruefen } from '../src/rechnen/pruefung';
import { regelnPruefen } from '../src/rechnen/regeln';

const r = regelnPruefen(regelDatei), u = r.umgebung!;
const rechnen = (S: Projekt, regeln = r) => { const wege = wegeBerechnen(S); return { wege, p: projektPruefen(S, wege, stromkreiseBilden(S), regeln) }; };
const neu = (S: Projekt, d: Record<string, unknown>) => { const x = { id: ++S.n, ...d } as unknown as Geraet; S.devs.push(x); return x; };
const texte = (S: Projekt, id: number, regeln = r) => rechnen(S, regeln).p.umgebung.get(id)?.meldungen ?? [];
/** Küche der Beispielwohnung als Bad, Wanne in der Ecke oben rechts */
const bad = () => { const S = beispielProjekt(); S.labels[1].art = 'bad'; S.einbauten = [{ id: ++S.n, g: 60, t: 'wanne', r: [6.3, 0.06, 7.94, 0.8] }]; return S; };

describe('Schutzart', () => {
  test('vergleicht beide Ziffern für sich', () => {
    expect([ipReicht('44', 'X4'), ipReicht('54', '45'), ipReicht('X5', '20'), ipReicht('65', '44')]).toEqual([true, false, false, true]);
    expect([ipStrenger('20', 'X5'), ipStrenger(undefined, '44')]).toEqual(['25', '44']);
  });
  test('Neues ist vorgesehen, Bestand zu prüfen, Falsches unzulässig', () => {
    const S = beispielProjekt(), d = S.devs.find((x) => x.id === 27)!;
    S.labels[1].art = 'feucht';
    expect(texte(S, 27)).toEqual([{ stufe: 'ok', text: 'Vorgesehen mit mindestens IP23' }]);
    d.status = 'bestand';
    expect(texte(S, 27)[0].stufe).toBe('pruefen');
    d.ip = '20';
    expect(texte(S, 27)[0].stufe).toBe('unzulaessig');
  });
  test('erscheint als eigene Position im Material', () => {
    const S = beispielProjekt();
    S.labels[1].art = 'feucht';
    const { wege, p } = rechnen(S), m = materialErmitteln(S, wege, p, r).positionen;
    expect(m.find((x) => x.key === 'steckdose-ip23')?.menge).toBe(1);
    expect(m.find((x) => x.key === 'steckdose')?.menge).toBe(4);
  });
});

describe('Schutzbereiche', () => {
  test('nach Abstand und Höhe, begrenzt durch Wände', () => {
    const S = bad(), an = (s: number, h: number, w = 1) => bereichVon(S, { id: 0, t: 'socket', w, s, d: 1, h }, u.bad);
    expect([an(7, 0.3), an(7, 1.5), an(7, 2.2), an(6, 1), an(5.5, 1)]).toEqual([0, 1, undefined, 2, undefined]);
    // Andere Seite der Wand 6 liegt im Schlafzimmer
    S.einbauten![0].r = [6.3, 2.2, 7.9, 2.94];
    expect([1, -1].map((d) => bereichVon(S, { id: 0, t: 'socket', w: 6, s: 2.5, d: d as 1, h: 1 }, u.bad)).sort()).toEqual([1, undefined]);
  });
  test('bodengleiche Dusche nach Umkreis', () => {
    const S = bad();
    S.einbauten = [{ id: ++S.n, g: 60, t: 'dusche', offen: true, r: [7, 0.06, 7.9, 0.96] }];
    const an = (x: number, y: number, h = 1) => bereichVon(S, { id: 0, t: 'lamp', g: 60, x, y, h }, u.bad);
    expect([an(7.4, 1.4), an(6.3, 0.5), an(5.5, 0.5)]).toEqual([1, undefined, undefined]);
  });
  test('Steckdose im Bereich ist unzulässig, Stromkreis ohne FI ebenso', () => {
    const S = bad();
    S.cables.push({ id: ++S.n, a: 20, b: 27 });
    S.devs.find((d) => d.id === 27)!.t = 'socket';
    expect(texte(S, 27)[0]).toMatchObject({ stufe: 'unzulaessig' });
    S.einbauten = [];
    expect(texte(S, 27).every((m) => m.stufe === 'ok')).toBe(true);
    S.belegung = { fis: [], leiter: {} };
    expect(texte(S, 27).some((m) => m.text.includes('keinen FI'))).toBe(true);
  });
  test('ohne Werte in der Regeldatei wird gewarnt statt geschwiegen', () => {
    const { umgebung: _, ...alt } = r;
    expect(texte(bad(), 27, alt as typeof r)[0].stufe).toBe('pruefen');
  });
});

describe('Außenbereich', () => {
  test('Außenseite einer Wand gilt als draußen, das Löschen lässt die Hauswand stehen', () => {
    const S = beispielProjekt(), d = neu(S, { t: 'socket', w: 1, s: 2, d: -1, h: 0.5 });
    expect(umgebungVon(S, d)).toBe('aussen');
    const l = aussenAnlegen(S, 60, [0, -5, 8, 6]);
    expect([umgebungVon(S, d), umgebungVon(S, S.devs[1])]).toEqual(['aussen', undefined]);
    const n = S.walls.length;
    loeschen(S, l.id);
    expect(S.walls.length).toBe(n);
  });
  /** Haus, Gartenleuchte und Schuppen, verbunden über drei Trassen */
  const garten = () => {
    const S = beispielProjekt();
    aussenAnlegen(S, 60, [8.1, 0, 20, 6]);
    raumAnlegen(S, 60, [16, 1, 19, 4], 'Schuppen');
    const lampe = neu(S, { t: 'lamp', g: 60, x: 12, y: 2, h: 0.8 }), w = S.walls.find((x) => x.a[0] === 16 && x.b[0] === 16)!;
    const sub = neu(S, { t: 'sub', w: w.id, s: 1, d: w.a[1] > w.b[1] ? 1 : -1, h: 1.4, name: 'Schuppen' });
    S.trassen = [{ id: ++S.n, g: 60, a: [8, 2], b: [12, 2] }, { id: ++S.n, g: 60, a: [12, 2], b: [16, 2], tiefe: 0.4, rohr: true }];
    const cl = ++S.n, cs = ++S.n;
    S.cables.push({ id: cl, a: 20, b: lampe.id }, { id: cs, a: 20, b: sub.id });
    return { S, lampe, sub, cl, cs };
  };
  test('Leitungen laufen durch die Trasse, auch an der Leuchte vorbei', () => {
    const { S, cl, cs } = garten(), { wege } = rechnen(S);
    expect(wege.get(cl)!.erd).toBeCloseTo(4);
    expect(wege.get(cs)!.erd).toBeCloseTo(8.02, 1);
    expect(wege.get(40)!.erd).toBeUndefined();
    S.trassen!.pop();
    expect(wegeBerechnen(S).get(cs)).toBeNull();
  });
  test('Erdkabel, Schutzrohr und Hinweise', () => {
    const { S, sub, cl, cs } = garten(), { p, wege } = rechnen(S), m = materialErmitteln(S, wege, p, r).positionen;
    expect(m.filter((x) => x.key.startsWith('erdkabel')).length).toBeGreaterThan(0);
    expect(m.find((x) => x.key === 'erdrohr')?.menge).toBe(4);
    expect(m.find((x) => x.key === 'warnband')?.menge).toBe(8);
    expect(p.umgebung.get(sub.id)!.meldungen.some((x) => x.text.includes('Nebengebäude'))).toBe(true);
    expect(p.umgebung.get(S.trassen![1].id)!.meldungen[0].text).toContain('Tiefe');
    expect(p.umgebung.has(S.trassen![0].id)).toBe(false);
    expect(p.kreise.find((k) => k.kreis.wurzel === cs)!.bedingungen.erde).toBe(true);
    // Der kleinere Wert zählt
    const k = p.kreise.find((x) => x.kreis.wurzel === cl)!;
    expect(k.Iz).toBeLessThanOrEqual(r.strombelastbarkeit.D!.zweiAdern[0]);
  });
  test('wird vollständig gelesen, Unsinn nicht', () => {
    const { S } = garten();
    S.einbauten = [{ id: ++S.n, g: 60, t: 'dusche', offen: true, r: [5, 1, 6, 2] }];
    Object.assign(S.devs[1], { ip: '44', sk: 2 });
    expect(projektLesen(JSON.parse(JSON.stringify(S)))).toEqual(S);
    for (const kaputt of [{ ip: '"><b' }, { sk: 4 }]) expect(() => projektLesen({ ...S, devs: [{ ...S.devs[1], ...kaputt }] })).toThrow();
    expect(() => projektLesen({ ...S, trassen: [{ id: 1, g: 60, a: [0, 0], b: ['x', 1] }] })).toThrow();
    expect(freigabeErstellen(S, r).kunde.projekt.trassen).toHaveLength(2);
  });
});

describe('Schwimmbecken und Sauna', () => {
  test('Bereiche am Becken nach Abstand', () => {
    const S = beispielProjekt();
    S.labels[1].art = 'schwimmbad';
    expect(texte(S, 27).map((m) => m.text).join()).toContain('nicht eingezeichnet');
    S.einbauten = [{ id: ++S.n, g: 60, t: 'becken', r: [5.2, 0.5, 7.5, 2] }];
    expect(rechnen(S).p.umgebung.get(27)).toMatchObject({ bereich: 1 });
    expect(texte(S, 27).some((m) => m.stufe === 'unzulaessig' && m.text.includes('Bereich 1 am Schwimmbecken'))).toBe(true);
    expect(projektLesen(JSON.parse(JSON.stringify(S)))).toEqual(S);
  });
  test('Sauna: am Ofen, unten und oben', () => {
    const S = beispielProjekt(), d = S.devs.find((x) => x.id === 27)! as Geraet & { h: number };
    S.labels[1].art = 'sauna';
    S.einbauten = [{ id: ++S.n, g: 60, t: 'ofen', r: [4.8, 2.4, 5.2, 2.8] }];
    expect(rechnen(S).p.umgebung.get(27)?.bereich).toBe(2);
    d.h = 2;
    expect(rechnen(S).p.umgebung.get(27)?.bereich).toBe(3);
    expect(texte(S, 27).some((m) => m.stufe === 'unzulaessig')).toBe(true);
  });
  test('ohne die neuen Abschnitte der Regeldatei bleibt der alte Hinweis', () => {
    const S = beispielProjekt(), alt = structuredClone(r);
    delete alt.umgebung!.becken; delete alt.umgebung!.sauna;
    S.labels[1].art = 'sauna';
    expect(texte(S, 27, alt).map((m) => m.text).join()).toContain('von Hand klären');
  });
});
