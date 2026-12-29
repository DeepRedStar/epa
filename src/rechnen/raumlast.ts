/** Höchste gleichzeitige Leistung je Raum: Vorschlag aus den Geräten, oder der eingetragene Höchstwert. */
import type { Beschriftung, Geraet, Projekt } from '../modell/typen';
import { nurErzeuger } from '../modell/energie';
import { hatFlaeche, istVerteiler } from '../modell/projekt';
import { raumVon } from '../modell/raeume';
import { aufnahme } from './motor';
import type { Regeln } from './regeln';

export interface Raumlast {
  raum: Beschriftung;
  /** Summe aller Geräte im Raum in W, zugleich der Vorschlag */
  summe: number;
  /** Damit wird gerechnet, in W */
  max: number;
}

/** Leistung eines Geräts in W, ohne Angabe die Annahme der Regeldatei */
export const geraetLeistung = (d: Geraet, r: Regeln) => (istVerteiler(d) || d.t === 'switch' || d.t === 'dose' || nurErzeuger(d) ? 0 : aufnahme(d, r) ?? r.annahmeLeistung[d.t as 'socket' | 'lamp' | 'big']);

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
