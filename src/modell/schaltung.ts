/** Schaltgruppen: Bezeichnungen, Zusammenstellen und welche Leiter dadurch in jeder Leitung liegen. */
import { antriebVon, motorVon } from './grossgeraete';
import type { Geraet, Projekt, Schaltgruppe, SchaltungsArt } from './typen';
import type { Stromkreis, Weg } from './leitungswege';
import { hatFlaeche, geraet, istVerteiler, neueId } from './projekt';
import { raumVon } from './raeume';

export const SCHALTUNGEN: Record<SchaltungsArt, { name: string; stellen: string }> = {
  aus: { name: 'Ausschaltung', stellen: 'eine Bedienstelle' },
  wechsel: { name: 'Wechselschaltung', stellen: 'zwei Bedienstellen' },
  kreuz: { name: 'Kreuzschaltung', stellen: 'ab drei Bedienstellen' },
  stromstoss: { name: 'Stromstoßschaltung', stellen: 'beliebig viele Taster' },
  treppe: { name: 'Treppenlicht', stellen: 'beliebig viele Taster' },
  uhr: { name: 'Zeitschaltung', stellen: 'auch ganz ohne Taster' },
  jalousie: { name: 'Auf und Ab, verriegelt', stellen: 'eine Bedienstelle' },
};
/** Nachlaufzeit in Minuten ohne eigene Angabe */
export const NACHLAUF = 3;
export const STEUERUNG_BUS = 'bus';
export const STEUERUNG: Record<NonNullable<Schaltgruppe['steuerung']>, string> = { bus: 'Bus', funk: 'Funk' };
/** Bustaster und Funktaster brauchen keine Leitung aus dem Stromkreis */
export const ohneNetz = (S: Projekt, d: Geraet) => { const l = d.t === 'switch' ? S.gruppen.filter((g) => g.stellen.includes(d.id)) : []; return l.length > 0 && l.every((g) => g.steuerung); };
export const mitTaster = (a: SchaltungsArt) => a === 'stromstoss' || a === 'treppe' || a === 'uhr';
/** Geschaltet wird im Verteiler, nicht an der Bedienstelle */
export const imVerteiler = (g: Schaltgruppe) => !!g.steuerung || (mitTaster(g.art) && !g.dose);
/** Bewegungsmelder schalten nebeneinander: Jeder kann allein einschalten */
export const nurMelder = (g: Schaltgruppe) => g.art === 'aus' && !g.steuerung && g.stellen.length > 0 && g.stellen.every((id) => g.melder?.includes(id));
export const artVorschlag = (n: number): SchaltungsArt => (n < 2 ? 'aus' : n === 2 ? 'wechsel' : 'kreuz');

