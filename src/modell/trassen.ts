/** Erdkabel-Trassen auf dem Grundstück. Leitungen nehmen sie, wenn der Weg darüber kürzer oder der einzige ist. */
import type { Leuchte, Projekt, Punkt, Trasse } from './typen';
import { abstand, anStelle, type Projektion } from './geometrie';
import { naechsteWand } from './projekt';

/** So nah muss ein Ende an Wand, Leuchte oder anderer Trasse liegen */
const FANG = 0.5;
export const TIEFE = 0.8;

export type TrassenEnde = { wand: Projektion } | { leuchte: Leuchte } | { trasse: true };
/** Woran die beiden Enden hängen, null wenn frei. Leuchten zuerst, sie stehen oft nah an der Hauswand. */
export function trassenEnden(S: Projekt, t: Trasse): (TrassenEnde | null)[] {
  return ([t.a, t.b] as Punkt[]).map((p) => {
    const l = S.devs.find((d): d is Leuchte => d.t === 'lamp' && d.g === t.g && abstand([d.x, d.y], p) < 0.3);
    if (l) return { leuchte: l };
    const n = naechsteWand(S, t.g, p);
    if (n && n.dist <= FANG) return { wand: n };
    return (S.trassen ?? []).some((x) => x !== t && x.g === t.g && (abstand(x.a, p) < 0.02 || abstand(x.b, p) < 0.02)) ? { trasse: true } : null;
  });
}
/** Fängt den Zeiger an Trassenenden, Leuchten und Wänden */
export function trasseFangen(S: Projekt, g: number, p: Punkt): Punkt {
  const nah = [...(S.trassen ?? []).filter((t) => t.g === g).flatMap((t) => [t.a, t.b]), ...S.devs.flatMap((d): Punkt[] => (d.t === 'lamp' && d.g === g ? [[d.x, d.y]] : []))].find((q) => abstand(p, q) < 0.35);
  if (nah) return [...nah];
  const n = naechsteWand(S, g, p);
  return n && n.dist < FANG - 0.05 ? anStelle(n.w, n.s) : [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10];
}
