import type { Kanal, Beschriftung, Einbau, Netzgeraet, Netzleitung, Geraet, GeraetTyp, Projekt, Punkt, Rechteck, Trasse, Wand } from './typen';
import { gruppenAufraeumen } from './schaltung';
import { anStelle, auf, imVieleck, laenge, richtung, WANDDICKE } from './geometrie';

/** Bezeichnung und übliche Einbauhöhe je Geräteart */
export const GERAETE: Record<GeraetTyp, { name: string; hoehe: number }> = {
  socket: { name: 'Steckdose', hoehe: 0.3 },
  switch: { name: 'Schalter', hoehe: 1.05 },
  lamp: { name: 'Leuchte', hoehe: 0 },
  big: { name: 'Großverbraucher', hoehe: 0.3 },
  board: { name: 'Verteiler', hoehe: 1.4 },
  sub: { name: 'Unterverteiler', hoehe: 1.4 },
  dose: { name: 'Abzweigdose', hoehe: 0 },
};

export const istGeraetTyp = (t: string): t is GeraetTyp => Object.hasOwn(GERAETE, t);
export const geraetName = (d: Geraet) => d.name || (einsaetze(d) > 1 ? `Steckdose ${einsaetze(d)}-fach` : GERAETE[d.t].name);
/** Steckdosen nebeneinander in einem Rahmen, bei allem anderen eins */
export const einsaetze = (d: Geraet) => (d.t === 'socket' ? d.fach ?? 1 : 1);

export const leeresProjekt = (name = 'Neues Projekt'): Projekt => ({
  name, geschosse: [{ id: 1, name: 'Erdgeschoss', H: 2.5, decke: 0.3 }], steig: [], waste: 10, n: 1, walls: [], opens: [], devs: [], cables: [], labels: [], gruppen: [],
});

export function beispielProjekt(): Projekt {
  const waende: [number, number, number, number, number][] = [
    [1, 0, 0, 8, 0], [2, 8, 0, 8, 6], [3, 8, 6, 0, 6], [4, 0, 6, 0, 0], [5, 4.6, 0, 4.6, 6], [6, 4.6, 3, 8, 3],
  ];
  return {
    name: 'Beispielwohnung', geschosse: [{ id: 60, name: 'Erdgeschoss', H: 2.5, decke: 0.3 }], steig: [], waste: 10, n: 100,
    walls: waende.map(([id, a, b, c, d]) => ({ id, g: 60, a: [a, b], b: [c, d] })),
    opens: [
      { id: 10, t: 'door', w: 5, s: 2.2, l: 0.9 }, { id: 11, t: 'door', w: 5, s: 4.2, l: 0.9 },
      { id: 12, t: 'window', w: 1, s: 2.2, l: 1.8 }, { id: 13, t: 'window', w: 1, s: 6.3, l: 1.2 },
      { id: 14, t: 'window', w: 3, s: 1.7, l: 1.4 }, { id: 15, t: 'door', w: 4, s: 2, l: 1 },
    ],
    devs: [
      { id: 20, t: 'board', w: 4, s: 3.4, d: 1, h: 1.4 }, { id: 21, t: 'socket', w: 1, s: 0.8, d: 1, h: 0.3 },
      { id: 22, t: 'socket', w: 3, s: 7, d: 1, h: 0.3 }, { id: 23, t: 'socket', w: 5, s: 0.8, d: 1, h: 0.3 },
      { id: 24, t: 'switch', w: 5, s: 3, d: 1, h: 1.05 }, { id: 25, t: 'lamp', g: 60, x: 2.3, y: 3 },
      { id: 26, t: 'big', w: 2, s: 1.5, d: 1, h: 0.3, name: 'Herd', p: 11000, ph: 3 },
      { id: 27, t: 'socket', w: 1, s: 7.4, d: 1, h: 1.15 }, { id: 28, t: 'socket', w: 2, s: 4.6, d: 1, h: 0.3 },
    ],
    cables: [
      { id: 40, a: 20, b: 21 }, { id: 41, a: 21, b: 23 }, { id: 42, a: 20, b: 24 },
      { id: 43, a: 24, b: 25 }, { id: 44, a: 20, b: 26 },
    ],
    labels: [
      { id: 50, g: 60, x: 2.3, y: 4.6, name: 'Wohnen', r: [0, 0, 4.6, 6] },
      { id: 51, g: 60, x: 6.4, y: 1.6, name: 'Küche', r: [4.6, 0, 8, 3] },
      { id: 52, g: 60, x: 6.3, y: 4.4, name: 'Schlafen', r: [4.6, 3, 8, 6] },
    ],
    gruppen: [{ id: 45, art: 'aus', stellen: [24], lasten: [25] }],
  };
}

