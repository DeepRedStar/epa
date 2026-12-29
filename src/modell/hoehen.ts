/** Einbauhöhen der Steckdosen: eine übliche und eine über Arbeitsflächen, je Projekt einstellbar. */
import type { Projekt, WandGeraet } from './typen';
import { oeffnungHoehe } from './geometrie';
import { geschoss, geschossVon } from './geschosse';
import { GERAETE } from './projekt';

export type Steckdosenlage = 'normal' | 'arbeit';
export const STECKDOSENLAGEN: Record<Steckdosenlage, { name: string; hoehe: number }> = {
  normal: { name: 'Übliche Höhe', hoehe: GERAETE.socket.hoehe },
  arbeit: { name: 'Über Arbeitsflächen', hoehe: 1.15 },
};
/** Kleinste einstellbare Höhe in m; nach oben begrenzt das Geschoss */
export const TIEFSTE = 0.05;
export const hoechste = (S: Projekt, g: number) => +(geschoss(S, g)!.H - 0.1).toFixed(3);

export const steckdosenHoehe = (S: Projekt, lage: Steckdosenlage) => S.steckdosen?.[lage] ?? STECKDOSENLAGEN[lage].hoehe;
const gleich = (a: number, b: number) => Math.abs(a - b) < 0.005;

/**
 * Ändert eine Höhe im Projekt. Geplante Steckdosen, die auf der bisherigen Höhe sitzen, gehen mit. Von Hand gesetzte und
 * vorhandene bleiben, ebenso solche, die danach in einem Fenster oder über der Decke säßen.
 */
export function steckdosenHoeheSetzen(S: Projekt, lage: Steckdosenlage, h: number): { mit: number; geblieben: number } {
  const alt = steckdosenHoehe(S, lage), andere = steckdosenHoehe(S, lage === 'normal' ? 'arbeit' : 'normal');
  const eigene = { ...S.steckdosen, [lage]: h };
  if (gleich(h, STECKDOSENLAGEN[lage].hoehe)) delete eigene[lage];
  if (Object.keys(eigene).length) S.steckdosen = eigene; else delete S.steckdosen;
  const r = { mit: 0, geblieben: 0 };
  // Bei zwei gleichen Höhen ist nicht zu erkennen, welche gemeint war
  if (gleich(alt, h) || gleich(alt, andere)) return r;
  for (const d of S.devs) {
    if (d.t !== 'socket' || d.status || !gleich(d.h, alt)) continue;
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
