/**
 * Produktlager: Schutzgeräte der Hersteller und ihre Selektivitätstabellen. Die Daten lädt jeder selbst, mitgeliefert ist nur
 * ein erfundenes Beispiel. Gelesen werden die eigene JSON-Form, BMEcat mit ETIM-Merkmalen und CSV.
 */
import type { Kennlinie, Projekt, Reihe } from './typen';

export type Produktart = 'ls' | 'sicherung' | 'sls' | 'fi';
export const PRODUKTARTEN: Record<Produktart, string> = { ls: 'Leitungsschutzschalter', sicherung: 'Schmelzsicherung', sls: 'Selektiver Hauptschalter (SLS)', fi: 'FI-Schutzschalter' };
export interface Produkt {
  /** Hersteller und Reihe wie in `Reihe` */
  h: string;
  r: string;
  art: Produktart;
  In: number;
  kennlinie?: Kennlinie;
  pole?: number;
  kA?: number;
  te?: number;
  nr?: string;
  name?: string;
}
/** Bis zu welchem Kurzschlussstrom in kA nur das hintere Gerät auslöst; `T` bis zu dessen Schaltvermögen, 0 gar nicht */
export type Grenzwert = number | 'T';
export interface Selektivtabelle {
  vorn: Reihe & { In: number[] };
  hinten: Reihe & { kennlinie?: Kennlinie };
  /** Je Nennstrom hinten eine Zeile, Spalten wie `vorn.In` */
  zeilen: { In: number; kA: (Grenzwert | null)[] }[];
  quelle: string;
}
export interface Katalog { beispiel?: true; quelle: string; produkte: Produkt[]; tabellen: Selektivtabelle[] }
export const LEER: Katalog = { quelle: '', produkte: [], tabellen: [] };

const fehler = (t: string): never => { throw Error('Katalog: ' + t); };
const text = (v: unknown, was: string, max = 120) => (typeof v === 'string' && v.trim() && v.length <= max ? v.replace(/[\u0000-\u001f]/g, ' ').trim() : fehler(`${was} fehlt oder ist zu lang`));
const zahl = (v: unknown, was: string, max = 10000) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : fehler(`${was} ist keine gültige Zahl`));
const obj = (v: unknown, was: string) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : fehler(`${was} ist beschädigt`));
const liste = (v: unknown, was: string, max: number) => (Array.isArray(v) && v.length <= max ? (v as unknown[]) : fehler(`${was}: Liste fehlt oder ist zu lang`));
const kenn = (v: unknown): { kennlinie?: Kennlinie } => (v === undefined ? {} : v === 'B' || v === 'C' || v === 'D' ? { kennlinie: v } : fehler(`Kennlinie „${String(v).slice(0, 10)}“ ist unbekannt`));

function produktLesen(x: unknown): Produkt {
  const o = obj(x, 'Produkt'), frei = (k: 'pole' | 'kA' | 'te') => (o[k] === undefined ? {} : { [k]: zahl(o[k], `Produkt, ${k}`, 1000) });
  if (typeof o.art !== 'string' || !Object.hasOwn(PRODUKTARTEN, o.art)) fehler('Produkt hat eine unbekannte Art');
  return { h: text(o.h, 'Hersteller', 60), r: text(o.r, 'Reihe', 60), art: o.art as Produktart, In: zahl(o.In, 'Nennstrom'), ...kenn(o.kennlinie), ...frei('pole'), ...frei('kA'), ...frei('te'), ...(o.nr === undefined ? {} : { nr: text(o.nr, 'Artikelnummer', 60) }), ...(o.name === undefined ? {} : { name: text(o.name, 'Bezeichnung', 200) }) };
}
function tabelleLesen(x: unknown): Selektivtabelle {
  const o = obj(x, 'Selektivitätstabelle'), v = obj(o.vorn, 'Gerät davor'), n = obj(o.hinten, 'Gerät dahinter'), In = liste(v.In, 'Nennströme davor', 60).map((i) => zahl(i, 'Nennstrom davor'));
  return {
    vorn: { h: text(v.h, 'Hersteller', 60), r: text(v.r, 'Reihe', 60), In }, hinten: { h: text(n.h, 'Hersteller', 60), r: text(n.r, 'Reihe', 60), ...kenn(n.kennlinie) },
    zeilen: liste(o.zeilen, 'Zeilen', 60).map((z) => {
      const q = obj(z, 'Zeile'), kA = liste(q.kA, 'Grenzwerte', 60);
      if (kA.length !== In.length) fehler('Eine Zeile hat nicht so viele Werte wie die Tabelle Spalten');
      return { In: zahl(q.In, 'Nennstrom dahinter'), kA: kA.map((w) => (w === null || w === 'T' ? w : zahl(w, 'Grenzwert', 1000))) };
    }),
    quelle: text(o.quelle, 'Quelle der Tabelle', 300),
  };
}
export function katalogLesen(x: unknown): Katalog {
  const o = obj(x, 'Datei');
  return { ...(o.beispiel === true ? { beispiel: true as const } : {}), quelle: text(o.quelle, 'Quelle', 1000), produkte: liste(o.produkte, 'Produkte', 50_000).map(produktLesen), tabellen: liste(o.tabellen, 'Tabellen', 500).map(tabelleLesen) };
}

