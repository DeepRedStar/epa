/** Zeichenbausteine des Grundrisses in Metern, gemeinsam für Bildschirm und Ausdruck. */
import type { Geraet, Leitung, Projekt, Punkt, Rechteck } from '../modell/typen';
import type { Weg } from '../modell/leitungswege';
import { anStelle, dicke, richtung, WANDDICKE } from '../modell/geometrie';
import { geraet, wand } from '../modell/projekt';
import { esc, zahl } from './hilfen';

/** Symbolmitte eines Geräts, vor die Wand gerückt */
export function symbolOrt(S: Projekt, d: Geraet, abstand = 0.14): Punkt {
  if (d.t === 'lamp') return [d.x, d.y];
  const w = wand(S, d.w)!, u = richtung(w), p = anStelle(w, d.s), f = dicke(w) / 2 + abstand;
  return [p[0] - u[1] * d.d * f, p[1] + u[0] * d.d * f];
}

export const SYMBOLE: Record<Geraet['t'], string> = {
  socket: '<path d="M-.13 .12a.13 .13 0 0 1 .26 0M0 -.01V-.1M-.1 -.1H.1"/>',
  switch: '<circle r=".07"/><path d="M.05 .05L.17 .2L.24 .15"/>',
  lamp: '<circle r=".17"/><path d="M-.12 -.12L.12 .12M.12 -.12L-.12 .12"/>',
  big: '<path d="M-.17 -.1H.17V.18H-.17zM.03 -.06L-.05 .05H.05L-.03 .14"/>',
  board: '<path d="M-.28 -.12H.28V.12H-.28zM-.28 0H.28M-.09 -.12V0M.09 -.12V0"/>',
};

export function geraetSvg(S: Projekt, d: Geraet, farbe: string, markiert = false) {
  const [x, y] = symbolOrt(S, d);
  let a = 0;
  if (d.t !== 'lamp') { const u = richtung(wand(S, d.w)!); a = (Math.atan2(u[0] * d.d, -u[1] * d.d) * 180) / Math.PI - 90; }
  return `<g transform="translate(${x} ${y}) rotate(${a})" fill="var(--paper)" stroke="${farbe}" stroke-width=".035" stroke-linecap="round"><circle r=".25" stroke="none" fill="${markiert ? 'var(--acc)' : 'none'}" opacity=".2"/>${SYMBOLE[d.t]}</g>`;
}

/** Wände mit Türen und Fenstern */
export function waendeSvg(S: Projekt, sel: number | null = null) {
  const waende = (c: string, t: number) => S.walls.map((v) =>
    `<path d="M${v.a}L${v.b}" stroke="${sel === v.id ? 'var(--acc)' : c}" stroke-width="${dicke(v) + t}" stroke-linecap="square"/>`).join('');
  let h = waende('var(--ink)', 0.05) + waende('var(--wall)', -0.01);
  for (const o of S.opens) {
    const v = wand(S, o.w)!, u = richtung(v), a = anStelle(v, o.s - o.l / 2), b = anStelle(v, o.s + o.l / 2), c = sel === o.id ? 'var(--acc)' : 'var(--ink)';
    h += `<path d="M${a}L${b}" stroke="var(--paper)" stroke-width="${dicke(v) + 0.07}"/>`;
    h += o.t === 'door'
      ? `<path d="M${a}L${a[0] - u[1] * o.l} ${a[1] + u[0] * o.l}A${o.l} ${o.l} 0 0 0 ${b}" fill="none" stroke="${c}" stroke-width=".025"/>`
      : `<path d="M${a}L${b}" stroke="${c}" stroke-width="${dicke(v) + 0.05}"/><path d="M${a}L${b}" stroke="var(--paper)" stroke-width="${dicke(v) - 0.01}"/><path d="M${a}L${b}" stroke="${c}" stroke-width=".02"/>`;
  }
  return h;
}

const innenmass = (r: Rechteck) => `${zahl(r[2] - r[0] - WANDDICKE)} × ${zahl(r[3] - r[1] - WANDDICKE)} m`;

export const raeumeSvg = (S: Projekt, sel: number | null = null) => S.labels.map((l) =>
  `<text data-id="${l.id}" x="${l.x}" y="${l.y}" text-anchor="middle" font-size=".3" font-weight="600" fill="${sel === l.id ? 'var(--acc)' : 'var(--mute)'}">${esc(l.name)}</text>`
  + (l.r ? `<text x="${l.x}" y="${l.y + 0.32}" text-anchor="middle" font-size=".21" fill="var(--mute)" pointer-events="none">${innenmass(l.r)}</text>` : '')).join('');

/** Verlauf einer Leitung im Plan; Stromkreise leicht versetzt, damit parallele Leitungen sichtbar bleiben */
export function leitungsPunkte(S: Projekt, c: Leitung, weg: Weg | null | undefined, kreis: number | undefined): Punkt[] {
  const A = symbolOrt(S, geraet(S, c.a)!), B = symbolOrt(S, geraet(S, c.b)!), v = (((kreis ?? 0) % 4) - 1.5) * 0.045;
  return weg ? [A, ...weg.pts.slice(1, -1).map((q): Punkt => [q[0] + v, q[1] + v]), B] : [A, B];
}
