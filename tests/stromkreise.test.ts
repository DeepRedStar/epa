import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { neuVerlegen, offeneAnschliessen } from '../src/modell/anschliessen';
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { projektLesen } from '../src/modell/pruefen';
import { geschossAnlegen } from '../src/modell/geschosse';
import { leeresProjekt, raumAnlegen, verbunden } from '../src/modell/projekt';
import type { Projekt } from '../src/modell/typen';
import { materialErmitteln } from '../src/rechnen/material';
import { projektPruefen } from '../src/rechnen/pruefung';
import { kreiszeilen, messungPruefen } from '../src/rechnen/protokoll';
import { kreisgrenzen, regelnPruefen } from '../src/rechnen/regeln';
import { selektivitaet } from '../src/rechnen/selektivitaet';

const R = regelnPruefen(JSON.parse(readFileSync('public/regeln/regeln.json', 'utf8'))), G = kreisgrenzen(R)!;
const rechnen = (S: Projekt) => projektPruefen(S, wegeBerechnen(S), stromkreiseBilden(S), R);

/** Vier Räume nebeneinander, jeder mit Steckdosen, zwei Schaltern und zwei Leuchten */
function wohnung(steckdosen = 3, geschaltet = true) {
  const S = leeresProjekt(), raeume: { dosen: number[]; schalter: number[]; leuchten: number[] }[] = [];
  let v = 0;
  for (let i = 0; i < 4; i++) {
    const vorher = S.walls.length;
    raumAnlegen(S, 1, [i * 5, 0, i * 5 + 5, 4]);
    const w = S.walls.slice(vorher).find((x) => x.a[1] === x.b[1] && x.a[1] < 2) ?? S.walls.find((x) => x.a[1] === x.b[1] && x.a[1] < 2)!, ab = Math.min(w.a[0], w.b[0]), s = (x: number) => (w.a[0] < w.b[0] ? i * 5 + x - ab : w.a[0] - (i * 5 + x)), d = w.a[0] < w.b[0] ? 1 : -1;
    const dazu = (t: 'board' | 'socket' | 'switch', x: number, h: number) => { S.devs.push({ id: ++S.n, t, w: w.id, s: s(x), d, h }); return S.n; };
    if (!i) v = dazu('board', 0.4, 1.4);
    const dosen = Array.from({ length: steckdosen }, (_, k) => dazu('socket', 1 + k * 0.3, 0.3)), schalter = [dazu('switch', 0.7, 1.05), dazu('switch', 4.3, 1.05)];
    const leuchten = [1.5, 3.5].map((x) => { S.devs.push({ id: ++S.n, t: 'lamp', g: 1, x: i * 5 + x, y: 2 }); return S.n; });
    if (geschaltet) S.gruppen.push({ id: ++S.n, art: 'wechsel', stellen: schalter, lasten: leuchten });
    raeume.push({ dosen, schalter, leuchten });
  }
  return { S, v, raeume };
}
const kreisVon = (S: Projekt) => { const k = stromkreiseBilden(S); return (id: number) => k.vonGeraet.get(id); };
const fis = (S: Projekt) => rechnen(S).verteiler[0].gruppen.filter((g) => g.fi);

describe('Stromkreise zusammenfassen', () => {
  for (const klemmen of [undefined, 'abzweig'] as const) for (const geschaltet of [true, false]) {
    it(`Licht gemeinsam, Steckdosen je Raum, ${klemmen ?? 'Gerätedosen'}, ${geschaltet ? 'mit' : 'ohne'} Schaltungen`, () => {
      const { S, v, raeume } = wohnung(3, geschaltet);
      if (klemmen) S.klemmen = klemmen;
      offeneAnschliessen(S, G);
      const k = kreisVon(S);
      expect(stromkreiseBilden(S).liste).toHaveLength(5);
      expect(new Set(raeume.flatMap((r) => [...r.schalter, ...r.leuchten]).map(k)).size).toBe(1);
      for (const r of raeume) expect(new Set(r.dosen.map(k)).size).toBe(1);
      expect(S.devs.every((d) => verbunden(S, v, d.id))).toBe(true);
      // Ein Baum: Jedes Gerät hat genau einen Weg zum Verteiler
      expect(S.cables).toHaveLength(S.devs.length - 1);
      expect([...wegeBerechnen(S).values()].every(Boolean)).toBe(true);
      const p = rechnen(S);
      expect(p.kreise.flatMap((x) => x.meldungen.filter((m) => m.stufe === 'unzulaessig'))).toEqual([]);
      expect(p.schaltungen.every((x) => x.stufe === 'ok')).toBe(true);
      expect(fis(S)).toHaveLength(2);
    });
  }
  it('auf Wunsch alles je Raum', () => {
    const { S, raeume } = wohnung();
    S.kreisart = 'raum';
    offeneAnschliessen(S, G);
    const k = kreisVon(S);
    expect(stromkreiseBilden(S).liste).toHaveLength(4);
    for (const r of raeume) expect(new Set([...r.dosen, ...r.schalter, ...r.leuchten].map(k)).size).toBe(1);
    expect(projektLesen(structuredClone(S))).toEqual(S);
  });
  it('teilt nach den Grenzen der Regeldatei, möglichst gleichmäßig', () => {
    const { S, raeume } = wohnung(G.steckdosen + 1);
    offeneAnschliessen(S, G);
    const k = kreisVon(S), je = new Map<number | undefined, number>();
    for (const id of raeume[0].dosen) je.set(k(id), (je.get(k(id)) ?? 0) + 1);
    expect([...je.values()].sort()).toEqual([4, 4]);
    expect(rechnen(S).kreise.flatMap((x) => x.meldungen.map((m) => m.text)).join()).not.toContain('vorgesehen sind höchstens');
    neuVerlegen(S);
    expect(rechnen(S).kreise.flatMap((x) => x.meldungen.map((m) => m.text)).join()).toContain(`${G.steckdosen + 1} Steckdosen an einem Stromkreis`);
  });
  it('Schaltungen über den Verteiler, Großgeräte und Licht draußen bleiben für sich', () => {
    const { S, raeume } = wohnung();
    S.gruppen[0].art = 'stromstoss';
    S.labels[3].art = 'aussen';
    const d = S.devs.find((x) => x.id === raeume[1].dosen[0])!;
    S.devs.push({ ...(d as any), id: ++S.n, t: 'big', s: (d as any).s + 1, p: 2000 });
    const herd = S.n;
    offeneAnschliessen(S, G);
    const k = kreisVon(S), licht = raeume.map((r) => k(r.leuchten[0]));
    expect(licht[1]).toBe(licht[2]);
    expect(new Set(licht).size).toBe(3);
    expect(S.devs.filter((x) => k(x.id) === k(herd))).toHaveLength(1);
  });
});