export const neueId = (S: Projekt) => ++S.n;
export const wand = (S: Projekt, id: number) => S.walls.find((w) => w.id === id);
export const geraet = (S: Projekt, id: number) => S.devs.find((d) => d.id === id);
/** Der Hauptverteiler */
export const verteiler = (S: Projekt) => S.devs.find((d) => d.t === 'board');
export const istVerteiler = (d: Geraet) => d.t === 'board' || d.t === 'sub';

/** Legt eine Wand an; bereits vorhandene Abschnitte werden nicht doppelt angelegt. */
export function wandAnlegen(S: Projekt, g: number, a: Punkt, b: Punkt, t?: number) {
  const n = { a, b }, L = laenge(n);
  if (L < 0.2) return;
  const u = richtung(n);
  let teile: Punkt[] = [[0, L]];
  for (const w of S.walls) {
    if (w.g !== g) continue;
    const lokal = (p: Punkt) => [
      (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1],
      Math.abs(-(p[0] - a[0]) * u[1] + (p[1] - a[1]) * u[0]),
    ];
    const A = lokal(w.a), B = lokal(w.b);
    if (A[1] > 0.03 || B[1] > 0.03) continue;
    const lo = Math.min(A[0], B[0]), hi = Math.max(A[0], B[0]);
    teile = teile.flatMap(([x, y]): Punkt[] =>
      hi <= x || lo >= y ? [[x, y]] : ([[x, lo], [hi, y]] as Punkt[]).filter((q) => q[1] - q[0] > 0.05));
  }
  for (const [x, y] of teile) S.walls.push({ id: neueId(S), g, a: anStelle(n, x), b: anStelle(n, y), ...(t ? { t } : {}) });
}

export function raumAnlegen(S: Projekt, g: number, r: Rechteck, name?: string): Beschriftung {
  const [a, b, c, d] = r;
  wandAnlegen(S, g, [a, b], [c, b]);
  wandAnlegen(S, g, [c, b], [c, d]);
  wandAnlegen(S, g, [c, d], [a, d]);
  wandAnlegen(S, g, [a, d], [a, b]);
  const l: Beschriftung = {
    id: neueId(S), g, x: (a + c) / 2, y: (b + d) / 2, name: name || 'Raum ' + (S.labels.length + 1), r: [...r],
  };
  S.labels.push(l);
  return l;
}

/** Fläche im Freien, ohne Wände */
export function aussenAnlegen(S: Projekt, g: number, r: Rechteck): Beschriftung {
  const l: Beschriftung = { id: neueId(S), g, x: (r[0] + r[2]) / 2, y: (r[1] + r[3]) / 2, name: 'Garten', r: [...r], art: 'aussen' };
  S.labels.push(l);
  return l;
}

/** Räume mit bekannter Fläche; andere Beschriftungen sind nur Text */
export const hatFlaeche = (l: Beschriftung) => !!(l.r || l.p);
export const imRaum = ({ r, p }: Beschriftung, q: Punkt) => (r ? q[0] > r[0] && q[0] < r[2] && q[1] > r[1] && q[1] < r[3] : !!p && imVieleck(q, p));

export type Seite = 'r' | 'l' | 'd' | 'u';

/** Freie Plätze für einen Nachbarraum */
export function freieSeiten(S: Projekt, g: number, r: Rechteck): [Seite, Rechteck][] {
  const f = 3 + WANDDICKE;
  const plaetze: [Seite, Rechteck][] = [
    ['r', [r[2], r[1], r[2] + f, r[3]]], ['l', [r[0] - f, r[1], r[0], r[3]]],
    ['d', [r[0], r[3], r[2], r[3] + f]], ['u', [r[0], r[1] - f, r[2], r[1]]],
  ];
  return plaetze.filter(([, a]) => !S.labels.some((l) =>
    l.g === g && l.r && l.r[0] < a[2] - 0.05 && l.r[2] > a[0] + 0.05 && l.r[1] < a[3] - 0.05 && l.r[3] > a[1] + 0.05));
}

