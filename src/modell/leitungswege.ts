/**
 * Leitungswege: kürzester Weg durch die obere und untere Installationszone,
 * vereinfacht nach DIN 18015-3. Jedes Stück läuft waagerecht oder senkrecht und an Decken im rechten Winkel zur Wand.
 */
import type { Geschoss, Leitung, Leuchte, Projekt, Punkt, Punkt3, Wand } from './typen';
import { abstand, anStelle, auf, laenge, oeffnungHoehe, richtung, type Projektion } from './geometrie';
import { geschossSicht, geschossVon, hoehenlagen, steigAnschluss, steigpunkte } from './geschosse';
import { TIEFE, trassenEnden } from './trassen';
import { geraet, naechsteWand, verteiler, wand } from './projekt';
import { raumVon } from './raeume';

/** Abstand der waagerechten Zonen von Decke und Boden */
const ZONE = 0.3;
/** Kleiner Aufschlag je Wechsel zwischen den Zonen, damit Wege ruhig bleiben */
const WECHSEL = 0.05;

export interface Kante { id: string; l: number }
export interface Weg {
  /** z zählt ab dem Fußboden des untersten Geschosses */
  pts: Punkt3[];
  /** Geschoss-ID je Punkt */
  g: number[];
  /** Reine Weglänge ohne Zuschlag */
  l: number;
  kanten: Kante[];
  /** Davon im Erdreich in m; fehlt, wenn die Leitung nur im Haus läuft */
  erd?: number;
  /** Der von Hand gezogene Weg ist nicht erreichbar, gezeigt wird der kürzeste */
  ohneVia?: true;
}

interface Knoten { p: Punkt3; g: number }
/** `ecken`: Knickpunkte je Kante in beiden Richtungen, damit sie nicht schräg läuft */
interface Graph { nachbarn: Map<string, [string, number][]>; punkte: Map<string, Knoten>; ecken: Map<string, Punkt3[]> }