describe('FI', () => {
  it('Steckdosen und Licht eines Raums hängen möglichst an verschiedenen FI', () => {
    const { S, raeume } = wohnung();
    offeneAnschliessen(S, G);
    const p = rechnen(S), k = kreisVon(S), fiVon = (id: number) => p.verteiler[0].gruppen.findIndex((g) => g.kreise.some((x) => x.nr === k(id)));
    for (const r of raeume) expect(fiVon(r.dosen[0])).not.toBe(fiVon(r.leuchten[0]));
  });
  it('die gewählte Anzahl gilt genau', () => {
    const { S } = wohnung();
    offeneAnschliessen(S, G);
    for (const n of [1, 3, 5]) { S.fiAnzahl = n; expect(fis(S)).toHaveLength(n); expect(fis(S).flatMap((g) => g.kreise)).toHaveLength(5); }
    S.fiAnzahl = 9;
    expect(fis(S)).toHaveLength(5);
    S.fiAnzahl = 1;
    expect(rechnen(S).verteiler[0].meldungen.map((m) => m.text).join()).toContain('Nur 1 FI');
    expect(projektLesen(structuredClone(S))).toEqual(S);
  });
});

describe('Selektivität', () => {
  function zweiGeschosse() {
    const S = leeresProjekt();
    raumAnlegen(S, 1, [0, 0, 6, 5]);
    const og = geschossAnlegen(S, 1, 'oben', 'alles').id, w = (g: number) => S.walls.find((x) => x.g === g)!.id;
    for (const [g, t, s] of [[1, 'board', 1], [1, 'socket', 3], [og, 'sub', 1], [og, 'socket', 3]] as const) S.devs.push({ id: ++S.n, t, w: w(g), s, d: 1, h: 1 });
    offeneAnschliessen(S, G);
    return S;
  }
  const texte = (S: Projekt) => selektivitaet(S, rechnen(S), R).map((m) => `${m.stufe}: ${m.text}`).join('\n');
  it('zeigt die Kette auch ohne Hausanschluss und sagt, was fehlt', () => {
    const S = zweiGeschosse();
    expect(texte(S)).toContain('pruefen: Hausanschluss');
    expect(texte(S)).toMatch(/ok: Selektivität: .*Vorsicherung/);
    S.anschluss = { ph: 3, In: 63, sls: 35 };
    expect(texte(S)).not.toContain('nicht eingetragen');
    expect(texte(S)).toContain('Schutz vor dem Zähler 35 A vor größte Sicherung im Hauptverteiler');
  });
  it('verlangt vor einem Unterverteiler mit FI einen selektiven', () => {
    const S = zweiGeschosse(), zu = stromkreiseBilden(S).liste.find((k) => k.speist != null)!.wurzel, unten = stromkreiseBilden(S).liste.find((k) => k.speist == null)!.wurzel;
    S.belegung = { fis: [{ id: ++S.n, In: 63, kreise: [zu] }, { id: ++S.n, In: 40, kreise: [unten] }], leiter: {} };
    expect(texte(S)).toContain('pruefen: Unterverteiler: Der FI davor ist nicht selektiv');
    expect(rechnen(S).verteiler[0].gruppen[0].stufe).toBe('pruefen');
    S.belegung.fis[0].selektiv = true;
    expect(texte(S)).toContain('ok: Unterverteiler: Der FI davor ist selektiv');
    expect(projektLesen(structuredClone(S))).toEqual(S);
    const p = rechnen(S);
    expect(materialErmitteln(S, wegeBerechnen(S), p, R).positionen.map((x) => x.key)).toContain('fi-63-S');
    const zeile = kreiszeilen(S, p, R).find((x) => x.wurzel === zu)!;
    expect(zeile).toMatchObject({ fiStrom: null, fiTraege: true });
    expect(messungPruefen(zeile, { werte: { fiZeit: 9999 } } as any, R)).toEqual([]);
    // Für Steckdosen genügt Typ S nicht
    S.belegung.fis[0].kreise.push(unten);
    S.belegung.fis[1].kreise = [];
    expect(rechnen(S).verteiler[0].gruppen[0].meldungen.some((m) => m.stufe === 'unzulaessig' && m.text.includes('Typ S genügt'))).toBe(true);
  });
});
