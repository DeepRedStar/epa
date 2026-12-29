/** Was sich zwischen zwei freigegebenen Versionen ändert. Läuft auf dem Server und nennt keine Preise. */
import type { Kundenstand } from './freigabe';

export interface Aenderung { name: string; einheit: string; alt: number; neu: number }

export function staendeVergleichen(alt: Kundenstand, neu: Kundenstand): Aenderung[] {
  const vorher = new Map(alt.positionen.map((x) => [x.key, x])), nachher = new Map(neu.positionen.map((x) => [x.key, x]));
  return [...new Set([...nachher.keys(), ...vorher.keys()])].flatMap((k) => {
    const a = vorher.get(k), n = nachher.get(k), x = (n ?? a)!, von = a?.menge ?? 0, auf = n?.menge ?? 0;
    return von === auf ? [] : [{ name: x.name, einheit: x.einheit, alt: von, neu: auf }];
  });
}
