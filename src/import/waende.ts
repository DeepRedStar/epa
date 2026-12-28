import type { Punkt } from '../modell/typen';
import { anStelle, laenge, richtung, type Strecke } from '../modell/geometrie';
import type { Linie } from './dxf';

export interface ErkannteWand extends Strecke { t?: number }
export interface ErkannteTuer { p: Punkt; l: number }

/** Lage von p relativ zur Wand: längs und quer */
const lokal = (w: Strecke, p: Punkt): Punkt => {
  const u = richtung(w), x = p[0] - w.a[0], y = p[1] - w.a[1];
  return [x * u[0] + y * u[1], -x * u[1] + y * u[0]];
};
const parallel = (v: Strecke, w: Strecke) => {
  const a = richtung(v), b = richtung(w);
  return Math.abs(a[0] * b[1] - a[1] * b[0]) < 0.02;
};

/** Verlängert oder kürzt jedes Wandende bis zur nächsten querenden Wand, höchstens 0,5 m. */
export function endenAnschliessen(ws: ErkannteWand[]) {
  const enden = ws.map((w) => {
    const neu = { a: w.a, b: w.b }, u = richtung(w);
    for (const e of ['a', 'b'] as const) {
      let beste = 0.5;
      for (const v of ws) {
        if (v === w || parallel(v, w)) continue;
        const r = richtung(v), den = u[0] * r[1] - u[1] * r[0], x = v.a[0] - w[e][0], y = v.a[1] - w[e][1];
        const s = (x * r[1] - y * r[0]) / den, p: Punkt = [w[e][0] + u[0] * s, w[e][1] + u[1] * s], k = lokal(v, p)[0];
        if (Math.abs(s) < beste && k > -0.5 && k < laenge(v) + 0.5) { beste = Math.abs(s); neu[e] = p; }
      }
    }
    return neu;
  });
  const runden = (p: Punkt): Punkt => [+p[0].toFixed(3), +p[1].toFixed(3)];
  ws.forEach((w, i) => { w.a = runden(enden[i].a); w.b = runden(enden[i].b); });
}

/** Fasst Doppellinien zu Wänden zusammen und deutet Lücken als Türen. Linien in Metern. */
export function waendeErkennen(linien: Linie[]): { waende: ErkannteWand[]; tueren: ErkannteTuer[] } {
  const g = linien.map((l): ErkannteWand => ({ a: [l[0], l[1]], b: [l[2], l[3]] }))
    .filter((w) => laenge(w) > 0.25).sort((a, b) => laenge(b) - laenge(a)).slice(0, 2500);
  // 1. Doppellinien im Abstand einer Wanddicke zur Mittellinie zusammenfassen
  const paare: ErkannteWand[] = [];
  for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
    if (!parallel(g[i], g[j])) continue;
    const A = lokal(g[i], g[j].a), B = lokal(g[i], g[j].b), d = (A[1] + B[1]) / 2, t = Math.abs(d);
    if (t < 0.05 || t > 0.5) continue;
    const lo = Math.max(0, Math.min(A[0], B[0])), hi = Math.min(laenge(g[i]), Math.max(A[0], B[0]));
    if (hi - lo < 0.2) continue;
    const u = richtung(g[i]), q = (s: number): Punkt => { const p = anStelle(g[i], s); return [p[0] - (u[1] * d) / 2, p[1] + (u[0] * d) / 2]; };
    paare.push({ a: q(lo), b: q(hi), t });
  }

  // 2. Überdeckte Wände weglassen, die längsten zuerst
  let ws: ErkannteWand[] = [];
  for (const w of (paare.length ? paare : g.map((x) => ({ ...x }))).sort((a, b) => laenge(b) - laenge(a))) {
    const mitte = anStelle(w, laenge(w) / 2);
    const ueberdeckt = ws.some((v) => parallel(v, w) && [mitte, w.a, w.b].filter((p) => {
      const q = lokal(v, p);
      return Math.abs(q[1]) < 0.2 && q[0] > -0.05 && q[0] < laenge(v) + 0.05;
    }).length > 1);
    if (!ueberdeckt) ws.push(w);
  }

  // 3. Fluchtende Wände verbinden; eine türbreite Lücke wird zur Tür
  const tueren: ErkannteTuer[] = [];
  const verbinden = () => {
    for (const v of ws) for (const w of ws) {
      if (v === w || !parallel(v, w)) continue;
      const A = lokal(v, w.a), B = lokal(v, w.b);
      if (Math.abs(A[1]) > 0.05 || Math.abs(B[1]) > 0.05) continue;
      const L = laenge(v), lo = Math.min(A[0], B[0]), hi = Math.max(A[0], B[0]), luecke = Math.max(lo - L, -hi);
      if (luecke > 1.4) continue;
      if (luecke > 0.55) tueren.push({ p: anStelle(v, lo > L ? (lo + L) / 2 : hi / 2), l: luecke });
      const a = anStelle(v, Math.min(0, lo)), b = anStelle(v, Math.max(L, hi));
      v.a = a; v.b = b;
      ws = ws.filter((x) => x !== w);
      return true;
    }
    return false;
  };
  while (verbinden());

  // 4. Enden bis zur nächsten querenden Wand verlängern
  endenAnschliessen(ws);
  return { waende: ws.filter((w) => laenge(w) > 0.2), tueren };
}
