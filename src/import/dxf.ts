import type { Punkt } from '../modell/typen';

/** x0, y0, x1, y1 in Zeichnungseinheiten, y nach unten */
export type Linie = [number, number, number, number];
export type Ebenen = Record<string, Linie[]>;
/** `o`: linke obere Ecke in der Datei, y nach oben */
export interface Zeichnung { layers: Ebenen; w: number; h: number; s: number; o: Punkt }

/** Liest Linien, Polylinien, Bögen und Kreise aus einer Text-DXF. */
export function dxfLesen(text: string): Zeichnung {
  const zeilen = text.split(/\r\n|\r|\n/), g: [number, string][] = [];
  for (let i = 0; i + 1 < zeilen.length; i += 2) g.push([+zeilen[i], zeilen[i + 1].trim()]);
  let einheit = 0;
  const ebenen: Ebenen = Object.create(null);
  const add = (l: string, a: Punkt, b: Punkt) => {
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-9) (ebenen[l] ??= []).push([a[0], -a[1], b[0], -b[1]]);
  };
  for (let i = 0; i + 1 < g.length; i++) if (g[i][0] === 9 && g[i][1] === '$INSUNITS') einheit = +g[i + 1][1];
  let i = g.findIndex((x, j) => x[0] === 2 && x[1] === 'ENTITIES' && g[j - 1]?.[1] === 'SECTION');
  if (i < 0) throw Error('Kein Abschnitt ENTITIES');

  const bogen = (l: string, x: number, y: number, r: number, a: number, b: number) => {
    // Höchstens eine ganze Runde: Ein unsinniger Endwinkel ergäbe sonst Milliarden Teilstücke
    b = a + (((b - a) % 360 + 360) % 360 || 360);
    if (![x, y, r, a, b].every(Number.isFinite)) return;
    const n = Math.max(4, Math.ceil((b - a) / 15));
    let p: Punkt | undefined;
    for (let k = 0; k <= n; k++) {
      const w = ((a + ((b - a) * k) / n) * Math.PI) / 180, q: Punkt = [x + r * Math.cos(w), y + r * Math.sin(w)];
      if (p) add(l, p, q);
      p = q;
    }
  };
  const kette = (l: string, p: Punkt[], zu: boolean) => {
    for (let k = 1; k < p.length; k++) add(l, p[k - 1], p[k]);
    if (zu && p.length > 2) add(l, p[p.length - 1], p[0]);
  };

  let poly: { l: string; p: Punkt[]; zu: boolean } | null = null;
  for (i++; i < g.length;) {
    if (g[i][0] !== 0) { i++; continue; }
    const t = g[i][1];
    if (t === 'ENDSEC') break;
    const e: [number, string][] = [];
    for (i++; i < g.length && g[i][0] !== 0; i++) e.push(g[i]);
    const v = (c: number) => +(e.find((q) => q[0] === c)?.[1] ?? 0), l = e.find((q) => q[0] === 8)?.[1] || '0';
    if (t === 'LINE') add(l, [v(10), v(20)], [v(11), v(21)]);
    else if (t === 'LWPOLYLINE') {
      const p: Punkt[] = [];
      for (const q of e) if (q[0] === 10) p.push([+q[1], 0]); else if (q[0] === 20 && p.length) p[p.length - 1][1] = +q[1];
      kette(l, p, !!(v(70) & 1));
    } else if (t === 'POLYLINE') poly = { l, p: [], zu: !!(v(70) & 1) };
    else if (t === 'VERTEX' && poly) poly.p.push([v(10), v(20)]);
    else if (t === 'SEQEND' && poly) { kette(poly.l, poly.p, poly.zu); poly = null; }
    else if (t === 'ARC') bogen(l, v(10), v(20), v(40), v(50), v(51));
    else if (t === 'CIRCLE') bogen(l, v(10), v(20), v(40), 0, 360);
  }
  return packen(ebenen, einheit);
}

/** Verschiebt die Zeichnung in den Ursprung und schätzt die Einheit, wenn sie fehlt oder unplausibel ist. */
function packen(ebenen: Ebenen, einheit: number): Zeichnung {
  const alle = Object.values(ebenen).flat();
  if (!alle.length) throw Error('Keine Linien');
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const l of alle) {
    a = Math.min(a, l[0], l[2]); c = Math.max(c, l[0], l[2]);
    b = Math.min(b, l[1], l[3]); d = Math.max(d, l[1], l[3]);
  }
  for (const l of alle) {
    l[0] -= a; l[2] -= a; l[1] -= b; l[3] -= b;
    for (let k = 0; k < 4; k++) l[k] = +l[k].toFixed(3);
  }
  const w = c - a, h = d - b, m = Math.max(w, h);
  let s = ({ 1: 0.0254, 4: 0.001, 5: 0.01, 6: 1 } as Record<number, number>)[einheit] || 0;
  if (!s || m * s < 2 || m * s > 400) s = m > 2000 ? 0.001 : m > 200 ? 0.01 : 1;
  return { layers: ebenen, w, h, s, o: [a, -b] };
}