/** Entfernt verwaiste Teile und hält Geräte und Öffnungen innerhalb ihrer Wand. */
export function aufraeumen(S: Projekt) {
  S.opens = S.opens.filter((o) => wand(S, o.w));
  S.devs = S.devs.filter((d) => d.t === 'lamp' || wand(S, d.w));
  const klemmen = (x: { w: number; s: number }, rand: number) => {
    const L = laenge(wand(S, x.w)!);
    x.s = L < 2 * rand ? L / 2 : Math.max(rand, Math.min(L - rand, x.s));
  };
  for (const o of S.opens) klemmen(o, o.l / 2);
  for (const d of S.devs) if (d.t !== 'lamp') klemmen(d, 0.05);
  S.cables = S.cables.filter((c) => geraet(S, c.a) && geraet(S, c.b));
  for (const c of S.cables) if (c.via) {
    c.via = c.via.filter((v) => wand(S, v.w));
    for (const v of c.via) v.s = Math.max(0, Math.min(laenge(wand(S, v.w)!), v.s));
    if (!c.via.length) delete c.via;
  }
  gruppenAufraeumen(S);
  S.netz = S.netz?.filter((n) => n.w == null || wand(S, n.w));
  for (const n of S.netz ?? []) if (n.w != null) klemmen(n as { w: number; s: number }, 0.05);
  const da = new Set([...S.devs, ...(S.netz ?? [])].map((x) => x.id));
  S.netzleitungen = S.netzleitungen?.filter((l) => da.has(l.a) && da.has(l.b));
  for (const d of S.devs) if (d.t === 'sub' && d.einheit != null && !S.einheiten?.some((e) => e.id === d.einheit)) delete d.einheit;
  for (const d of S.devs) if (d.t === 'big' && d.vorrang != null && geraet(S, d.vorrang)?.t !== 'big') delete d.vorrang;
  if (S.schutz?.spdUv) { S.schutz.spdUv = S.schutz.spdUv.filter((id) => geraet(S, id)); if (!S.schutz.spdUv.length) delete S.schutz.spdUv; }
  // Verschwundene Orte nehmen Kanäle und Einträge zu Durchführungen mit; 0 ist der vorgeschlagene Steigpunkt
  const orte = new Set([0, ...S.steig.map((s) => s.id), ...S.walls.map((w) => w.id), ...(S.trassen ?? []).map((t) => t.id)]);
  S.kanaele = S.kanaele?.filter((k) => {
    if (k.steig != null) return orte.has(k.steig);
    const w = wand(S, k.w!);
    if (w) { k.b = Math.min(k.b!, laenge(w)); k.a = Math.max(0, k.a!); }
    return w && k.b! - k.a! > 0.1;
  });
  S.durchgaenge = S.durchgaenge?.filter((x) => orte.has(x.an) && (x.g == null || S.geschosse.some((g) => g.id === x.g)));
  if (!S.kanaele?.length) delete S.kanaele;
  if (!S.durchgaenge?.length) delete S.durchgaenge;
  if (!S.netz?.length) { delete S.netz; delete S.netzkabel; }
  if (!S.netzleitungen?.length) delete S.netzleitungen;
  if (!S.einbauten?.length) delete S.einbauten;
  if (!S.trassen?.length) delete S.trassen;
  // Der Befund bleibt, auch wenn das Teil gelöscht ist
  for (const b of S.befunde ?? []) if (b.an != null && !finden(S, b.an)) delete b.an;
}

const aufRand = (r: Rechteck, p: Punkt) => {
  const e = 0.03;
  const innen = p[0] > r[0] - e && p[0] < r[2] + e && p[1] > r[1] - e && p[1] < r[3] + e;
  return innen && (Math.abs(p[0] - r[0]) < e || Math.abs(p[0] - r[2]) < e || Math.abs(p[1] - r[1]) < e || Math.abs(p[1] - r[3]) < e);
};

export type Liste = 'walls' | 'opens' | 'devs' | 'cables' | 'labels' | 'steig' | 'einbauten' | 'trassen' | 'netz' | 'netzleitungen' | 'kanaele';
export type Treffer =
  | { k: 'walls'; o: Wand } | { k: 'opens'; o: Projekt['opens'][number] } | { k: 'devs'; o: Geraet }
  | { k: 'cables'; o: Projekt['cables'][number] } | { k: 'labels'; o: Beschriftung } | { k: 'steig'; o: Projekt['steig'][number] }
  | { k: 'einbauten'; o: Einbau } | { k: 'trassen'; o: Trasse } | { k: 'netz'; o: Netzgeraet } | { k: 'netzleitungen'; o: Netzleitung } | { k: 'kanaele'; o: Kanal };

