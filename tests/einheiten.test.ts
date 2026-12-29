import { describe, expect, test } from 'vitest';
import regelDatei from '../public/regeln/regeln.json' with { type: 'json' };
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { hauptKette, netzOffen, netzVerbinden, netzVerboten } from '../src/modell/netz';
import { projektLesen } from '../src/modell/pruefen';
import { aufraeumen, beispielProjekt } from '../src/modell/projekt';
import type { Projekt, WandGeraet } from '../src/modell/typen';
import { freigabeErstellen } from '../src/rechnen/freigabe';
import { materialErmitteln } from '../src/rechnen/material';
import { projektPruefen } from '../src/rechnen/pruefung';
import { regelnPruefen } from '../src/rechnen/regeln';

const r = regelnPruefen(regelDatei);
const rechnen = (S: Projekt) => { const wege = wegeBerechnen(S), p = projektPruefen(S, wege, stromkreiseBilden(S), r); return { p, m: materialErmitteln(S, wege, p, r) }; };

function haus() {
  const S = beispielProjekt(), leitung = (a: number, b: number) => S.cables.push({ id: ++S.n, a, b });
  const uv = [3.4, 3.8].map((s, i) => { const id = ++S.n; S.devs.push({ id, t: 'sub', w: 2, s, d: 1, h: 1.4, name: `Wohnung ${i + 1}` }); return id; });
  S.einheiten = [{ id: ++S.n, name: 'Wohnung 1', zaehler: '111' }, { id: ++S.n, name: 'Wohnung 2', zaehler: '222' }];
  uv.forEach((id, i) => { (S.devs.find((d) => d.id === id) as WandGeraet).einheit = S.einheiten![i].id; });
  S.cables = [];
  leitung(20, uv[0]); leitung(20, uv[1]); leitung(uv[0], 26); leitung(uv[1], 28);
  return { S, uv, leitung };
}

describe('Wohnungen und Zähler', () => {
  test('Bedarf und Zähler je Wohnung', () => {
    const { S, leitung } = haus();
    const e = rechnen(S).p.einheiten!;
    expect(e.liste.map((x) => [x.name, x.kreise, x.In.length])).toEqual([['Wohnung 1', 1, 1], ['Wohnung 2', 1, 1]]);
    expect(Math.max(...e.liste[0].strom)).toBeGreaterThan(Math.max(...e.liste[1].strom));
    expect(e.stufe).toBe('ok');
    S.anschluss = { ph: 3 };
    expect(rechnen(S).m.positionen.find((x) => x.key === 'zaehlerplatz')?.menge).toBe(2);
    leitung(20, 25);
    const q = rechnen(S);
    expect(q.p.einheiten!.liste.at(-1)).toMatchObject({ id: null, kreise: 1 });
    expect(q.m.positionen.find((x) => x.key === 'zaehlerplatz')?.menge).toBe(3);
    expect(projektLesen(JSON.parse(JSON.stringify(S)))).toEqual(S);
    const kunde = JSON.stringify(freigabeErstellen(S, r).kunde.projekt);
    expect(kunde).not.toContain('einheit');
    expect(kunde).not.toContain('"222"');
  });
  test('Raum an zwei Zählern, fehlender Verteiler, doppelte Nummer', () => {
    const { S, uv, leitung } = haus();
    leitung(uv[1], 27);
    S.einheiten![1].zaehler = '111';
    S.einheiten!.push({ id: ++S.n, name: 'Dach' });
    const t = rechnen(S).p.einheiten!.meldungen.map((m) => m.text).join(' | ');
    expect(t).toContain('Dach: noch kein');
    expect(t).toContain('doppelt');
    expect(t).toContain('Küche“ hängt an mehreren Zählern');
    S.einheiten = S.einheiten!.slice(1); aufraeumen(S);
    expect((S.devs.find((d) => d.id === uv[0]) as WandGeraet).einheit).toBeUndefined();
  });
});

describe('Hausanschluss im Plan', () => {
  test('Kette bis zum Hauptverteiler mit Länge, ohne doppeltes Material', () => {
    const S = beispielProjekt(), hak = ++S.n, zs = ++S.n;
    S.netz = [{ id: hak, k: 'hak', w: 4, s: 0.6, d: 1, h: 1.2 }];
    netzVerbinden(S);
    expect(hauptKette(S)).toHaveLength(1);
    const direkt = rechnen(S).p.netz.haupt!;
    expect(direkt).toBeGreaterThan(0);
    S.netz.push({ id: zs, k: 'zaehler', w: 4, s: 2.9, d: 1, h: 1.3 }); S.netzleitungen = [];
    expect(netzOffen(S).map((x) => x.familie)).toEqual(['haupt', 'haupt']);
    netzVerbinden(S);
    expect(netzOffen(S)).toEqual([]);
    expect(hauptKette(S)).toHaveLength(2);
    const { p, m } = rechnen(S);
    expect(p.netz.haupt!).toBeGreaterThan(0);
    expect(m.positionen.some((x) => /haupt|hak|zaehler/.test(x.key))).toBe(false);
    expect(netzVerboten(S, hak, 26)).toBeTruthy();
    expect(projektLesen(JSON.parse(JSON.stringify(S)))).toEqual(S);
    S.netzleitungen!.pop();
    expect(hauptKette(S)).toBeNull();
  });
});
