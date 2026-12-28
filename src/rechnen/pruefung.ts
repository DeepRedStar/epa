/** Verbindet das Projekt mit dem Rechenkern: Plan → Teilstücke → Ergebnis je Leitung. */
import type { KreisVorgaben, Projekt, Verlegeart } from '../modell/typen';
import type { Stromkreis, Stromkreise, Weg } from '../modell/leitungswege';
import { geraet, geraetName } from '../modell/projekt';
import type { Regeln } from './regeln';
import { kreisBerechnen, type Bedingungen, type KreisErgebnis, type TeilErgebnis, type Verbraucher } from './stromkreis';

export const STANDARD: { verlegeart: Verlegeart; temp: number; gleich: number } = { verlegeart: 'C', temp: 30, gleich: 1 };

export interface KreisPruefung extends KreisErgebnis {
  kreis: Stromkreis;
  vorgaben: KreisVorgaben;
  bedingungen: Bedingungen;
  /** Aus dem Plan ermittelte Häufung, unabhängig von der Vorgabe */
  haeufungPlan: number;
  /** Gerätearten mit eigener Leistung */
  arten: ('socket' | 'lamp' | 'big')[];
}

export interface Pruefung {
  kreise: KreisPruefung[];
  leitungen: Map<number, TeilErgebnis>;
}

/**
 * Häufung je Stromkreis: die größte Anzahl n, für die mindestens n Stromkreise
 * über mehr als `abLaenge` Meter denselben Weg nehmen.
 */
export function haeufungErmitteln(kreise: Stromkreis[], wege: Map<number, Weg | null>, abLaenge: number): number[] {
  const belegung = new Map<string, { l: number; kreise: Set<number> }>();
  for (const k of kreise) for (const a of k.abschnitte) for (const e of wege.get(a.leitung)?.kanten ?? []) {
    const b = belegung.get(e.id) ?? { l: e.l, kreise: new Set() };
    b.kreise.add(k.nr);
    belegung.set(e.id, b);
  }
  return kreise.map((k) => {
    const eigene = [...belegung.values()].filter((b) => b.kreise.has(k.nr));
    for (let n = kreise.length; n > 1; n--) {
      if (eigene.reduce((s, b) => s + (b.kreise.size >= n ? b.l : 0), 0) > abLaenge) return n;
    }
    return 1;
  });
}

export function projektPruefen(S: Projekt, wege: Map<number, Weg | null>, kreise: Stromkreise, r: Regeln): Pruefung {
  const haeufung = haeufungErmitteln(kreise.liste, wege, r.haeufungAbLaenge), leitungen: Pruefung['leitungen'] = new Map();
  const ergebnis = kreise.liste.map((kreis, i): KreisPruefung => {
    const vorgaben = S.cables.find((c) => c.id === kreis.wurzel)?.kreis ?? {};
    const index = new Map(kreis.abschnitte.map((a, j) => [a.nach, j]));
    const teile = kreis.abschnitte.map((a) => {
      const d = geraet(S, a.nach)!;
      const last: Verbraucher = { name: geraetName(d), art: d.t === 'board' ? 'switch' : d.t, p: d.p, ph: d.ph, cos: d.cos };
      return { id: a.leitung, vor: index.get(a.von) ?? null, l: wege.get(a.leitung)?.l ?? null, last };
    });
    const bedingungen: Bedingungen = {
      verlegeart: vorgaben.verlegeart ?? STANDARD.verlegeart, temp: vorgaben.temp ?? STANDARD.temp,
      haeufung: vorgaben.haeufung ?? haeufung[i], gleich: vorgaben.gleich ?? STANDARD.gleich, A: vorgaben.A, In: vorgaben.In,
    };
    const e = kreisBerechnen(teile, bedingungen, r);
    for (const t of e.teile) leitungen.set(t.id, t);
    const arten = [...new Set(teile.map((t) => t.last.art))].filter((a) => a !== 'switch');
    return { ...e, arten, kreis, vorgaben, bedingungen, haeufungPlan: haeufung[i] };
  });
  return { kreise: ergebnis, leitungen };
}
