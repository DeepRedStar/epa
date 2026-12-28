import type { Oeffnung, Punkt, Wand } from './typen';

export const WANDDICKE = 0.12;

export interface Strecke { a: Punkt; b: Punkt }

export const abstand = (p: Punkt, q: Punkt) => Math.hypot(p[0] - q[0], p[1] - q[1]);
export const laenge = (w: Strecke) => abstand(w.a, w.b);
export const dicke = (w: Wand) => w.t || WANDDICKE;

/** Einheitsvektor vom Anfang zum Ende */
export function richtung(w: Strecke): Punkt {
  const l = laenge(w);
  return [(w.b[0] - w.a[0]) / l, (w.b[1] - w.a[1]) / l];
}

/** Punkt im Abstand s vom Anfang */
export function anStelle(w: Strecke, s: number): Punkt {
  const u = richtung(w);
  return [w.a[0] + u[0] * s, w.a[1] + u[1] * s];
}

export interface Projektion<W extends Strecke = Wand> { w: W; s: number; q: Punkt; dist: number; d: 1 | -1 }

/** Lotpunkt q auf der Strecke, Abstand dist und Seite d */
export function auf<W extends Strecke>(w: W, p: Punkt): Projektion<W> {
  const u = richtung(w), x = p[0] - w.a[0], y = p[1] - w.a[1];
  const s = Math.max(0, Math.min(laenge(w), x * u[0] + y * u[1])), q = anStelle(w, s);
  return { w, s, q, dist: abstand(p, q), d: -x * u[1] + y * u[0] >= 0 ? 1 : -1 };
}

/** Unter- und Oberkante einer Öffnung */
export const oeffnungHoehe = (o: Oeffnung, H: number): [number, number] =>
  o.z ? [Math.min(o.z[0], H), Math.min(o.z[1], H)] : o.t === 'door' ? [0, 2.01] : [0.9, Math.min(2.1, H - 0.35)];

/** Fläche eines Vielecks, positiv oder negativ je nach Umlaufsinn */
export const flaeche = (p: Punkt[]) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;

export function imVieleck([x, y]: Punkt, p: Punkt[]) {
  let innen = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i], b = p[j];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) innen = !innen;
  }
  return innen;
}