const abstand3 = (p: Punkt3, q: Punkt3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
const strecke = (p: Punkt3[]) => p.reduce((s, q, i) => s + (i ? abstand3(p[i - 1], q) : 0), 0);

/** Knickpunkte von p nach q: erst entlang `u`, dann quer dazu, zuletzt senkrecht */
function knicke(p: Punkt3, q: Punkt3, u: Punkt): Punkt3[] {
  const s = (q[0] - p[0]) * u[0] + (q[1] - p[1]) * u[1], r: Punkt3[] = [];
  for (const e of [[p[0] + u[0] * s, p[1] + u[1] * s, p[2]], [q[0], q[1], p[2]]] as Punkt3[]) if (abstand3(e, r.at(-1) ?? p) > 0.001 && abstand3(e, q) > 0.001) r.push(e);
  return r;
}

function graphBauen(S: Projekt): Graph {
  const nachbarn: Graph['nachbarn'] = new Map(), punkte: Graph['punkte'] = new Map(), ecken: Graph['ecken'] = new Map();
  const knoten = (k: string, p: Punkt3, g: number) => { punkte.set(k, { p, g }); if (!nachbarn.has(k)) nachbarn.set(k, []); };
  const kante = (a: string, b: string, extra = 0, u?: Punkt) => {
    const p = punkte.get(a)!.p, q = punkte.get(b)!.p, e = u ? knicke(p, q, u) : [];
    if (e.length) { ecken.set(a + '|' + b, e); ecken.set(b + '|' + a, [...e].reverse()); }
    const c = strecke([p, ...e, q]) + extra;
    nachbarn.get(a)!.push([b, c]);
    nachbarn.get(b)!.push([a, c]);
  };
  const lagen = hoehenlagen(S), steig = steigpunkte(S);
  /** Steigpunkte, die das Geschoss darunter erreichen */
  let unten = new Set<number>();
  for (const f of S.geschosse) {
    const boden = lagen.get(f.id)!;
    const erreicht = steig.flatMap((r) => { const n = steigAnschluss(S, r, f.id); return n ? [{ r, n }] : []; });
    const F = geschossSicht(S, f.id), trassen = (F.trassen ?? []).map((t) => ({ t, enden: trassenEnden(F, t) }));
    const vonHand = S.cables.flatMap((c) => c.via ?? []).flatMap((v) => { const w = F.walls.find((x) => x.id === v.w); return w ? [{ ...auf(w, anStelle(w, v.s)), s: v.s }] : []; });
    const imGarten = new Set(trassen.flatMap((x) => x.enden.flatMap((e) => (e && 'leuchte' in e ? [e.leuchte.id] : []))));
    geschossBauen(F, f, boden, [...vonHand, ...erreicht.map((x) => x.n), ...trassen.flatMap((x) => x.enden.flatMap((e) => (e && 'wand' in e ? [e.wand] : [])))], imGarten, { knoten, kante });
    for (const { t, enden } of trassen) {
      const tk = (p: Punkt) => `T${f.id}:${key(p)}`, z = boden - (t.tiefe ?? TIEFE);
      for (const [i, p] of [t.a, t.b].entries()) {
        const e = enden[i], k = tk(p);
        if (!punkte.has(k)) knoten(k, [...p, z], f.id);
        if (e && 'wand' in e) kante(k, `L${f.id}:${key(anStelle(e.wand.w, e.wand.s))}`, 0, richtung(e.wand.w));
        else if (e && 'leuchte' in e) kante(k, 'D' + e.leuchte.id, 0, richtung(t));
      }
      kante(tk(t.a), tk(t.b));
    }
    for (const { r, n } of erreicht) {
      const k = `S${r.id}:${f.id}`, q = f.id + ':' + key(anStelle(n.w, n.s));
      knoten(k + 'U', [r.x, r.y, boden + f.H - ZONE], f.id);
      knoten(k + 'L', [r.x, r.y, boden + ZONE], f.id);
      kante(k + 'U', 'U' + q, 0, richtung(n.w));
      kante(k + 'L', 'L' + q, 0, richtung(n.w));
      kante(k + 'U', k + 'L');
      const darunter = S.geschosse[S.geschosse.indexOf(f) - 1];
      if (unten.has(r.id)) kante(k + 'L', `S${r.id}:${darunter.id}U`);
    }
    unten = new Set(erreicht.map((x) => x.r.id));
  }
  return { nachbarn, punkte, ecken };
}

const key = (p: Punkt) => p[0].toFixed(2) + ',' + p[1].toFixed(2);

/** In beschädigten Dateien kann ein Gerät neben seiner Wand liegen; gerechnet wird dann mit deren Ende. */
const aufWand = (w: Wand, s: number) => Math.max(0, Math.min(laenge(w), s));

interface Bau { knoten: (k: string, p: Punkt3, g: number) => void; kante: (a: string, b: string, extra?: number, u?: Punkt) => void }

/** Wege innerhalb eines Geschosses. `S` enthält nur dieses Geschoss, `anschluesse` sind die Wandstellen der Steigpunkte. */
function geschossBauen(S: Projekt, f: Geschoss, boden: number, anschluesse: Projektion[], imGarten: Set<number>, { knoten, kante }: Bau) {
  const zO = boden + f.H - ZONE, zU = boden + ZONE, decke = boden + f.H;
  const leuchten = S.devs.flatMap((d) => {
    // Außenleuchten an einer Erdtrasse brauchen keinen Weg über die Hauswand
    if (d.t !== 'lamp' || imGarten.has(d.id)) return [];
    const n = naechsteWand(S, f.id, [d.x, d.y]), raum = raumVon(S, d), innen = d.h == null && !!raum && raum.art !== 'aussen';
    return n ? [{ d, raum: innen ? raum.id : null, fuesse: innen ? fusspunkte(S, n, [d.x, d.y]) : [n] }] : [];
  });

  for (const w of S.walls) {
    const L = laenge(w), u = richtung(w), oeffnungen = S.opens.filter((o) => o.w === w.id);
    /** Stelle auf der Wand und ob dort senkrecht gewechselt werden darf */
    const stellen: [number, boolean][] = [[0, false], [L, false]];
    const add = (s: number, senkrecht = false) => { if (s >= 0 && s <= L) stellen.push([s, senkrecht]); };
    if (L > 0.4) { add(0.15, true); add(L - 0.15, true); }
    for (const o of oeffnungen) { add(o.s - o.l / 2 - 0.15, true); add(o.s + o.l / 2 + 0.15, true); }
    for (const d of S.devs) if (d.t !== 'lamp' && d.w === w.id) add(aufWand(w, d.s));
    for (const l of leuchten) for (const n of l.fuesse) if (n.w === w) add(n.s);
    for (const n of anschluesse) if (n.w === w) add(n.s);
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
      const p = anStelle(w, s), k = f.id + ':' + key(p);
      knoten('U' + k, [...p, zO], f.id);
      knoten('L' + k, [...p, zU], f.id);
      if (senkrecht && !oeffnungen.some((o) => Math.abs(o.s - s) < o.l / 2)) kante('U' + k, 'L' + k, WECHSEL);
      if (vor && vor.k !== k) {
        const von = vor.s;
        kante('U' + vor.k, 'U' + k);
        // Unten versperren Türen und bodentiefe Fenster den Weg
        if (!oeffnungen.some((o) => oeffnungHoehe(o, f.H)[0] < ZONE && o.s - o.l / 2 < s - 0.001 && o.s + o.l / 2 > von + 0.001)) kante('L' + vor.k, 'L' + k);
      }
      vor = { s, k };
    }
  }

  for (const d of S.devs) {
    const k = 'D' + d.id;
    if (d.t === 'lamp') {
      const h = d.h == null ? decke : boden + d.h;
      knoten(k, [d.x, d.y, h], f.id);
      const l = leuchten.find((x) => x.d === d);
      for (const n of l?.fuesse ?? []) {
        const q = anStelle(n.w, n.s), P = `P${d.id}:${n.w.id}`;
        knoten(P, [...q, h], f.id);
        kante(k, P, 0, richtung(n.w));
        kante(P, 'U' + f.id + ':' + key(q));
      }
    } else {
      const w = wand(S, d.w)!, p = anStelle(w, aufWand(w, d.s));
      knoten(k, [...p, boden + d.h], f.id);
      const o = S.opens.find((x) => x.w === d.w && Math.abs(x.s - d.s) < x.l / 2), z = o && oeffnungHoehe(o, f.H);
      if (!z || d.h >= z[1]) kante(k, 'U' + f.id + ':' + key(p));
      if (!z || d.h <= z[0]) kante(k, 'L' + f.id + ':' + key(p));
    }
  }
  deckenwege(S, leuchten, kante);
}

