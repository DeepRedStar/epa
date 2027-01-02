import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dxfLesen } from '../src/import/dxf';
import { anStelle, laenge, richtung } from '../src/modell/geometrie';
import { geschossAnlegen } from '../src/modell/geschosse';
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { beispielProjekt, leeresProjekt } from '../src/modell/projekt';
import { projektLesen } from '../src/modell/pruefen';
import type { Projekt, Punkt } from '../src/modell/typen';
import { wandflaechen, wandumriss } from '../src/modell/umriss';
import { dxfText } from '../src/rechnen/dxf';
import { projektPruefen } from '../src/rechnen/pruefung';
import { netzWege } from '../src/rechnen/netz';
import { regelnPruefen } from '../src/rechnen/regeln';
import { BLOECKE, dxfPlan, formenAusSvg } from '../src/ui/dxfplan';

const regeln = regelnPruefen(JSON.parse(readFileSync('public/regeln/regeln.json', 'utf8')));
const HINWEIS = 'Mit erfundenen Platzhalterwerten berechnet. Nicht zur Ausführung geeignet.';
function ausgeben(S: Projekt, g = 0) {
  const wege = wegeBerechnen(S), k = stromkreiseBilden(S), p = projektPruefen(S, wege, k, regeln);
  return new TextDecoder('windows-1252').decode(dxfPlan(S, S.geschosse[g], { wege, netzwege: netzWege(S), ...k, ip: p.umgebung, kreise: p.kreise.map((x) => ({ nr: x.kreis.nr, A: x.A, In: x.In })), hinweis: HINWEIS, datum: '2027-01-02', version: '1' }));
}
type Satz = { art: string; w: [number, string][] };
/** Zerlegt die Datei in Sätze und prüft dabei, dass Kennzahl und Wert sich immer abwechseln */
function saetze(t: string): Satz[] {
  const z = t.split('\r\n'), r: Satz[] = [];
  expect(z.pop()).toBe('');
  expect(z.length % 2).toBe(0);
  for (let i = 0; i < z.length; i += 2) {
    expect(z[i]).toMatch(/^ *\d+$/);
    if (+z[i] === 0) r.push({ art: z[i + 1], w: [] }); else r.at(-1)!.w.push([+z[i], z[i + 1]]);
  }
  return r;
}
const wert = (s: Satz, n: number) => s.w.find((x) => x[0] === n)?.[1];
const ELEMENTE = ['LINE', 'LWPOLYLINE', 'CIRCLE', 'ARC', 'TEXT', 'INSERT'];

const raum = (...waende: [Punkt, Punkt][]): Projekt => ({ ...leeresProjekt(), walls: waende.map(([a, b], i) => ({ id: 10 + i, g: 1, a, b, t: 0.2 })) });
const summe = (S: Projekt) => wandumriss(S).reduce((s, k) => s + Math.hypot(k.a[0] - k.b[0], k.a[1] - k.b[1]), 0);

