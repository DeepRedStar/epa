/** Woraus eine Wand besteht: bestimmt Schlitze, Art der Dosen und die voreingestellte Verlegeart. */
import type { Bauform, Projekt, Verlegeart, Wand } from './typen';
import type { Weg } from './leitungswege';
import { auf } from './geometrie';

interface Eintrag { name: string; kurz: string; schlitz: boolean; dose: 'unterputz' | 'hohlwand' | 'beton' | 'aufputz'; verlegeart: Verlegeart }
/** Ohne Angabe gilt `mauer` */
export const BAUFORMEN: Record<Bauform, Eintrag> = {
  mauer: { name: 'Mauerwerk, Leitungen unter Putz', kurz: 'Mauerwerk', schlitz: true, dose: 'unterputz', verlegeart: 'C' },
  beton: { name: 'Beton', kurz: 'Beton', schlitz: true, dose: 'beton', verlegeart: 'C' },
  hohl: { name: 'Hohlraum, zum Beispiel Trockenbau', kurz: 'Hohlraum', schlitz: false, dose: 'hohlwand', verlegeart: 'A2' },
  holz: { name: 'Holzständerwand, gedämmt', kurz: 'Holzständer', schlitz: false, dose: 'hohlwand', verlegeart: 'A2' },
  vorwand: { name: 'Vorwand, Installationsebene', kurz: 'Vorwand', schlitz: false, dose: 'hohlwand', verlegeart: 'A2' },
  auf: { name: 'Leitungen auf Putz', kurz: 'auf Putz', schlitz: false, dose: 'aufputz', verlegeart: 'C' },
};
export const bauformVon = (w?: Wand) => BAUFORMEN[w?.bauform ?? 'mauer'];

/** Ungünstigste Verlegeart entlang einer Leitung: Ein Stück in der Dämmung reicht, um die ganze Leitung schlechter zu kühlen. */
export function verlegeartEntlang(S: Projekt, weg?: Weg | null): Verlegeart {
  const waende = S.walls.filter((w) => bauformVon(w).verlegeart !== 'C');
  if (!waende.length || !weg) return 'C';
  return weg.pts.some((p, i) => {
    const q = weg.pts[i - 1];
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.05) return false;
    // Beide Enden und die Mitte, damit eine nur gekreuzte Wand nicht zählt
    return waende.some((w) => w.g === weg.g[i] && w.g === weg.g[i - 1] && [0, 0.5, 1].every((t) => auf(w, [q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t]).dist < 0.03));
  }) ? 'A2' : 'C';
}
