/** Wände so, wie man im Raum davorsteht: Maße ab der Raumecke zum Anzeichnen. */
import type { Geschoss, Oeffnung, Projekt, Wand } from './typen';
import { auf, dicke, laenge, richtung } from './geometrie';
import { alsGeraet, netzName } from './netz';
import { geraetName } from './projekt';
import { raumVon } from './raeume';
import { einsaetzeIn, mitten } from './rahmen';

export interface Wandpunkt {
  id: number;
  name: string;
  art: string;
  /** Mitte ab der linken Raumecke und Höhe über dem Boden in m */
  x: number;
  h: number;
  /** Mitten der einzelnen Dosen; leer, wo keine Gerätedose sitzt */
  dosen: number[];
}
export interface Wandansicht {
  g: number;
  w: Wand;
  raum: string;
  /** Lichte Breite zwischen den Ecken und Höhe in m */
  breite: number;
  H: number;
  punkte: Wandpunkt[];
  oeffnungen: { o: Oeffnung; x0: number; x1: number }[];
  /** Rechnet eine Stelle an der Wand in den Abstand von links um */
  x: (s: number) => number;
}

/** Abschnitte einer Wandseite zwischen den Ecken, an denen andere Wände auf dieser Seite anstoßen */
function abschnitte(S: Projekt, w: Wand, d: 1 | -1): [number, number][] {
  const L = laenge(w), u = richtung(w), schnitte: [number, number][] = [];
  for (const v of S.walls) {
    if (v === w || v.g !== w.g) continue;
    for (const [e, fern] of [[v.a, v.b], [v.b, v.a]] as const) {
      const q = auf(w, e), seite = (-u[1] * (fern[0] - w.a[0]) + u[0] * (fern[1] - w.a[1])) * d;
      if (q.dist < 0.03 && seite > 0.1) schnitte.push([q.s - dicke(v) / 2, q.s + dicke(v) / 2]);
    }
    // Wände, die über die Linie hinweglaufen
    const a = auf(w, v.a), b = auf(w, v.b);
    if (a.dist > 0.03 && b.dist > 0.03 && a.d !== b.d) {
      const t = a.dist / (a.dist + b.dist), q = auf(w, [v.a[0] + (v.b[0] - v.a[0]) * t, v.a[1] + (v.b[1] - v.a[1]) * t]);
      if (q.dist < 0.03) schnitte.push([q.s - dicke(v) / 2, q.s + dicke(v) / 2]);
    }
  }
  const r: [number, number][] = [];
  let s = 0;
  for (const [a, b] of schnitte.sort((x, y) => x[0] - y[0])) { if (a - s > 0.05) r.push([s, a]); s = Math.max(s, b); }
  if (L - s > 0.05) r.push([s, L]);
  return r;
}

/** Alle Wandseiten eines Geschosses, an denen etwas sitzt, nach Räumen sortiert */
export function wandansichten(S: Projekt, f: Geschoss): Wandansicht[] {
  const einsaetze = new Map(einsaetzeIn(S).map((e) => [e.id, e]));
  const geraete = [...S.devs.flatMap((d) => (d.t === 'lamp' ? [] : [{ d, name: geraetName(d), art: d.t as string }])), ...(S.netz ?? []).flatMap((n) => { const d = alsGeraet(n); return d.t === 'lamp' ? [] : [{ d, name: netzName(n), art: 'netz' }]; })];
  const r = S.walls.filter((w) => w.g === f.id).flatMap((w) => ([1, -1] as const).flatMap((d) => {
    const hier = geraete.filter((x) => x.d.w === w.id && x.d.d === d);
    return !hier.length ? [] : abschnitte(S, w, d).flatMap(([von, bis]): Wandansicht[] => {
      const drin = hier.filter((x) => x.d.s >= von - 0.05 && x.d.s < bis + 0.05);
      if (!drin.length) return [];
      // Von der Seite d = 1 aus gesehen läuft die Wand von links nach rechts
      const x = (s: number) => (d === 1 ? s - von : bis - s);
      return [{
        g: f.id, w, raum: raumVon(S, drin[0].d)?.name ?? '', breite: bis - von, H: f.H, x,
        punkte: drin.map((p) => { const e = einsaetze.get(p.d.id); return { id: p.d.id, name: p.name, art: p.art, x: x(p.d.s), h: p.d.h, dosen: e ? mitten(e).map(x).sort((a, b) => a - b) : [] }; }).sort((a, b) => a.x - b.x || a.h - b.h),
        oeffnungen: S.opens.filter((o) => o.w === w.id && o.s + o.l / 2 > von && o.s - o.l / 2 < bis).map((o) => { const e = [x(Math.max(von, o.s - o.l / 2)), x(Math.min(bis, o.s + o.l / 2))]; return { o, x0: Math.min(...e), x1: Math.max(...e) }; }),
      }];
    });
  }));
  return r.sort((a, b) => a.raum.localeCompare(b.raum, 'de'));
}