/** Ob zwischen zwei Stellen an der Decke keine Wand steht */
const frei = (waende: Wand[], p: Punkt, q: Punkt, ausser?: Wand) => !waende.some((w) => {
  if (w === ausser) return false;
  const seite = (a: Punkt, b: Punkt, c: Punkt) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  return seite(p, q, w.a) * seite(p, q, w.b) <= 0 && seite(w.a, w.b, p) * seite(w.a, w.b, q) < 0;
});
/** Wandstellen, die eine Deckenleuchte geradeaus über die Decke erreicht; mindestens die nächste */
function fusspunkte(S: Projekt, naechste: Projektion<Wand>, p: Punkt): Projektion<Wand>[] {
  const l = S.walls.map((w) => auf(w, p)).filter((n) => n.w !== naechste.w && n.s > 0.01 && n.s < laenge(n.w) - 0.01).sort((a, b) => a.dist - b.dist).slice(0, 12);
  return [naechste, ...l.filter((n) => frei(S.walls, p, n.q, n.w)).slice(0, 3)];
}
/** Deckenleuchten eines Raums verbindet die App direkt, im rechten Winkel zu den Wänden und nie durch eine Wand */
function deckenwege(S: Projekt, leuchten: { d: Leuchte; raum: number | null; fuesse: Projektion<Wand>[] }[], kante: Bau['kante']) {
  for (const [i, a] of leuchten.entries()) {
    if (a.raum == null) continue;
    const p: Punkt = [a.d.x, a.d.y], andere = leuchten.slice(i + 1).filter((b) => b.raum === a.raum).sort((b, c) => abstand(p, [b.d.x, b.d.y]) - abstand(p, [c.d.x, c.d.y])).slice(0, 8);
    for (const b of andere) {
      const q: Punkt = [b.d.x, b.d.y], u = richtung(a.fuesse[0].w), quer: Punkt = [-u[1], u[0]];
      const ueber = [u, quer].find((r) => { const s = (q[0] - p[0]) * r[0] + (q[1] - p[1]) * r[1], e: Punkt = [p[0] + r[0] * s, p[1] + r[1] * s]; return frei(S.walls, p, e) && frei(S.walls, e, q); });
      if (ueber) kante('D' + a.d.id, 'D' + b.d.id, 0, ueber);
    }
  }
}

