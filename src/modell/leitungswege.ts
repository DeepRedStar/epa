/**
 * Leitungswege: kürzester Weg durch die obere und untere Installationszone,
 * vereinfacht nach DIN 18015-3.
 */
import type { Projekt, Punkt, Punkt3 } from './typen';
import { anStelle, auf, laenge, oeffnungHoehe, richtung } from './geometrie';
import { naechsteWand, verteiler, wand } from './projekt';

/** Abstand der waagerechten Zonen von Decke und Boden */
const ZONE = 0.3;
/** Kleiner Aufschlag je Wechsel zwischen den Zonen, damit Wege ruhig bleiben */
const WECHSEL = 0.05;

export interface Kante { id: string; l: number }
export interface Weg {
  pts: Punkt3[];
  /** Reine Weglänge ohne Zuschlag */
  l: number;
  kanten: Kante[];
}

interface Graph { nachbarn: Map<string, [string, number][]>; punkte: Map<string, Punkt3> }

const abstand3 = (p: Punkt3, q: Punkt3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

function graphBauen(S: Projekt): Graph {
  const nachbarn: Graph['nachbarn'] = new Map(), punkte: Graph['punkte'] = new Map();
  const zO = S.H - ZONE, zU = ZONE;
  const knoten = (k: string, p: Punkt3) => { punkte.set(k, p); if (!nachbarn.has(k)) nachbarn.set(k, []); };
  const kante = (a: string, b: string, extra = 0) => {
    const c = abstand3(punkte.get(a)!, punkte.get(b)!) + extra;
    nachbarn.get(a)!.push([b, c]);
    nachbarn.get(b)!.push([a, c]);
  };
  const key = (p: Punkt) => p[0].toFixed(2) + ',' + p[1].toFixed(2);
  const leuchten = S.devs.flatMap((d) => {
    if (d.t !== 'lamp') return [];
    const n = naechsteWand(S, [d.x, d.y]);
    return n ? [{ d, n }] : [];
  });

  for (const w of S.walls) {
    const L = laenge(w), u = richtung(w), oeffnungen = S.opens.filter((o) => o.w === w.id);
    /** Stelle auf der Wand und ob dort senkrecht gewechselt werden darf */
    const stellen: [number, boolean][] = [[0, false], [L, false]];
    const add = (s: number, senkrecht = false) => { if (s >= 0 && s <= L) stellen.push([s, senkrecht]); };
    if (L > 0.4) { add(0.15, true); add(L - 0.15, true); }
    for (const o of oeffnungen) { add(o.s - o.l / 2 - 0.15, true); add(o.s + o.l / 2 + 0.15, true); }
    for (const d of S.devs) if (d.t !== 'lamp' && d.w === w.id) add(d.s);
    for (const l of leuchten) if (l.n.w === w) add(l.n.s);
    for (const v of S.walls) {
      if (v === w) continue;
      for (const e of [v.a, v.b]) { const q = auf(w, e); if (q.dist < 0.03) add(q.s); }
      const x = v.b[0] - v.a[0], y = v.b[1] - v.a[1], den = u[0] * y - u[1] * x;
      if (Math.abs(den) > 1e-6) {
        const ex = v.a[0] - w.a[0], ey = v.a[1] - w.a[1];
        const s = (ex * y - ey * x) / den, t = (ex * u[1] - ey * u[0]) / den;
        if (t >= 0 && t <= 1) add(s);
      }
    }
    stellen.sort((a, b) => a[0] - b[0]);
    let vor: { s: number; k: string } | null = null;
    for (const [s, senkrecht] of stellen) {
      const p = anStelle(w, s), k = key(p);
      knoten('U' + k, [...p, zO]);
      knoten('L' + k, [...p, zU]);
      if (senkrecht && !oeffnungen.some((o) => Math.abs(o.s - s) < o.l / 2)) kante('U' + k, 'L' + k, WECHSEL);
      if (vor && vor.k !== k) {
        const von = vor.s;
        kante('U' + vor.k, 'U' + k);
        // Unten versperren Türen den Weg
        if (!oeffnungen.some((o) => o.t === 'door' && o.s - o.l / 2 < s - 0.001 && o.s + o.l / 2 > von + 0.001)) kante('L' + vor.k, 'L' + k);
      }
      vor = { s, k };
    }
  }

  for (const d of S.devs) {
    const k = 'D' + d.id;
    if (d.t === 'lamp') {
      knoten(k, [d.x, d.y, S.H]);
      const l = leuchten.find((x) => x.d === d);
      if (l) {
        const q = anStelle(l.n.w, l.n.s);
        knoten('P' + d.id, [...q, S.H]);
        kante(k, 'P' + d.id);
        kante('P' + d.id, 'U' + key(q));
      }
    } else {
      const p = anStelle(wand(S, d.w)!, d.s);
      knoten(k, [...p, d.h]);
      const o = S.opens.find((x) => x.w === d.w && Math.abs(x.s - d.s) < x.l / 2), z = o && oeffnungHoehe(o, S.H);
      if (!z || d.h >= z[1]) kante(k, 'U' + key(p));
      if (!z || d.h <= z[0]) kante(k, 'L' + key(p));
    }
  }
  return { nachbarn, punkte };
}

/** Kürzester Weg nach Dijkstra; durch fremde Geräte führt kein Weg. */
function wegSuchen({ nachbarn, punkte }: Graph, a: string, b: string): Weg | null {
  const offen = new Map([[a, 0]]), beste = new Map([[a, 0]]), vor = new Map<string, string>(), fertig = new Set<string>();
  while (offen.size) {
    let k = '', c = Infinity;
    for (const [x, y] of offen) if (y < c) { c = y; k = x; }
    offen.delete(k);
    if (k === b) break;
    fertig.add(k);
    if (k[0] === 'D' && k !== a) continue;
    for (const [n, x] of nachbarn.get(k) ?? []) {
      if (!fertig.has(n) && c + x < (beste.get(n) ?? Infinity)) { beste.set(n, c + x); vor.set(n, k); offen.set(n, c + x); }
    }
  }
  if (!beste.has(b)) return null;
  const keys = [b];
  for (let k = vor.get(b); k; k = vor.get(k)) keys.unshift(k);
  const pts = keys.map((k) => punkte.get(k)!), kanten: Kante[] = [];
  for (let i = 1; i < keys.length; i++) kanten.push({ id: [keys[i - 1], keys[i]].sort().join('|'), l: abstand3(pts[i - 1], pts[i]) });
  return { pts, l: kanten.reduce((s, x) => s + x.l, 0), kanten };
}

export function wegeBerechnen(S: Projekt): Map<number, Weg | null> {
  const g = graphBauen(S);
  return new Map(S.cables.map((c) => [c.id, wegSuchen(g, 'D' + c.a, 'D' + c.b)]));
}

export interface Abschnitt {
  leitung: number;
  /** Gerät auf der Verteilerseite */
  von: number;
  /** Gerät am Ende der Leitung */
  nach: number;
}

export interface Stromkreis {
  nr: number;
  /** Erste Leitung ab Verteiler, trägt die Vorgaben */
  wurzel: number;
  /** Vom Verteiler nach außen geordnet: Zuleitung steht immer vor dem, was sie speist */
  abschnitte: Abschnitt[];
}

export interface Stromkreise {
  liste: Stromkreis[];
  vonLeitung: Map<number, number>;
  vonGeraet: Map<number, number>;
}

/** Jede Leitung am Verteiler beginnt einen Stromkreis. */
export function stromkreiseBilden(S: Projekt): Stromkreise {
  const r: Stromkreise = { liste: [], vonLeitung: new Map(), vonGeraet: new Map() }, b = verteiler(S);
  if (!b) return r;
  for (const start of S.cables) {
    if ((start.a !== b.id && start.b !== b.id) || r.vonLeitung.has(start.id)) continue;
    const kreis: Stromkreis = { nr: r.liste.length, wurzel: start.id, abschnitte: [] };
    r.liste.push(kreis);
    const folgen = (leitung: number, von: number, nach: number) => {
      r.vonLeitung.set(leitung, kreis.nr);
      r.vonGeraet.set(nach, kreis.nr);
      kreis.abschnitte.push({ leitung, von, nach });
      for (const c of S.cables) if (!r.vonLeitung.has(c.id) && (c.a === nach || c.b === nach)) folgen(c.id, nach, c.a === nach ? c.b : c.a);
    };
    folgen(start.id, b.id, start.a === b.id ? start.b : start.a);
  }
  return r;
}
