/** Abdeckrahmen: Steckdosen, Schalter und Datendosen, die in einer Reihe nebeneinander sitzen. */
import type { NetzArt, Projekt } from './typen';
import { einsaetze } from './projekt';

/** Abstand der Einsätze in einem Rahmen in m */
export const MODUL = 0.071;
/** Größere Rahmen gibt es nicht */
const HOECHSTENS = 5;
const DOSEN: NetzArt[] = ['daten', 'lwl', 'telefon', 'tv', 'sensor'];

export interface Einsatz { id: number; w: number; d: 1 | -1; h: number; s: number; n: number }
/** Alles, was in einer Gerätedose mit Rahmen sitzt */
export const einsaetzeIn = (S: Projekt): Einsatz[] => [
  ...S.devs.flatMap((d) => (d.t === 'socket' || d.t === 'switch' ? [{ id: d.id, w: d.w, d: d.d, h: d.h, s: d.s, n: einsaetze(d) }] : [])),
  ...(S.netz ?? []).flatMap((n) => (n.w != null && DOSEN.includes(n.k) ? [{ id: n.id, w: n.w, d: n.d!, h: n.h!, s: n.s!, n: 1 }] : [])),
];
/** Mitten der Einsätze an der Wand */
export const mitten = (e: Pick<Einsatz, 's' | 'n'>) => Array.from({ length: e.n }, (_, i) => e.s + (i - (e.n - 1) / 2) * MODUL);

/** Fasst zusammen, was auf gleicher Höhe ohne Lücke nebeneinander sitzt */
export function rahmen(l: Einsatz[]): { ids: number[]; n: number }[] {
  const r: { ids: number[]; n: number }[] = [], sortiert = [...l].sort((a, b) => a.w - b.w || a.d - b.d || a.h - b.h || a.s - b.s);
  let vor: Einsatz | undefined;
  for (const e of sortiert) {
    const luecke = vor && vor.w === e.w && vor.d === e.d && Math.abs(vor.h - e.h) < 0.01 ? e.s - vor.s - ((vor.n + e.n) / 2) * MODUL : Infinity, da = r.at(-1);
    if (da && luecke < 0.03 && da.n + e.n <= HOECHSTENS) { da.ids.push(e.id); da.n += e.n; } else r.push({ ids: [e.id], n: e.n });
    vor = e;
  }
  return r;
}
