/** Einbauhöhen von Steckdosen und Schaltern, je Projekt einstellbar. Steckdosen haben eine übliche Höhe und eine über Arbeitsflächen. */
import type { Projekt, WandGeraet } from './typen';
import { oeffnungHoehe } from './geometrie';
import { geschoss, geschossVon } from './geschosse';
import { GERAETE } from './projekt';

export type Hoehenart = 'normal' | 'arbeit' | 'schalter';
export const HOEHEN: Record<Hoehenart, { name: string; hoehe: number }> = {
  normal: { name: 'Übliche Höhe', hoehe: GERAETE.socket.hoehe },
  arbeit: { name: 'Über Arbeitsflächen', hoehe: 1.15 },
  schalter: { name: 'Schalter', hoehe: GERAETE.switch.hoehe },
};
/** Kleinste einstellbare Höhe in m; nach oben begrenzt das Geschoss */
export const TIEFSTE = 0.05;
export const hoechste = (S: Projekt, g: number) => +(geschoss(S, g)!.H - 0.1).toFixed(3);

export const hoeheVon = (S: Projekt, lage: Hoehenart) => S.hoehen?.[lage] ?? HOEHEN[lage].hoehe;
const gleich = (a: number, b: number) => Math.abs(a - b) < 0.005;

/**
 * Ändert eine Höhe im Projekt. Geplante Geräte, die auf der bisherigen Höhe sitzen, gehen mit. Von Hand gesetzte und
 * vorhandene bleiben, ebenso solche, die danach in einem Fenster oder über der Decke säßen.
 */
export function hoeheSetzen(S: Projekt, lage: Hoehenart, h: number): { mit: number; geblieben: number } {
  const alt = hoeheVon(S, lage), andere = lage === 'schalter' ? null : hoeheVon(S, lage === 'normal' ? 'arbeit' : 'normal'), typ = lage === 'schalter' ? 'switch' : 'socket';
  const eigene = { ...S.hoehen, [lage]: h };
  if (gleich(h, HOEHEN[lage].hoehe)) delete eigene[lage];
  if (Object.keys(eigene).length) S.hoehen = eigene; else delete S.hoehen;
  const r = { mit: 0, geblieben: 0 };
  // Bei zwei gleichen Höhen ist nicht zu erkennen, welche gemeint war
  if (gleich(alt, h) || (andere != null && gleich(alt, andere))) return r;
  for (const d of S.devs) {
    if (d.t !== typ || d.status || !gleich(d.h, alt)) continue;
    if (passt(S, d, h)) { d.h = h; r.mit++; } else r.geblieben++;
  }
  return r;
}

/** Ob an dieser Stelle in der Höhe `h` Wand ist */
export function passt(S: Projekt, d: WandGeraet, h: number): boolean {
  const g = geschossVon(S, d);
  return h <= hoechste(S, g) + 1e-9 && !S.opens.some((o) => {
    const [u, ob] = oeffnungHoehe(o, geschoss(S, g)!.H);
    return o.w === d.w && Math.abs(o.s - d.s) < o.l / 2 && h > u && h < ob;
  });
}