/** Kennbuchstabe einer Schaltgruppe im Plan: a bis z, dann aa, ab … */
export const kennung = (S: Projekt, g: Schaltgruppe) => {
  let s = '';
  for (let i = S.gruppen.indexOf(g) + 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(97 + ((i - 1) % 26)) + s;
  return s;
};
export const gruppenVon = (S: Projekt, id: number) => S.gruppen.filter((g) => g.stellen.includes(id) || g.lasten.includes(id));

export type SchalterArt = 'aus' | 'serie' | 'wechsel' | 'doppelwechsel' | 'kreuz' | 'taster' | 'doppeltaster' | 'jalousie' | 'bustaster' | 'funktaster' | 'dimmer' | 'melder' | 'busmelder';
export const SCHALTER: Record<SchalterArt, string> = {
  aus: 'Ausschalter', serie: 'Serienschalter', wechsel: 'Wechselschalter', doppelwechsel: 'Doppelwechselschalter',
  kreuz: 'Kreuzschalter', taster: 'Taster', doppeltaster: 'Doppeltaster', jalousie: 'Jalousieschalter, verriegelt', bustaster: 'Bustaster', funktaster: 'Funktaster',
  dimmer: 'Dimmer, auch für Wechselschaltung', melder: 'Bewegungsmelder', busmelder: 'Bewegungsmelder für Bus oder Funk',
};
const einzelArt = (g: Schaltgruppe, id: number): Exclude<SchalterArt, 'serie' | 'doppelwechsel' | 'doppeltaster'> => {
  if (g.melder?.includes(id)) return g.steuerung ? 'busmelder' : 'melder';
  if (g.steuerung) return g.steuerung === 'bus' ? 'bustaster' : 'funktaster';
  if (g.art === 'jalousie') return 'jalousie';
  if (mitTaster(g.art) || (g.dose && g.dimmen)) return 'taster';
  if (g.dimmen && g.stellen[0] === id) return 'dimmer';
  if (g.art === 'aus') return 'aus';
  const i = g.stellen.indexOf(id);
  return i > 0 && i < g.stellen.length - 1 ? 'kreuz' : 'wechsel';
};
/** Welcher Schalter eingebaut wird. Null: keiner Schaltung zugeordnet. `unpassend`: ein einzelnes Gerät kann das nicht. */
export function schalterArt(S: Projekt, id: number): { art: SchalterArt; unpassend?: boolean } | null {
  const l = S.gruppen.filter((g) => g.stellen.includes(id)).map((g) => einzelArt(g, id));
  if (!l.length) return null;
  if (l.length === 1) return { art: l[0] };
  // Ein Tastsensor bedient mehrere Schaltungen, Antriebe brauchen ihren eigenen Schalter
  if (l.every((x) => x === l[0]) && (l[0] === 'bustaster' || l[0] === 'funktaster')) return { art: l[0] };
  if (l.some((x) => ['bustaster', 'funktaster', 'jalousie', 'dimmer', 'melder', 'busmelder'].includes(x))) return { art: l[0], unpassend: true };
  const taster = l.filter((x) => x === 'taster').length, unpassend = l.length > 2 || l.includes('kreuz') || (taster > 0 && taster < l.length);
  return { art: unpassend ? l[0] : taster ? 'doppeltaster' : l.includes('wechsel') ? 'doppelwechsel' : 'serie', ...(unpassend ? { unpassend } : {}) };
}

/** Nimmt ein Gerät in die Gruppe auf oder heraus. Eine Last gehört immer nur zu einer Gruppe. */
export function mitgliedUmschalten(S: Projekt, g: Schaltgruppe, d: Geraet) {
  const k = d.t === 'switch' ? 'stellen' : 'lasten', drin = g[k].includes(d.id);
  if (k === 'lasten') for (const x of S.gruppen) { x.lasten = x.lasten.filter((id) => id !== d.id); halbEntfernen(x, d.id); }
  if (drin) g[k] = g[k].filter((id) => id !== d.id);
  else g[k].push(d.id);
  if (antriebVon(d) && g.lasten.every((id) => antriebVon(geraet(S, id)))) g.art = 'jalousie';
  if (k === 'stellen' && drin) melderSetzen(g, d.id, false);
  if (k === 'stellen') artAnpassen(g);
}
/** Art nach Anzahl und Sorte der Bedienstellen: Neben einem Bewegungsmelder hilft nur ein Zeitschalter mit Tastern */
export function artAnpassen(g: Schaltgruppe) {
  if (mitTaster(g.art) || g.art === 'jalousie') return;
  if (g.dose) { g.art = g.stellen.length > 1 ? 'stromstoss' : 'aus'; return; }
  g.art = !g.melder?.length ? artVorschlag(g.stellen.length) : g.stellen.every((id) => g.melder!.includes(id)) ? 'aus' : 'treppe';
}
export function melderSetzen(g: Schaltgruppe, id: number, an: boolean) {
  g.melder = (g.melder ?? []).filter((x) => x !== id);
  if (an) g.melder.push(id);
  if (!g.melder.length) delete g.melder;
}
export function halbEntfernen(g: Schaltgruppe, id: number) {
  g.halb = g.halb?.filter((x) => x !== id);
  if (!g.halb?.length) delete g.halb;
}
export const istSchaltbar = (d: Geraet) => d.t === 'switch' || d.t === 'lamp' || d.t === 'socket' || !!antriebVon(d);

/** Je Raum eine Schaltung aus noch freien Schaltern und Leuchten. Gibt die Anzahl zurück. */
export function schaltungenVorschlagen(S: Projekt): number {
  const frei = (t: 'switch' | 'lamp') => S.devs.filter((d) => d.t === t && !gruppenVon(S, d.id).length).map((d) => ({ id: d.id, raum: raumVon(S, d) }));
  const schalter = frei('switch'), leuchten = frei('lamp');
  let n = 0;
  for (const raum of S.labels.filter(hatFlaeche)) {
    const stellen = schalter.filter((x) => x.raum === raum).map((x) => x.id), lasten = leuchten.filter((x) => x.raum === raum).map((x) => x.id);
    if (!stellen.length || !lasten.length) continue;
    S.gruppen.push({ id: neueId(S), art: artVorschlag(stellen.length), stellen, lasten });
    n++;
  }
  return n;
}

/** Entfernt gelöschte Geräte aus den Gruppen und leere Gruppen ganz */
export function gruppenAufraeumen(S: Projekt) {
  const da = new Map(S.devs.map((d) => [d.id, d]));
  for (const g of S.gruppen) {
    g.stellen = g.stellen.filter((id) => da.get(id)?.t === 'switch');
    g.lasten = g.lasten.filter((id) => ['lamp', 'socket'].includes(da.get(id)?.t ?? '') || !!antriebVon(da.get(id)));
    for (const id of g.melder ?? []) if (!g.stellen.includes(id)) melderSetzen(g, id, false);
    for (const id of g.halb ?? []) if (!g.lasten.includes(id)) halbEntfernen(g, id);
  }
  S.gruppen = S.gruppen.filter((g) => g.stellen.length || g.lasten.length);
}

/* Leiter je Leitung */

export interface Adern {
  /** Benötigte Leiter mit Namen */
  leiter: string[];
  /** Adernzahl der Leitungen, die dafür verlegt werden; meist eine */
  verlegt: number[];
}

/** Mitglieder einer Gruppe, die an diesem Stromkreis hängen */
const imKreis = (S: Projekt, k: Stromkreis) => {
  const da = new Set(k.abschnitte.map((a) => a.nach));
  return S.gruppen.map((g) => ({ g, stellen: g.stellen.filter((x) => da.has(x)), lasten: g.lasten.filter((x) => da.has(x)) }));
};

/** Welcher Leiter an welchen Geräten gebraucht wird, ohne Schutzleiter */
export function leiterBedarf(S: Projekt, k: Stromkreis): [string, number[]][] {
  const V = k.verteiler, geraete = k.abschnitte.map((a) => geraet(S, a.nach)!), gruppen = imKreis(S, k).filter((x) => x.g.steuerung || x.g.art === 'uhr' ? x.lasten.length : x.stellen.length), selbst = gruppen.filter((x) => !x.g.steuerung);
  const geschaltet = new Set(gruppen.flatMap(({ g, lasten }) => lasten.filter((id) => !g.halb?.includes(id)))), folgende = new Set(selbst.flatMap(({ g, stellen }) => (mitTaster(g.art) || nurMelder(g) ? [] : stellen.slice(1))));
  const erste = new Set(selbst.flatMap(({ g, stellen }) => (mitTaster(g.art) || nurMelder(g) ? stellen : stellen.slice(0, 1))));
  // Mit dem Anlasser im Verteiler führen beide Enden jeder Wicklung zum Motor
  const sender = new Set(geraete.filter((d) => ohneNetz(S, d)).map((d) => d.id));
  const sechs = new Set(geraete.filter((d) => d.ph === 3 && motorVon(d)?.start === 'sternv').map((d) => d.id));
  const zwei = geraete.filter((d) => d.ph === 2).map((d) => d.id), melder = new Set(gruppen.flatMap(({ g, stellen }) => (g.steuerung ? [] : [...(g.melder ?? []), ...(g.dose ? stellen.slice(0, 1) : [])])));
  const drei = geraete.filter((d) => (d.ph === 3 && !sechs.has(d.id)) || istVerteiler(d)).map((d) => d.id), leiter: [string, number[]][] = [];
  const braucht = (name: string, ids: number[]) => { if (ids.length) leiter.push([name, ids]); };
  braucht(drei.length || zwei.length ? 'L1' : 'L', [V, ...geraete.filter((d) => d.t !== 'dose' && !sechs.has(d.id) && !sender.has(d.id) && !geschaltet.has(d.id) && (d.t !== 'switch' || erste.has(d.id) || !folgende.has(d.id))).map((d) => d.id)]);
  if (drei.length || zwei.length) braucht('L2', [V, ...drei, ...zwei]);
  if (drei.length) braucht('L3', [V, ...drei]);
  for (const { g, stellen, lasten } of gruppen) {
    const n = kennung(S, g);
    if (g.art === 'jalousie') for (const r of ['auf', 'ab']) braucht(`${r} ${n}`, lasten.length ? [...(g.steuerung ? [V] : stellen), ...lasten] : []);
    else if (g.steuerung) braucht(`geschaltet ${n}`, [V, ...lasten]);
    else if (mitTaster(g.art)) {
      // Aktor in der Dose: Alle Taster führen zur ersten Bedienstelle, dort wird geschaltet
      const ort = g.dose ? stellen[0] : V;
      braucht(`Taster ${n}`, stellen.length > (g.dose ? 1 : 0) ? [...new Set([ort, ...stellen])] : []);
      braucht(`geschaltet ${n}`, lasten.length ? [ort, ...lasten] : []);
    } else if (nurMelder(g)) braucht(`geschaltet ${n}`, lasten.length ? [...stellen, ...lasten] : []);
    else {
      stellen.slice(1).forEach((x, i) => { for (const j of [1, 2]) braucht(`korrespondierend ${n}${i * 2 + j}`, [stellen[i], x]); });
      braucht(`geschaltet ${n}`, lasten.length ? [stellen.at(-1)!, ...lasten] : []);
    }
  }
  const mehrere = sechs.size > 1;
  [...sechs].forEach((id, i) => { for (const l of ['U1', 'V1', 'W1', 'U2', 'V2', 'W2']) braucht(mehrere ? `${l} Motor ${i + 1}` : l, [V, id]); });
  braucht('N', [V, ...geraete.filter((d) => d.t !== 'dose' && !sechs.has(d.id) && (d.t !== 'switch' || melder.has(d.id) || (S.nSchalter && !sender.has(d.id)))).map((d) => d.id)]);
  return leiter;
}

/**
 * Ein Leiter liegt in jeder Leitung, auf deren beiden Seiten er gebraucht wird. Weil ein Stromkreis ein Baum ist,
 * genügt es, je Leitung die Anschlussstellen dahinter zu zählen.
 */
export function adernErmitteln(S: Projekt, k: Stromkreis): string[][] {
  const V = k.verteiler, leiter = leiterBedarf(S, k);

  const stelle = new Map(k.abschnitte.map((a, i) => [a.nach, i])), r = k.abschnitte.map((): string[] => []);
  for (const [name, ids] of leiter) {
    const dahinter = r.map(() => 0), alle = new Set(ids);
    for (const id of alle) if (id !== V) dahinter[stelle.get(id)!]++;
    // Von außen nach innen: Was eine Leitung speist, steht in der Liste immer hinter ihr
    for (let i = r.length - 1; i >= 0; i--) { const j = stelle.get(k.abschnitte[i].von); if (j != null) dahinter[j] += dahinter[i]; }
    dahinter.forEach((n, i) => { if (n && n < alle.size) r[i].push(name); });
  }
  for (const l of r) l.push('PE');
  return r;
}

/** Handelsübliche Mantelleitungen: 3, 4, 5 und bis 2,5 mm² auch 7 Adern. Reicht eine nicht, werden es mehrere. */
export function verlegteAdern(n: number, A: number): number[] {
  const max = A <= 2.5 ? 7 : 5, r: number[] = [];
  // Jede weitere Leitung braucht einen eigenen Schutzleiter
  for (let rest = n; ; rest = rest - max + 1) {
    r.push([3, 4, 5, 7].find((x) => x >= Math.min(rest, max))!);
    if (rest <= max) return r;
  }
}

export interface Umweg {
  /** Zusätzliche Länge, umgerechnet auf Hin- und Rückleiter gemeinsam */
  l: number;
  /** Leitungen, die den Strom nur für den Schalter tragen, als Stelle im Stromkreis */
  ueber: number[];
}

/** Der Außenleiter läuft über die Schalter zur Last. Liegen sie nicht am direkten Weg, wird er länger als der Neutralleiter. */
export function umwege(S: Projekt, k: Stromkreis, wege: Map<number, Weg | null>): Map<number, Umweg> {
  const stelle = new Map(k.abschnitte.map((a, i) => [a.nach, i])), r = new Map<number, Umweg>();
  const zurWurzel = (id: number) => { const l: number[] = []; for (let i = stelle.get(id); i != null; i = stelle.get(k.abschnitte[i].von)) l.push(i); return l; };
  const strecke = (a: number, b: number) => { const A = zurWurzel(a), B = zurWurzel(b); return [...A.filter((i) => !B.includes(i)), ...B.filter((i) => !A.includes(i))]; };
  const lang = (l: number[]) => l.reduce((s, i) => s + (wege.get(k.abschnitte[i].leitung)?.l ?? 0), 0);
  for (const { g, stellen, lasten } of imKreis(S, k)) {
    if (imVerteiler(g) || !stellen.length) continue;
    for (const x of lasten) {
      // Von mehreren Bewegungsmeldern zählt der mit dem längsten Weg
      const direkt = zurWurzel(x), hin = (nurMelder(g) ? stellen.map((s) => [s]) : g.dose ? [stellen.slice(0, 1)] : [stellen]).map((st) => { const orte = [k.verteiler, ...st, x]; return orte.slice(1).flatMap((o, i) => strecke(orte[i], o)); }).sort((a, b) => lang(b) - lang(a))[0];
      const l = (lang(hin) - lang(direkt)) / 2, ueber = [...new Set(hin)].filter((i) => !direkt.includes(i));
      if (l > 1e-9) r.set(x, { l, ueber });
    }
  }
  return r;
}
