/** Vergleicht die Zahl der Anschlüsse je Raum mit einer Ausstattungsstufe und prüft Höhen für barrierefreies Wohnen. */
import { einsaetze } from '../modell/projekt';
import { alsGeraet, netzName, nutzungVon, NUTZUNGEN } from '../modell/netz';
import { auf, dicke, richtung } from '../modell/geometrie';
import { geraetName, hatFlaeche, wand } from '../modell/projekt';
import { raumVon } from '../modell/raeume';
import type { Punkt, Netzgeraet, Projekt, Raumnutzung, WandGeraet } from '../modell/typen';
import type { Regeln } from './regeln';
import { zahlText as z } from './stromkreis';

export const AUSSTATTUNG = { socket: 'Steckdosen', lamp: 'Leuchten', daten: 'Datendosen', tv: 'Antennendosen' };
export type AusstattungsArt = keyof typeof AUSSTATTUNG;
export interface RaumAusstattung { id: number; name: string; nutzung?: Raumnutzung; zeilen: { art: AusstattungsArt; soll: number; ist: number }[]; fehlt: number }

export function ausstattungPruefen(S: Projekt, r: Regeln): RaumAusstattung[] {
  const stufe = S.ausstattung, soll = r.ausstattung?.raeume;
  if (!stufe || !soll) return [];
  const ort = new Map<number, Record<AusstattungsArt, number>>();
  const zaehlen = (id: number | undefined, art: AusstattungsArt) => { if (id == null) return; const o = ort.get(id) ?? { socket: 0, lamp: 0, daten: 0, tv: 0 }; o[art]++; ort.set(id, o); };
  for (const d of S.devs) if (d.t === 'socket' || d.t === 'lamp') for (let i = 0; i < einsaetze(d); i++) zaehlen(raumVon(S, d)?.id, d.t);
  for (const n of S.netz ?? []) if (n.k === 'daten' || n.k === 'tv') zaehlen(raumVon(S, alsGeraet(n))?.id, n.k);
  return S.labels.filter(hatFlaeche).map((l) => {
    const nutzung = nutzungVon(l), s = nutzung && soll[nutzung], ist = ort.get(l.id);
    const zeilen = s ? (Object.keys(AUSSTATTUNG) as AusstattungsArt[]).flatMap((art) => { const n = s[art]?.[stufe - 1] ?? 0; return n ? [{ art, soll: n, ist: ist?.[art] ?? 0 }] : []; }) : [];
    return { id: l.id, name: l.name, ...(nutzung ? { nutzung } : {}), zeilen, fehlt: zeilen.reduce((x, q) => x + Math.max(0, q.soll - q.ist), 0) };
  });
}
export const raumTitel = (x: RaumAusstattung) => `${x.name}${x.nutzung && NUTZUNGEN[x.nutzung] !== x.name ? ` (${NUTZUNGEN[x.nutzung]})` : ''}`;

export interface Barriere { id: number; name: string; text: string; hoehe?: number }
/** Bedienhöhen und Abstand zur Raumecke; Kühlschrank, Herd und Ähnliches sind keine Bedienstellen */
export function barrierenPruefen(S: Projekt, r: Regeln): Barriere[] {
  const b = r.ausstattung?.barrierefrei;
  if (!S.barrierefrei || !b) return [];
  const stellen: (WandGeraet | (Netzgeraet & { w: number; s: number; h: number; d: 1 | -1 }))[] = [
    ...S.devs.filter((d): d is WandGeraet => d.t === 'switch' || d.t === 'socket'),
    ...(S.netz ?? []).filter((n): n is Netzgeraet & { w: number; s: number; h: number; d: 1 | -1 } => n.w != null && (n.k === 'innenstelle' || n.k === 'sensor' || n.k === 'tueroeffner')),
  ];
  return stellen.flatMap((d): Barriere[] => {
    const w = wand(S, d.w)!, name = 't' in d ? geraetName(d) : netzName(d), r: Barriere[] = [];
    if (d.h < b.von - 1e-9 || d.h > b.bis + 1e-9) r.push({ id: d.id, name, text: `Höhe ${z(d.h, 2)} m, bedienbar von ${z(b.von, 2)} bis ${z(b.bis, 2)} m`, hoehe: Math.max(b.von, Math.min(b.bis, d.h)) });
    // Nächste Wand, die auf der Seite des Geräts anstößt; was hinter der Wand liegt, stört nicht
    const u = richtung(w), seite = (p: Punkt) => (-u[1] * (p[0] - w.a[0]) + u[0] * (p[1] - w.a[1])) * d.d;
    const ecken = S.walls.filter((v) => v !== w && v.g === w.g).flatMap((v) => [[v.a, v.b], [v.b, v.a]].flatMap(([e, fern]) => { const q = auf(w, e); return q.dist < 0.03 && seite(fern) > 0.1 ? [Math.abs(q.s - d.s) - dicke(v) / 2] : []; }));
    const ecke = Math.min(...ecken);
    if (ecke < b.ecke - 1e-9) r.push({ id: d.id, name, text: `${z(Math.max(0, ecke), 2)} m bis zur Raumecke, nötig sind ${z(b.ecke, 2)} m` });
    return r;
  });
}