/** Kürzester Weg nach Dijkstra; durch fremde Geräte führt kein Weg. */
function wegSuchen({ nachbarn, punkte, ecken }: Graph, a: string, b: string): Weg | null {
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
  const start = punkte.get(a)!, pts: Punkt3[] = [start.p], g = [start.g], kanten: Kante[] = [];
  for (let i = 1; i < keys.length; i++) {
    const von = pts[pts.length - 1], ziel = punkte.get(keys[i])!, e = ecken.get(keys[i - 1] + '|' + keys[i]) ?? [];
    kanten.push({ id: [keys[i - 1], keys[i]].sort().join('|'), l: strecke([von, ...e, ziel.p]) });
    pts.push(...e, ziel.p);
    g.push(...e.map(() => ziel.g), ziel.g);
  }
  const erd = kanten.reduce((s, x) => s + (x.id.split('|').every((k) => k[0] === 'T') ? x.l : 0), 0);
  return { pts, g, l: kanten.reduce((s, x) => s + x.l, 0), kanten, ...(erd ? { erd } : {}) };
}

/** Teilstücke hintereinander; gemeinsame Punkte zählen einmal */
const verketten = (l: Weg[]): Weg => {
  const erd = l.reduce((s, t) => s + (t.erd ?? 0), 0);
  return { pts: l.flatMap((t, i) => t.pts.slice(i ? 1 : 0)), g: l.flatMap((t, i) => t.g.slice(i ? 1 : 0)), l: l.reduce((s, t) => s + t.l, 0), kanten: l.flatMap((t) => t.kanten), ...(erd ? { erd } : {}) };
};
export function wegeBerechnen(S: Projekt): Map<number, Weg | null> {
  const g = graphBauen(S);
  return new Map(S.cables.map((c) => {
    const ziele = (c.via ?? []).flatMap((v) => { const w = wand(S, v.w); return w ? [`${v.z === 'o' ? 'U' : 'L'}${w.g}:${key(anStelle(w, v.s))}`] : []; });
    const direkt = () => wegSuchen(g, 'D' + c.a, 'D' + c.b);
    if (!ziele.length) return [c.id, direkt()];
    const orte = ['D' + c.a, ...ziele, 'D' + c.b].filter((k, i, l) => k !== l[i - 1]), teile = orte.slice(1).map((k, i) => (g.punkte.has(k) ? wegSuchen(g, orte[i], k) : null));
    if (teile.every((t) => t != null)) return [c.id, verketten(teile)];
    const weg = direkt();
    return [c.id, weg && { ...weg, ohneVia: true }];
  }));
}

