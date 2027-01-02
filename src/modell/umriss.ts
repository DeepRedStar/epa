/** Umriss aller Wände eines Geschosses, wie ihn CAD-Programme brauchen: Linien statt breiter Striche. */
import type { Projekt, Punkt, Wand } from './typen';
import { abstand, anStelle, auf, dicke, laenge, richtung } from './geometrie';
import { wand } from './projekt';

export interface Kante { w: Wand; a: Punkt; b: Punkt }
/** Vieleck mit geraden Kanten ohne Einbuchtung, je Kante ein Punkt und die Richtung nach außen */
interface Flaeche { ecken: Punkt[]; seiten: { p: Punkt; n: Punkt }[]; x0: number; x1: number; y0: number; y1: number }
const GENAU = 1e-6;

/** Rechteck entlang einer Wand von s0 bis s1 */
function rechteck(w: Wand, s0: number, s1: number, halb: number): Flaeche {
  const u = richtung(w), n: Punkt = [-u[1], u[0]], a = anStelle(w, s0), b = anStelle(w, s1), um = (p: Punkt, v: number): Punkt => [p[0] + n[0] * v, p[1] + n[1] * v];
  const ecken = [um(a, halb), um(b, halb), um(b, -halb), um(a, -halb)], aussen: Punkt[] = [n, u, [-n[0], -n[1]], [-u[0], -u[1]]];
  const xs = ecken.map((p) => p[0]), ys = ecken.map((p) => p[1]);
  return { ecken, seiten: ecken.map((p, i) => ({ p, n: aussen[i] })), x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

/** Welcher Teil der Strecke a–b in der Fläche liegt, als Anteile. Liegt sie genau auf deren Rand, entscheidet `gleich`, ob das zählt. */
function innen(a: Punkt, b: Punkt, nach: Punkt | null, F: Flaeche, gleich: boolean): [number, number] | null {
  if (Math.max(a[0], b[0]) < F.x0 - GENAU || Math.min(a[0], b[0]) > F.x1 + GENAU || Math.max(a[1], b[1]) < F.y0 - GENAU || Math.min(a[1], b[1]) > F.y1 + GENAU) return null;
  let t0 = 0, t1 = 1;
  for (const { p, n } of F.seiten) {
    const da = (a[0] - p[0]) * n[0] + (a[1] - p[1]) * n[1], db = (b[0] - p[0]) * n[0] + (b[1] - p[1]) * n[1];
    if (Math.abs(da) < GENAU && Math.abs(db) < GENAU) {
      // Zwei Flächen Rücken an Rücken haben dazwischen keine Kante, zwei auf derselben Seite nur eine
      if (nach && nach[0] * n[0] + nach[1] * n[1] > 0 && !gleich) return null;
    } else if (da > -GENAU && db > -GENAU) return null;
    else if (da > 0) t0 = Math.max(t0, da / (da - db));
    else if (db > 0) t1 = Math.min(t1, da / (da - db));
  }
  return t1 > t0 ? [t0, t1] : null;
}

/** Was von 0 bis 1 übrig bleibt */
function rest(weg: [number, number][]): [number, number][] {
  const r: [number, number][] = [];
  let t = 0;
  for (const [a, b] of weg.sort((p, q) => p[0] - q[0])) { if (a > t) r.push([t, a]); t = Math.max(t, b); }
  if (t < 1) r.push([t, 1]);
  return r;
}

/** So weit reicht eine Wand über ihr Ende hinaus: bis zur Außenkante der Wand, an die sie dort stößt. Freie Enden bleiben, wo sie sind. */
function ueberstand(w: Wand, p: Punkt, waende: Wand[]): number {
  const u = richtung(w);
  return Math.max(0, ...waende.map((v) => {
    const q = richtung(v);
    return v === w || Math.abs(u[0] * q[1] - u[1] * q[0]) < 0.1 || auf(v, p).dist > dicke(v) / 2 + 0.01 ? 0 : dicke(v) / 2;
  }));
}
/** Grundfläche jeder Wand bis in die Ecken */
export const wandflaechen = (waende: Wand[]) => waende.map((w) => rechteck(w, -ueberstand(w, w.a, waende), laenge(w) + ueberstand(w, w.b, waende), dicke(w) / 2));

/** Kanten der Wände von `S` ohne die Stücke, die in einer anderen Wand oder in einer Öffnung liegen, dazu die Laibungen. `S` darf nur ein Geschoss enthalten. */
export function wandumriss(S: Projekt): Kante[] {
  const waende = S.walls.filter((w) => laenge(w) > GENAU), flaechen = wandflaechen(waende);
  const luecken = S.opens.flatMap((o) => { const w = wand(S, o.w); return w && laenge(w) > GENAU ? [{ o, w, f: rechteck(w, o.s - o.l / 2, o.s + o.l / 2, dicke(w) / 2 + 0.03) }] : []; });
  const kanten: Kante[] = [];
  const dazu = (w: Wand, a: Punkt, b: Punkt, weg: ([number, number] | null)[]) => {
    const an = (t: number): Punkt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], l = abstand(a, b);
    for (const [s, e] of rest(weg.filter((x) => x != null))) if ((e - s) * l > 0.001) kanten.push({ w, a: an(s), b: an(e) });
  };
  waende.forEach((w, i) => flaechen[i].ecken.forEach((a, k) => {
    const b = flaechen[i].ecken[(k + 1) % 4], n = flaechen[i].seiten[k].n;
    dazu(w, a, b, [...flaechen.map((F, j) => (j === i ? null : innen(a, b, n, F, j < i))), ...luecken.map((x) => innen(a, b, null, x.f, true))]);
  }));
  for (const { o, w, f } of luecken) for (const s of [o.s - o.l / 2, o.s + o.l / 2]) {
    const u = richtung(w), p = anStelle(w, s), d = dicke(w) / 2, a: Punkt = [p[0] - u[1] * d, p[1] + u[0] * d], b: Punkt = [p[0] + u[1] * d, p[1] - u[0] * d];
    dazu(w, a, b, luecken.map((x) => (x.f === f ? null : innen(a, b, null, x.f, true))));
  }
  return kanten;
}
