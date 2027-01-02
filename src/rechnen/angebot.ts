/** Angebot und Aufmaß aus der Materialliste. Die App kennt weder Preise noch Montagezeiten; beides trägt der Betrieb ein. */
import type { Projekt } from '../modell/typen';
import type { Materialliste } from './material';

/** Regelsatz nach § 12 Abs. 1 UStG, änderbar */
export const UST = 19;
export interface Angebotszeile { key?: string; gruppe: string; name: string; menge: number; einheit: string; /** Einzelpreis netto mit Material und Montage; null, solange etwas fehlt */ ep: number | null; gp: number; /** pauschales Kleinmaterial */ klein?: true }
export interface Rechnung { zeilen: Angebotszeile[]; offen: number; netto: number; ust: number; steuer: number; brutto: number; stunden: number }

const cent = (v: number) => Math.round(v * 100 + Math.sign(v) * 1e-6) / 100;
/** Material mit Zuschlag plus Montage. Ohne Preis bleibt die Position offen, ebenso mit Montagezeit ohne Stundensatz. */
function einzelpreis(S: Projekt, key: string): number | null {
  const a = S.angebot ?? {}, preis = S.preise?.[key], min = a.zeiten?.[key] ?? 0;
  return preis == null || (min > 0 && a.satz == null) ? null : cent(preis * (1 + (a.aufschlag ?? 0) / 100) + (min / 60) * (a.satz ?? 0));
}
function summieren(S: Projekt, zeilen: Angebotszeile[]): Rechnung {
  const ust = S.angebot?.ust ?? UST, netto = cent(zeilen.reduce((s, x) => s + x.gp, 0)), steuer = cent((netto * ust) / 100);
  return { zeilen, offen: zeilen.filter((x) => x.ep == null).length, netto, ust, steuer, brutto: cent(netto + steuer), stunden: zeilen.reduce((s, x) => s + (x.key ? (x.menge * (S.angebot?.zeiten?.[x.key] ?? 0)) / 60 : 0), 0) };
}
const zeile = (gruppe: string, name: string, menge: number, einheit: string, ep: number | null, key?: string): Angebotszeile => ({ ...(key ? { key } : {}), gruppe, name, menge, einheit, ep, gp: ep == null ? 0 : cent(menge * ep) });
const zusatz = (S: Projekt) => (S.angebot?.zusatz ?? []).filter((x) => x.text).map((x) => zeile('Weitere Leistungen', x.text, x.menge, x.einheit, x.preis ?? null));

/** Klemmen, Schellen, Gips und Ähnliches als Anteil am Materialwert mit Zuschlag, damit niemand Schrauben zählt */
function kleinmaterial(S: Projekt, l: { key: string; menge: number }[]): Angebotszeile[] {
  const a = S.angebot, wert = l.reduce((s, x) => s + x.menge * (S.preise?.[x.key] ?? 0), 0) * (1 + (a?.aufschlag ?? 0) / 100);
  return a?.klein && wert ? [{ ...zeile('Weitere Leistungen', 'Kleinmaterial und Befestigung', 1, 'pauschal', cent((wert * a.klein) / 100)), klein: true }] : [];
}
export const angebotRechnen = (S: Projekt, m: Materialliste): Rechnung =>
  summieren(S, [...m.positionen.map((p) => zeile(p.gruppe, p.name, p.menge, p.einheit, einzelpreis(S, p.key), p.key)), ...kleinmaterial(S, m.positionen), ...zusatz(S)]);

export interface Aufmasszeile extends Angebotszeile { /** null: im Plan nicht mehr enthalten */ plan: number | null; gemessen: boolean }
/** Aufmaß neben den Mengen aus dem Plan. Was nicht gemessen ist, zählt mit der geplanten Menge und ist gekennzeichnet. */
export function aufmassRechnen(S: Projekt, m: Materialliste): Omit<Rechnung, 'zeilen'> & { zeilen: Aufmasszeile[]; ungemessen: number } {
  const ist = new Map((S.aufmass ?? []).map((x) => [x.key, x])), da = new Set(m.positionen.map((p) => p.key));
  const zeilen: Aufmasszeile[] = [
    ...m.positionen.map((p) => ({ ...zeile(p.gruppe, p.name, ist.get(p.key)?.menge ?? p.menge, p.einheit, einzelpreis(S, p.key), p.key), plan: p.menge, gemessen: ist.has(p.key) })),
    ...[...ist.values()].filter((x) => !da.has(x.key)).map((x) => ({ ...zeile('Nicht mehr im Plan', x.name, x.menge, x.einheit, einzelpreis(S, x.key), x.key), plan: null, gemessen: true })),
    ...[...kleinmaterial(S, [...m.positionen.map((p) => ({ key: p.key, menge: ist.get(p.key)?.menge ?? p.menge })), ...[...ist.values()].filter((x) => !da.has(x.key))]), ...zusatz(S)].map((x) => ({ ...x, plan: x.menge, gemessen: true })),
  ];
  return { ...summieren(S, zeilen), zeilen, ungemessen: zeilen.filter((x) => !x.gemessen).length };
}