export function finden(S: Projekt, id: number | null): Treffer | null {
  if (id == null) return null;
  for (const k of ['walls', 'opens', 'devs', 'cables', 'labels', 'steig', 'einbauten', 'trassen', 'netz', 'netzleitungen', 'kanaele'] as const) {
    const o = S[k]?.find((x) => x.id === id);
    if (o) return { k, o } as Treffer;
  }
  return null;
}

/** Löscht ein Element; bei Räumen auch die Wände, die kein Nachbarraum braucht. */
export function loeschen(S: Projekt, id: number) {
  const t = finden(S, id);
  if (!t) return;
  if (t.k === 'labels' && t.o.r && t.o.art !== 'aussen') {
    const { r, g } = t.o, andere = S.labels.filter((l) => l !== t.o && l.g === g && l.r && l.art !== 'aussen');
    S.walls = S.walls.filter((w) => {
      if (w.g !== g) return true;
      const L = laenge(w), q = [0.02, 0.25, 0.5, 0.75, 0.98].map((f) => anStelle(w, L * f));
      return !q.every((p) => aufRand(r!, p)) || q.some((p) => andere.some((l) => aufRand(l.r!, p)));
    });
  }
  (S[t.k] as { id: number }[]) = S[t.k]!.filter((x) => x.id !== id);
}

/** Verschiebt im Geschoss g alles jenseits von b in Richtung u um dl. */
export function strecken(S: Projekt, g: number, u: Punkt, b: Punkt, dl: number) {
  const mv = (p: Punkt): Punkt => ((p[0] - b[0]) * u[0] + (p[1] - b[1]) * u[1] > -0.02 ? [p[0] + u[0] * dl, p[1] + u[1] * dl] : p);
  for (const w of S.walls) if (w.g === g) { w.a = mv(w.a); w.b = mv(w.b); }
  S.walls = S.walls.filter((w) => laenge(w) > 0.05);
  for (const d of S.devs) if (d.t === 'lamp' && d.g === g) [d.x, d.y] = mv([d.x, d.y]);
  for (const n of S.netz ?? []) if (n.w == null && n.g === g) [n.x, n.y] = mv([n.x!, n.y!]);
  for (const t of S.trassen ?? []) if (t.g === g) { t.a = mv(t.a); t.b = mv(t.b); }
  for (const e of S.einbauten ?? []) {
    // Wanne und Dusche behalten ihre Größe
    const m: Punkt = [(e.r[0] + e.r[2]) / 2, (e.r[1] + e.r[3]) / 2], n = mv(m);
    if (e.g === g) e.r = [e.r[0] + n[0] - m[0], e.r[1] + n[1] - m[1], e.r[2] + n[0] - m[0], e.r[3] + n[1] - m[1]];
  }
  for (const l of S.labels) {
    if (l.g !== g) continue;
    if (l.p) l.p = l.p.map(mv);
    if (!l.r) { [l.x, l.y] = mv([l.x, l.y]); continue; }
    const [x0, y0, x1, y1] = l.r, a = mv([x0, y0]), c = mv([x1, y1]);
    const fx = (l.x - x0) / (x1 - x0), fy = (l.y - y0) / (y1 - y0);
    l.r = [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[0], c[0]), Math.max(a[1], c[1])];
    l.x = l.r[0] + fx * (l.r[2] - l.r[0]);
    l.y = l.r[1] + fy * (l.r[3] - l.r[1]);
  }
}

/** Sind zwei Geräte über Leitungen bereits verbunden? */
export function verbunden(S: Projekt, a: number, b: number) {
  const gesehen = new Set([a]), offen = [a];
  while (offen.length) {
    const x = offen.pop()!;
    for (const c of S.cables) {
      const y = c.a === x ? c.b : c.b === x ? c.a : null;
      if (y != null && !gesehen.has(y)) { gesehen.add(y); offen.push(y); }
    }
  }
  return gesehen.has(b);
}

export const naechsteWand = (S: Projekt, g: number, p: Punkt) => S.walls.filter((w) => w.g === g).map((w) => auf(w, p)).sort((a, b) => a.dist - b.dist)[0];
