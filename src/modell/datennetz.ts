/** Datenleitungen aus Kupfer und Glasfaser, Datendosen und die Belegung der Patchfelder. */
import { familieVon, FAMILIEN, NETZ, netzgeraet } from './netz';
import type { Faser, Kategorie, NetzArt, Netzgeraet, Netzkabel, Netzleitung, Projekt, Schirm } from './typen';

/** Von schwach nach stark; die Reihenfolge entscheidet, welches Teil die Strecke begrenzt */
export const KATEGORIEN: Record<Kategorie, string> = { '5e': 'Cat 5e', '6': 'Cat 6', '6a': 'Cat 6A', '7': 'Cat 7', '7a': 'Cat 7A', '8': 'Cat 8' };
const RANG: Kategorie[] = ['5e', '6', '6a', '7', '7a', '8'];
export const rang = (k: Kategorie) => RANG.indexOf(k);
/** RJ45 gibt es in Cat 7 und 7A nicht */
export const DOSENKAT: Kategorie[] = ['5e', '6', '6a', '8'];
export const LEITUNGSKAT = RANG;
export const SCHIRME: Record<Schirm, string> = { utp: 'U/UTP', futp: 'F/UTP', uftp: 'U/FTP', sftp: 'S/FTP' };
export const FASERN: Record<Faser, string> = { om3: 'OM3', om4: 'OM4', os2: 'OS2' };
export const FASERZAHL = [2, 4, 8, 12, 24], PORTS = [1, 2, 3, 4], PANEL = [12, 16, 24, 48], PANEL_LWL = [6, 12, 24];
/** Vorschlag beim ersten Datenteil im Projekt, jederzeit änderbar */
export const VORGABE: Netzkabel = { kat: '7', schirm: 'sftp', dose: '6a', faser: 'os2', fasern: 4 };

/** Neues Teil im Datennetz: Doppeldose, und das Projekt bekommt Leitungsarten, falls es noch gar kein Datennetz hat */
export function datenVorgabe(S: Projekt, k: NetzArt): Pick<Netzgeraet, 'ports'> {
  if (NETZ[k].familie === 'daten' && !S.netzkabel && !S.netz?.some((n) => NETZ[n.k].familie === 'daten')) S.netzkabel = { ...VORGABE };
  return k === 'daten' ? { ports: 2 } : {};
}

type Ende = Pick<Netzleitung, 'a' | 'b'>;
const enden = (S: Projekt, l: Ende) => [l.a, l.b].map((id) => netzgeraet(S, id));
/** Beide Bauarten sind nur zwischen Verteilern und an der Glasfaserübergabe möglich */
export const mediumWaehlbar = (S: Projekt, l: Ende) => enden(S, l).every((n) => n?.k === 'patch' || n?.k === 'glas');
export const zwischenVerteilern = (S: Projekt, l: Ende) => enden(S, l).every((n) => n?.k === 'patch');
export const istLwl = (S: Projekt, l: Netzleitung) => familieVon(S, l) === 'daten' && (enden(S, l).some((n) => n?.k === 'lwl') || (l.m === 'lwl' && mediumWaehlbar(S, l)));