export const keinWegText = (S: Projekt, c: Leitung) => {
  const [a, b] = [c.a, c.b].map((id) => geschossVon(S, geraet(S, id)!));
  return a === b ? 'Kein Weg: Die Wände sind nicht verbunden. Zu einem Nebengebäude führt eine Erdtrasse.'
    : 'Kein Weg zwischen den Geschossen: Setzen Sie einen Steigpunkt an eine Stelle, an der in allen Geschossen dazwischen eine Wand steht.';
};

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
  /** Geräte-ID des Verteilers, an dem er beginnt */
  verteiler: number;
  /** Zuleitung: Geräte-ID des Unterverteilers, den sie versorgt */
  speist?: number;
  /** Vom Verteiler nach außen geordnet: Zuleitung steht immer vor dem, was sie speist */
  abschnitte: Abschnitt[];
}

export interface Stromkreise {
  liste: Stromkreis[];
  vonLeitung: Map<number, number>;
  vonGeraet: Map<number, number>;
}

/** Jede Leitung an einem Verteiler beginnt einen Stromkreis. Unterverteiler zählen erst, wenn sie direkt am Hauptverteiler hängen. */
export function stromkreiseBilden(S: Projekt): Stromkreise {
  const r: Stromkreise = { liste: [], vonLeitung: new Map(), vonGeraet: new Map() }, b = verteiler(S);
  if (!b) return r;
  const unter = new Set(S.devs.filter((d) => d.t === 'sub').map((d) => d.id));
  const beginnen = (v: number) => {
    for (const start of S.cables) {
      if ((start.a !== v && start.b !== v) || r.vonLeitung.has(start.id)) continue;
      const ziel = start.a === v ? start.b : start.a;
      const kreis: Stromkreis = { nr: r.liste.length, wurzel: start.id, verteiler: v, abschnitte: [], ...(v === b.id && unter.has(ziel) ? { speist: ziel } : {}) };
      r.liste.push(kreis);
      const folgen = (leitung: number, von: number, nach: number) => {
        r.vonLeitung.set(leitung, kreis.nr);
        r.vonGeraet.set(nach, kreis.nr);
        kreis.abschnitte.push({ leitung, von, nach });
        if (unter.has(nach)) return;
        for (const c of S.cables) if (!r.vonLeitung.has(c.id) && (c.a === nach || c.b === nach)) folgen(c.id, nach, c.a === nach ? c.b : c.a);
      };
      folgen(start.id, v, ziel);
    }
  };
  beginnen(b.id);
  for (const k of [...r.liste]) if (k.speist != null) beginnen(k.speist);
  return r;
}

/** Warum zwei Geräte nicht verbunden werden dürfen, sonst null. Unterverteiler hängen immer direkt am Hauptverteiler. */
export function verbindungVerboten(S: Projekt, a: number, b: number): string | null {
  const T: Projekt = { ...S, cables: [...S.cables, { id: -1, a, b }] }, haupt = verteiler(S)?.id;
  const falsch = 'Ein Unterverteiler braucht eine eigene Zuleitung direkt vom Hauptverteiler.';
  if (stromkreiseBilden(T).liste.some((k) => k.speist == null && k.abschnitte.some((x) => geraet(S, x.nach)?.t === 'sub'))) return falsch;
  // Auch ohne Hauptverteiler dürfen zwei Unterverteiler nicht aneinanderhängen
  const gesehen = new Set([a, b].filter((x) => x !== haupt)), offen = [...gesehen];
  if (gesehen.size < 2) return null;
  while (offen.length) {
    const x = offen.pop()!;
    for (const c of T.cables) {
      const y = c.a === x ? c.b : c.b === x ? c.a : null;
      if (y != null && y !== haupt && !gesehen.has(y)) { gesehen.add(y); offen.push(y); }
    }
  }
  return S.devs.filter((d) => d.t === 'sub' && gesehen.has(d.id)).length > 1 ? falsch : null;
}
