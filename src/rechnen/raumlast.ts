/** Höchste gleichzeitige Leistung je Raum: Vorschlag aus den Geräten, oder der eingetragene Höchstwert. */
import type { Beschriftung, Geraet, Projekt } from '../modell/typen';
import { anStelle, dicke, richtung } from '../modell/geometrie';
import { geschossVon } from '../modell/geschosse';
import { hatFlaeche, imRaum, istVerteiler, wand } from '../modell/projekt';
import type { Regeln } from './regeln';

export interface Raumlast {
  raum: Beschriftung;
  /** Summe aller Geräte im Raum in W, zugleich der Vorschlag */
  summe: number;
  /** Damit wird gerechnet, in W */
  max: number;
}

/** Raum, in dem ein Gerät sitzt. Wandgeräte gehören zu dem Raum, in den sie zeigen. */
export function raumVon(S: Projekt, d: Geraet): Beschriftung | undefined {
  const g = geschossVon(S, d);
  let x: number, y: number;
  if (d.t === 'lamp') ({ x, y } = d);
  else {
    const w = wand(S, d.w)!, p = anStelle(w, d.s), u = richtung(w);
    // Ein Stück vor der Wand, damit auch dicke Wände richtig zugeordnet werden
    const vor = d.d * (dicke(w) / 2 + 0.05);
    [x, y] = [p[0] - u[1] * vor, p[1] + u[0] * vor];
  }
  return S.labels.find((l) => l.g === g && imRaum(l, [x, y]));
}

/** Leistung eines Geräts in W, ohne Angabe die Annahme der Regeldatei */
export const geraetLeistung = (d: Geraet, r: Regeln) => (istVerteiler(d) || d.t === 'switch' ? 0 : d.p ?? r.annahmeLeistung[d.t as 'socket' | 'lamp' | 'big']);

export function raumlasten(S: Projekt, r: Regeln): Map<number, Raumlast> {
  const lasten = new Map<number, Raumlast>(S.labels.filter(hatFlaeche).map((raum) => [raum.id, { raum, summe: 0, max: 0 }]));
  for (const d of S.devs) {
    const l = lasten.get(raumVon(S, d)?.id ?? -1);
    if (l) l.summe += geraetLeistung(d, r);
  }
  for (const l of lasten.values()) l.max = l.raum.max ?? l.summe;
  return lasten;
}

/**
 * Faktor auf die Geräte eines Raums in einem Stromkreis. Ist der Höchstwert kleiner als die Summe, kann er trotzdem
 * ganz an diesem Stromkreis anfallen. Ist er größer, wachsen alle Geräte des Raums im gleichen Verhältnis.
 */
export function raumFaktor(l: Raumlast, imKreis: number) {
  if (!l.summe || !imKreis) return 1;
  return l.max > l.summe ? l.max / l.summe : Math.min(1, l.max / imKreis);
}