export interface Datenkabel {
  lwl: boolean;
  /** Bezeichnung für Liste und Material */
  typ: string;
  /** Leitungen nebeneinander: Jeder Anschluss einer Datendose braucht seine eigene */
  n: number;
  kat?: Kategorie; schirm?: Schirm; faser?: Faser; fasern?: number;
}
/** Null, wenn es keine Datenleitung ist */
export function datenkabel(S: Projekt, l: Netzleitung, erd?: unknown): Datenkabel | null {
  if (familieVon(S, l) !== 'daten') return null;
  const P = S.netzkabel, aussen = erd ? ', für Erdverlegung' : '';
  if (istLwl(S, l)) {
    const faser = l.faser ?? P?.faser, fasern = l.fasern ?? P?.fasern;
    return { lwl: true, n: 1, typ: `Glasfaserleitung${faser ? ' ' + FASERN[faser] : ''}${fasern ? `, ${fasern} Fasern` : ''}${aussen}`, ...(faser ? { faser } : {}), ...(fasern ? { fasern } : {}) };
  }
  const kat = l.kat ?? P?.kat, schirm = l.schirm ?? P?.schirm, dose = enden(S, l).find((n) => n?.k === 'daten');
  return {
    lwl: false, n: dose ? dose.ports ?? 1 : zwischenVerteilern(S, l) ? l.n ?? 1 : 1,
    typ: `${FAMILIEN.daten.leitung}${kat ? ' ' + KATEGORIEN[kat] : ''}${schirm ? ' ' + SCHIRME[schirm] : ''}${aussen}`, ...(kat ? { kat } : {}), ...(schirm ? { schirm } : {}),
  };
}

export interface Port {
  nr: number;
  leitung: number;
  /** Teil am anderen Ende */
  ziel: number;
  /** Anschluss an der Dose oder Port am anderen Patchfeld, bei Glasfaser das Faserpaar */
  teil: number;
}
export interface Belegung { kupfer: Port[]; lwl: Port[] }
/** Festgeschriebene Ports zuerst, alles andere füllt die Lücken von vorn */
export function portBelegung(S: Projekt, patch: number): Belegung {
  const r: Belegung = { kupfer: [], lwl: [] };
  for (const art of ['kupfer', 'lwl'] as const) {
    const da = new Set<number>(), l = (S.netzleitungen ?? []).filter((x) => x.a === patch || x.b === patch).flatMap((x) => {
      const k = datenkabel(S, x);
      return k && k.lwl === (art === 'lwl') ? [{ x, braucht: k.lwl ? Math.max(1, Math.ceil((k.fasern ?? 2) / 2)) : k.n, fest: x.a === patch ? x.port?.a : x.port?.b }] : [];
    });
    const frei = (ab: number, n: number) => Array.from({ length: n }, (_, i) => ab + i).every((p) => !da.has(p));
    const setzen = (q: (typeof l)[number], ab: number) => { for (let i = 0; i < q.braucht; i++) { da.add(ab + i); r[art].push({ nr: ab + i, leitung: q.x.id, ziel: q.x.a === patch ? q.x.b : q.x.a, teil: i + 1 }); } };
    const rest = l.filter((q) => { if (q.fest == null || !frei(q.fest, q.braucht)) return true; setzen(q, q.fest); return false; });
    for (const q of rest) { let p = 1; while (!frei(p, q.braucht)) p++; setzen(q, p); }
    r[art].sort((a, b) => a.nr - b.nr);
  }
  return r;
}
/** Wie viele Patchfelder ein Netzwerkverteiler braucht */
export function patchfelder(S: Projekt, n: Netzgeraet) {
  const b = portBelegung(S, n.id), hoechster = (l: Port[]) => l.at(-1)?.nr ?? 0, panel = n.panel ?? 24, panelLwl = n.panelLwl ?? 12;
  return { ...b, panel, panelLwl, felder: Math.max(n.felder ?? 0, Math.ceil(hoechster(b.kupfer) / panel)), felderLwl: Math.ceil(hoechster(b.lwl) / panelLwl) };
}
/** Portname wie auf dem Patchfeld: Bei mehreren Feldern zählt jedes von vorn */
export const portName = (nr: number, panel: number, felder: number) => (felder > 1 ? `${Math.ceil(nr / panel)}.${((nr - 1) % panel) + 1}` : String(nr));

export function portsFestschreiben(S: Projekt) {
  for (const n of S.netz ?? []) if (n.k === 'patch') {
    const b = portBelegung(S, n.id);
    for (const p of [...b.kupfer, ...b.lwl]) if (p.teil === 1) { const l = S.netzleitungen!.find((x) => x.id === p.leitung)!; l.port = { ...l.port, [l.a === n.id ? 'a' : 'b']: p.nr }; }
  }
}
