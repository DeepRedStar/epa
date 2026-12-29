/** Zuordnung von Geräten zu Räumen. */
import type { Beschriftung, Geraet, Projekt } from './typen';
import { anStelle, dicke, richtung } from './geometrie';
import { geschossVon } from './geschosse';
import { imRaum, wand } from './projekt';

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
  // Ein großzügig gezogener Außenbereich darf das Haus überdecken
  const hier = S.labels.filter((l) => l.g === g && imRaum(l, [x, y]));
  return hier.find((l) => l.art !== 'aussen') ?? hier[0];
}