describe('Umriss der Wände', () => {
  it('zeigt einen Raum mit einer Außen- und einer Innenkante ohne Striche in den Ecken', () => {
    // außen 4,2 × 3,2 und innen 3,8 × 2,8
    expect(summe(raum([[0, 0], [4, 0]], [[4, 0], [4, 3]], [[4, 3], [0, 3]], [[0, 3], [0, 0]]))).toBeCloseTo(2 * (4.2 + 3.2) + 2 * (3.8 + 2.8), 6);
  });
  it('endet an freien Enden genau und reicht an Ecken bis zur Außenkante', () => {
    expect(summe(raum([[0, 0], [5, 0]]))).toBeCloseTo(10.4, 6);
    const S = raum([[0, 0], [5, 0]], [[0, 0], [0, 3]]);
    S.walls[1].t = 0.4;
    // Ecke aus 0,2 m und 0,4 m dicken Wänden: außen bündig
    const k = wandumriss(S).flatMap((x) => [x.a, x.b]);
    expect([Math.min(...k.map((p) => p[0])), Math.min(...k.map((p) => p[1]))].map((v) => +v.toFixed(6))).toEqual([-0.2, -0.1]);
    expect(summe(S)).toBeCloseTo(2 * (5.2 + 3.1), 6);
  });
  it('lässt zwischen Wänden in einer Flucht keine Trennlinie und zeichnet doppelte Wände einmal', () => {
    const eine = summe(raum([[0, 0], [5, 0]]));
    expect(summe(raum([[0, 0], [2, 0]], [[2, 0], [5, 0]]))).toBeCloseTo(eine, 6);
    expect(summe(raum([[0, 0], [5, 0]], [[0, 0], [5, 0]], [[5, 0], [0, 0]]))).toBeCloseTo(eine, 6);
    expect(summe(raum([[0, 0], [5, 0]], [[0, 0.2], [5, 0.2]]))).toBeCloseTo(eine + 0.4, 6);
  });
  it('schneidet Öffnungen aus und setzt Laibungen', () => {
    const S = raum([[0, 0], [5, 0]]);
    S.opens = [{ id: 20, w: 10, t: 'door', s: 2, l: 1 }];
    expect(summe(S)).toBeCloseTo(summe(raum([[0, 0], [5, 0]])) - 2 + 0.4, 6);
  });
  it('trennt an jeder Kante innen von außen, auch bei schrägen Wänden', () => {
    let saat = 7;
    const zufall = () => (saat = (saat * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 60; n++) {
      const S = raum(...Array.from({ length: 6 }, (): [Punkt, Punkt] => [[zufall() * 5, zufall() * 5], [zufall() * 5, zufall() * 5]]));
      const F = wandflaechen(S.walls), drin = ([x, y]: Punkt) => F.some((f) => f.seiten.every(({ p, n: a }) => (x - p[0]) * a[0] + (y - p[1]) * a[1] < 0));
      const K = wandumriss(S);
      // Der Umriss ist geschlossen: Alle Kanten hintereinander führen zum Anfang zurück
      for (const i of [0, 1]) expect(Math.abs(K.reduce((s, k) => s + k.b[i] - k.a[i], 0))).toBeLessThan(0.01);
      for (const k of K) {
        if (laenge(k) < 0.01) continue;
        const u = richtung(k), m = anStelle(k, laenge(k) / 2), e = 1e-4;
        expect(drin([m[0] - u[1] * e, m[1] + u[0] * e])).not.toBe(drin([m[0] + u[1] * e, m[1] - u[0] * e]));
      }
    }
  });
});

describe('DXF', () => {
  it('verweist nur auf Ebenen, Blöcke, Strichmuster und Besitzer, die es gibt', () => {
    const S = beispielProjekt();
    S.netz = [{ id: 200, k: 'patch', w: 1, s: 4, d: 1, h: 1 }, { id: 201, k: 'rauch', g: 60, x: 2, y: 2 }, { id: 202, k: 'daten', w: 1, s: 6, d: 1, h: 0.3 }];
    S.netzleitungen = [{ id: 203, a: 200, b: 202 }];
    S.einbauten = [{ id: 210, g: 60, t: 'dusche', r: [6, 1, 7, 2] }];
    const l = saetze(ausgeben(S)), namen = (art: string) => new Set(l.filter((s) => s.art === art).map((s) => wert(s, 2)));
    const ebenen = namen('LAYER'), bloecke = namen('BLOCK'), muster = namen('LTYPE'), kennungen = l.flatMap((s) => s.w.filter(([n]) => n === (s.art === 'DIMSTYLE' ? 105 : 5)).map((x) => x[1])).slice(1);
    expect(new Set(kennungen).size).toBe(kennungen.length);
    const kopf = l[0].w, naechste = parseInt(kopf[kopf.findIndex((x) => x[1] === '$HANDSEED') + 1][1], 16);
    for (const k of kennungen) expect(parseInt(k, 16)).toBeLessThan(naechste);
    for (const s of l) for (const [n, v] of s.w) {
      if (n === 330 && v !== '0') expect(kennungen).toContain(v);
      if (n === 8 && s.art !== 'SECTION') expect(ebenen).toContain(v);
      if (n === 6 && v !== 'BYBLOCK') expect(muster).toContain(v);
      if (n >= 10 && n < 60) expect(Number.isFinite(+v)).toBe(true);
    }
    const teile = l.filter((s) => s.art === 'INSERT');
    for (const s of teile) expect(bloecke).toContain(wert(s, 2));
    for (const e of ['WAND', 'TUER_FENSTER', 'EINBAU', 'RAUM', 'ELT_STECKDOSE', 'ELT_LEITUNG', 'NETZ_DATEN', 'NETZ_MELDER', 'LEGENDE', 'HINWEIS']) expect(ebenen).toContain(e);
    // Jedes Gerät genau einmal, Legende nicht mitgezählt
    expect(teile.filter((s) => wert(s, 8) !== 'LEGENDE')).toHaveLength(S.devs.length + 3);
    expect(l.at(-1)!.art).toBe('EOF');
  });
  it('ist maßstäblich in Millimetern und lässt sich wieder einlesen', () => {
    const S = beispielProjekt(), t = ausgeben(S), d = dxfLesen(t);
    expect(d.s).toBe(0.001);
    const wand = d.layers.WAND.flatMap((l) => [[l[0], l[1]], [l[2], l[3]]]), b = Math.max(...wand.map((p) => p[0])) - Math.min(...wand.map((p) => p[0])), h = Math.max(...wand.map((p) => p[1])) - Math.min(...wand.map((p) => p[1]));
    expect([b, h]).toEqual([8120, 6120]);
  });
  it('liegt wieder auf dem eingelesenen Plan, in dessen Einheit', () => {
    // Plan in Zentimetern, weit weg vom Nullpunkt wie bei Landeskoordinaten
    const plan = ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '5', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES', ...([[0, 0, 800, 0], [800, 0, 800, -600], [800, -600, 0, -600]].flatMap(([a, b, c, d]) => ['0', 'LINE', '8', 'Mauer', '10', String(a + 51234567), '20', String(b + 987654), '11', String(c + 51234567), '21', String(d + 987654)])), '0', 'ENDSEC', '0', 'EOF'].join('\n');
    const d = dxfLesen(plan), S = beispielProjekt();
    expect(d.o).toEqual([51234567, 987654]);
    S.geschosse[0].bg = { id: 'plan', k: 'dxf', w: d.w, h: d.h, s: d.s, o: d.o, on: true, off: [] };
    const T = projektLesen(structuredClone(S));
    expect(T.geschosse[0].bg!.o).toEqual(d.o);
    const l = saetze(ausgeben(T)), dose = l.find((s) => s.art === 'INSERT' && wert(s, 2) === 'ELT_LEUCHTE')!, lampe = S.devs.find((x) => x.t === 'lamp')!;
    if (lampe.t === 'lamp') expect([+wert(dose, 10)!, +wert(dose, 20)!]).toEqual([51234567 + lampe.x * 100, 987654 - lampe.y * 100]);
    const kopf = l[0].w;
    expect(kopf[kopf.findIndex((x) => x[1] === '$INSUNITS') + 1][1]).toBe('5');
    (S.geschosse[0].bg as { o: unknown }).o = [1];
    expect(() => projektLesen(structuredClone(S))).toThrow();
  });
  it('dreht Zeichen und Türen in die Richtung, in die der Plan sie zeigt', () => {
    const S = beispielProjekt(), l = saetze(ausgeben(S));
    // Die Steckdose an der oberen Wand steht aufrecht, die an der rechten zeigt nach links
    for (const s of l.filter((x) => x.art === 'INSERT' && x.w.some(([n, v]) => n === 2 && v === 'ELT_STECKDOSE'))) expect(+wert(s, 50)! % 90).toBe(0);
    for (const s of l.filter((x) => x.art === 'ARC' && wert(x, 8) === 'TUER_FENSTER')) expect(((+wert(s, 51)! - +wert(s, 50)!) + 360) % 360).toBeCloseTo(90, 6);
  });
  it('trennt Rückbau auf eine ausgeblendete Ebene', () => {
    const S = beispielProjekt(), vorher = saetze(ausgeben(S)).filter((s) => s.art === 'INSERT' && wert(s, 8) === 'ELT_STECKDOSE').length;
    S.devs.find((d) => d.t === 'socket')!.status = 'rueckbau';
    S.walls.push({ id: 900, g: 60, a: [1, 4], b: [3, 4], bau: 'abbruch' });
    const l = saetze(ausgeben(S)), ebene = (n: string) => l.find((s) => s.art === 'LAYER' && wert(s, 2) === n)!;
    expect(l.filter((s) => s.art === 'INSERT' && wert(s, 8) === 'ELT_STECKDOSE')).toHaveLength(vorher - 1);
    for (const n of ['ELT_RUECKBAU', 'WAND_ABBRUCH']) expect(wert(ebene(n), 70)).toBe('1');
    expect(wert(ebene('WAND'), 70)).toBe('0');
    expect(l.filter((s) => s.art === 'LINE' && wert(s, 8) === 'WAND_ABBRUCH')).toHaveLength(4);
  });
  it('gibt jedes Geschoss für sich aus, mit gemeinsamem Nullpunkt', () => {
    const S = beispielProjekt();
    geschossAnlegen(S, 60, 'oben', 'alles');
    const [eg, og] = [0, 1].map((g) => dxfLesen(ausgeben(S, g)));
    expect(og.layers.WAND.length).toBeGreaterThan(4);
    expect(og.layers.ELT_LEITUNG).toBeUndefined();
    expect(og.o[0]).toBe(eg.o[0]);
  });
  it('lässt sich durch Namen nicht aus dem Aufbau bringen und verrät den Kunden nicht', () => {
    const S = beispielProjekt();
    S.name = 'Haus\r\n  0\r\nEOF\n%%u\\U+0041 „Süd“ – 5 €\u2028😀 Łódź\0\ud800';
    Object.assign(S, { kunde: 'Familie Geheim', adresse: 'Verborgen 1' });
    const t = ausgeben(S), l = saetze(t);
    expect(l.filter((s) => s.art === 'EOF')).toHaveLength(1);
    expect(l.find((s) => s.art === 'TEXT' && wert(s, 40) === '250')!.w.find((x) => x[0] === 1)![1]).toBe('Haus 0 EOF %u\\U+005CU+0041 „Süd“ – 5 € ? \\U+0141ód\\U+017A ?');
    expect(t).not.toMatch(/Geheim|Verborgen/);
    expect(t).toContain('Nicht zur Ausführung geeignet.');
    expect(dxfText('ü'.repeat(900)).length).toBe(250);
  });
  it('übersetzt jedes Zeichen des Plans in einen eigenen Block', () => {
    expect(new Set(BLOECKE.values()).size).toBe(BLOECKE.size);
    for (const [bild, name] of BLOECKE) {
      const f = formenAusSvg(bild);
      expect(f.length, name).toBeGreaterThan(0);
      for (const x of f) for (const p of x.t === 'linie' ? x.p : [x.t === 'bogen' || x.t === 'kreis' ? x.m : x.p]) expect(Math.max(...p.map(Math.abs)), name).toBeLessThan(0.4);
    }
    // Halbkreis der Steckdose: öffnet sich vom Raum weg
    expect(formenAusSvg('<path d="M-.13 .12a.13 .13 0 0 1 .26 0"/>')).toEqual([{ t: 'bogen', m: [0, 0.12], r: 0.13, von: 180, bis: 0 }]);
  });
  it('benutzt nur bekannte Elemente', () => {
    const l = saetze(ausgeben(beispielProjekt())), ab = l.findIndex((s) => s.art === 'SECTION' && wert(s, 2) === 'ENTITIES'), bis = l.findIndex((s, i) => i > ab && s.art === 'ENDSEC');
    for (const s of l.slice(ab + 1, bis)) expect(ELEMENTE).toContain(s.art);
  });
});