const gleich = (a: Reihe, b: Reihe) => a.h === b.h && a.r === b.r;
/** Neues ersetzt Altes mit gleicher Artikelnummer oder gleichen Daten; Tabellen zählen nach ihren beiden Reihen */
export function zusammenfuehren(alt: Katalog, neu: Katalog): Katalog {
  const pk = (p: Produkt) => JSON.stringify(p.nr ? [p.h, p.nr] : [p.h, p.r, p.art, p.In, p.kennlinie, p.pole]), tk = (t: Selektivtabelle) => JSON.stringify([t.vorn.h, t.vorn.r, t.hinten.h, t.hinten.r, t.hinten.kennlinie]);
  // Erfundene und echte Daten mischen sich nicht
  const basis = alt.beispiel ? LEER : alt;
  return { ...(neu.beispiel ? { beispiel: true as const } : {}), quelle: [...new Set([...basis.quelle.split(' | '), neu.quelle])].filter(Boolean).join(' | ').slice(-1000), produkte: [...new Map([...basis.produkte, ...neu.produkte].map((p) => [pk(p), p])).values()], tabellen: [...new Map([...basis.tabellen, ...neu.tabellen].map((t) => [tk(t), t])).values()] };
}
export const ohneHersteller = (k: Katalog, h: string): Katalog => ({ ...k, produkte: k.produkte.filter((p) => p.h !== h), tabellen: k.tabellen.filter((t) => t.vorn.h !== h && t.hinten.h !== h) });
export const hersteller = (k: Katalog) => [...new Set([...k.produkte.map((p) => p.h), ...k.tabellen.flatMap((t) => [t.vorn.h, t.hinten.h])])].sort();

/** Wo ein Schutzgerät sitzt und welche Arten dort möglich sind */
export const EINBAUORTE = { hak: ['Hausanschlusskasten', ['sicherung']], sls: ['Vor dem Zähler', ['sls', 'sicherung']], vor: ['Vorsicherung der Unterverteiler', ['sicherung', 'ls', 'sls']], ls: ['Stromkreise', ['ls']] } as const satisfies Record<keyof NonNullable<Projekt['produkte']>, [string, Produktart[]]>;
export type Einbauort = keyof typeof EINBAUORTE;
export function reihenFuer(k: Katalog, ort: Einbauort): Reihe[] {
  const arten: readonly Produktart[] = EINBAUORTE[ort][1], l = k.produkte.filter((p) => arten.includes(p.art));
  return [...new Map(l.map((p) => [p.h + '\n' + p.r, { h: p.h, r: p.r }])).values()].sort((a, b) => a.h.localeCompare(b.h) || a.r.localeCompare(b.r));
}

/** `undefined`: keine Tabelle für diese beiden Reihen. `null`: Die Tabelle nennt diese Nennströme nicht. */
export function grenzeSuchen(k: Katalog, vorn: Reihe, InVorn: number, hinten: Reihe, InHinten: number, kennlinie?: Kennlinie): { kA: Grenzwert | null; quelle: string } | undefined {
  const t = k.tabellen.find((x) => gleich(x.vorn, vorn) && gleich(x.hinten, hinten) && (x.hinten.kennlinie ?? kennlinie) === kennlinie);
  return t && { kA: t.zeilen.find((z) => z.In === InHinten)?.kA[t.vorn.In.indexOf(InVorn)] ?? null, quelle: t.quelle };
}
export const artikel = (k: Katalog, r: Reihe, In: number, kennlinie: Kennlinie | undefined, pole?: number) => k.produkte.find((p) => p.nr && gleich(p, r) && p.In === In && p.kennlinie === kennlinie && (pole == null || p.pole === pole));
