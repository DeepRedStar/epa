import { describe, expect, it } from 'vitest';
import type { Regeln } from '../src/rechnen/regeln';
import { automatischVerteilen, kreisVerschieben, reihenZaehlen, verteilerPruefen, type VKreis } from '../src/rechnen/verteiler';

const R = {
  verteiler: {
    fiPflicht: { socket: true, lamp: false, big: true }, fiNennstroeme: [25, 40], fiMindestNennstrom: 25, maxKreiseJeFi: 3,
    mindestAnzahlFi: 2, maxUnterschiedAussenleiter: 10, teJeReihe: 12, reserveProzent: 20,
  },
} as Regeln;
const k = (id: number, Ib = 5, mehr: Partial<VKreis> = {}): VKreis => ({ id, nr: id - 1, Ib, In: 16, dreiphasig: false, arten: ['socket'], ...mehr });
const licht = (id: number) => k(id, 1, { arten: ['lamp'] });
const texte = (e: { meldungen: { text: string }[] }) => e.meldungen.map((m) => m.text).join('\n');

describe('Automatik', () => {
  it('ordnet jeden Stromkreis genau einmal zu und besteht die eigene Prüfung', () => {
    for (let n = 1; n <= 20; n++) {
      const ks = Array.from({ length: n }, (_, i) => (i % 4 === 0 ? licht(i + 1) : k(i + 1)));
      const b = automatischVerteilen(ks, R);
      expect(b.fis.flatMap((f) => f.kreise).sort((x, y) => x - y)).toEqual(ks.map((x) => x.id));
      expect(verteilerPruefen(ks, undefined, undefined, R).stufe).toBe('ok');
    }
  });
  it('verteilt Beleuchtung auf verschiedene FI', () => {
    const b = automatischVerteilen([licht(1), licht(2), k(3), k(4)], R);
    expect(b.fis.map((f) => f.kreise.filter((x) => x < 3).length)).toEqual([1, 1]);
  });
  it('gleicht die Außenleiter aus', () => {
    expect(verteilerPruefen([k(1), k(2), k(3)], undefined, undefined, R).strom).toEqual([5, 5, 5]);
  });
  it('nimmt einen größeren oder weiteren FI, wenn der Strom es verlangt', () => {
    const drei = (id: number, Ib: number) => k(id, Ib, { dreiphasig: true, arten: ['big'] });
    expect(automatischVerteilen([drei(1, 30), drei(2, 10)], R).fis.map((f) => f.In)).toEqual([40, 25]);
    expect(automatischVerteilen([drei(1, 30), drei(2, 30), drei(3, 30)], R).fis).toHaveLength(3);
  });
  it('kommt mit einem leeren Verteiler zurecht', () => {
    expect(verteilerPruefen([], undefined, undefined, R)).toMatchObject({ stufe: 'ok', te: 0, reihen: 0 });
  });
});

describe('Prüfung der Belegung', () => {
  const fi = (id: number, kreise: number[], In = 25) => ({ id, In, kreise });
  it('meldet fehlenden FI nur, wo er Pflicht ist', () => {
    const e = verteilerPruefen([k(1), licht(2)], { fis: [], leiter: {} }, undefined, R), ohne = e.gruppen.at(-1)!;
    expect(ohne.fi).toBeNull();
    expect(ohne.meldungen.map((m) => m.stufe)).toEqual(['unzulaessig', 'ok']);
  });
  it('meldet zu viele Stromkreise und zu hohen Strom', () => {
    const e = verteilerPruefen([k(1, 20), k(2, 20), k(3), k(4)], { fis: [fi(9, [1, 2, 3, 4])], leiter: { 1: 1, 2: 1 } }, undefined, R);
    expect(texte(e.gruppen[0])).toContain('40,0 A');
    expect(texte(e.gruppen[0])).toContain('erlaubt sind 3');
    expect(texte(e)).toContain('ungleich');
    expect(texte(e)).toContain('Nur 1 FI');
  });
  it('ignoriert gelöschte und doppelt eingetragene Stromkreise', () => {
    const e = verteilerPruefen([k(1)], { fis: [fi(8, [1, 77]), fi(9, [1])], leiter: {} }, undefined, R);
    expect(e.gruppen.map((g) => g.kreise.length)).toEqual([1, 0]);
  });
  it('prüft den Platz', () => {
    const ks = [k(1), k(2)]; // 2 FI + 2 Sicherungen = 10 TE, mit Reserve 12
    expect(verteilerPruefen(ks, undefined, 1, R).stufe).toBe('ok');
    expect(verteilerPruefen([...ks, k(3)], undefined, 1, R).stufe).toBe('pruefen');
    expect(verteilerPruefen([...ks, k(3), k(4), k(5)], undefined, 1, R).stufe).toBe('unzulaessig');
    expect(reihenZaehlen([4, 3, 3, 3], 12)).toBe(2);
  });
});

it('verschiebt Stromkreise an die gewünschte Stelle', () => {
  const b = { fis: [{ id: 1, In: 40, kreise: [10, 11] }, { id: 2, In: 40, kreise: [12] }], leiter: {} };
  kreisVerschieben(b, 12, 1, 11);
  expect(b.fis.map((f) => f.kreise)).toEqual([[10, 12, 11], []]);
  kreisVerschieben(b, 10, 1);
  expect(b.fis[0].kreise).toEqual([12, 11, 10]);
  kreisVerschieben(b, 11, null);
  expect(b.fis[0].kreise).toEqual([12, 10]);
});
