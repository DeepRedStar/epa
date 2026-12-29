/** Messwerte aus der CSV-Datei eines Prüfgeräts. Jeder Hersteller nennt die Spalten anders, deshalb zählt die Überschrift. */
import { MESSUNGEN, type Messgroesse } from '../modell/protokoll';
import type { Kreiszeile } from './protokoll';

const SPALTEN: [Messgroesse, RegExp][] = [
  ['isolation', /r[\s_-]*iso|isolation|\binsul/i],
  ['schutzleiter', /r[\s_-]*(pe|low)\b|schutzleiter|niederohm|durchg[aä]ng|continuity/i],
  ['schleife', /z[\s_-]*(s|sch|loop|l-?pe)\b|schleifen/i],
  ['kurzschluss', /\bi[\s_-]*(k|sc|pfc)\b|kurzschluss/i],
  ['fiZeit', /(rcd|\bfi\b|\bta\b|t[\s_-]*a\b|ausl[oö]se).*(zeit|time|\bms\b|\bt\b)|ausl[oö]sezeit|\bt[\s_-]*a\b/i],
  ['fiStrom', /(rcd|\bfi\b|ausl[oö]se).*(strom|current|\bma\b|\bi\b)|ausl[oö]sestrom|\bi[\s_-]*[δΔ](?![a-z])|\bia\b/i],
  ['spannungsfall', /spannungsfall|voltage drop|[δΔ]\s*u|\bdu\b/i],
];
/** Umrechnung auf die Einheit im Protokoll; Groß- und Kleinschreibung zählt */
const EINHEIT: Record<Messgroesse, [RegExp, number][]> = {
  schutzleiter: [[/m(Ω|Ohm)/, 0.001], [/Ω|Ohm/i, 1]], schleife: [[/m(Ω|Ohm)/, 0.001], [/Ω|Ohm/i, 1]],
  isolation: [[/G(Ω|Ohm)/i, 1000], [/M(Ω|Ohm)/, 1], [/k(Ω|Ohm)/i, 0.001]],
  kurzschluss: [[/kA/i, 1000], [/\bA\b/, 1]], fiZeit: [[/ms\b/i, 1], [/\bs\b/i, 1000]], fiStrom: [[/mA\b/i, 1], [/\bA\b/, 1000]], spannungsfall: [[/%/, 1]],
};
/** Soll- und Nennwerte sind keine Messwerte */
const KEINE = /nenn|bemess|grenz|limit|soll|max\.?\s*zul|typ\b|I\s*Δ\s*n|IdN/i;
const faktor = (g: Messgroesse, t: string) => EINHEIT[g].find(([m]) => m.test(t))?.[1];

/** Zerlegt CSV mit Semikolon, Komma oder Tabulator, auch mit Anführungszeichen */
export function csvLesen(text: string): string[][] {
  const t = text.replace(/^\uFEFF/, ''), kopf = t.slice(0, 5000), zaehl = (c: string) => kopf.split(c).length, trenn = [';', '\t', ','].reduce((a, b) => (zaehl(b) > zaehl(a) ? b : a));
  const zeilen: string[][] = [[]];
  let feld = '', in_ = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (in_) { if (c !== '"') feld += c; else if (t[i + 1] === '"') { feld += '"'; i++; } else in_ = false; }
    else if (c === '"') in_ = true;
    else if (c === trenn) { zeilen.at(-1)!.push(feld.trim()); feld = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; zeilen.at(-1)!.push(feld.trim()); feld = ''; zeilen.push([]); }
    else feld += c;
  }
  zeilen.at(-1)!.push(feld.trim());
  return zeilen.filter((z) => z.some((x) => x));
}
/** „1.234,5“, „0,35“, „>500 MΩ“; null, wenn keine Zahl darin steht */
export function messzahl(t: string): number | null {
  const m = /^[<>≥≤]?\s*(-?[\d.,]+)/.exec(t);
  if (!m) return null;
  let z = m[1];
  if (z.includes(',')) z = z.lastIndexOf(',') > z.lastIndexOf('.') ? z.replaceAll('.', '').replace(',', '.') : z.replaceAll(',', '');
  const n = Number(z);
  return Number.isFinite(n) && n >= 0 && n <= 1e6 ? n : null;
}

export interface Einlesen { spalten: { name: string; groesse: Messgroesse }[]; werte: Map<number, Partial<Record<Messgroesse, number>>>; hinweise: string[] }
export function messwerteLesen(text: string, kreise: Kreiszeile[]): Einlesen {
  const zeilen = csvLesen(text), hinweise: string[] = [], werte: Einlesen['werte'] = new Map(), istKreis = (t: string) => /strom\s*kreis|\bkreis|circuit|abgang/i.test(t);
  // Vor der Tabelle stehen oft Angaben zum Gerät
  const k = zeilen.findIndex((z) => z.some(istKreis) && z.some((t) => SPALTEN.some(([, m]) => m.test(t))));
  if (k < 0) throw Error('In der Datei fehlt eine Zeile mit Überschriften für Stromkreis und Messwerte.');
  const kopf = zeilen[k], kreis = kopf.findIndex(istKreis), belegt = new Set<Messgroesse>(), spalten: (Messgroesse | undefined)[] = kopf.map((t, i) => {
    if (i === kreis) return undefined;
    const g = KEINE.test(t) ? undefined : SPALTEN.find(([, m]) => m.test(t))?.[0];
    if (!g || belegt.has(g)) { if (g) hinweise.push(`Spalte „${t}“ ist doppelt und bleibt unbeachtet.`); return undefined; }
    belegt.add(g);
    return g;
  });
  const ohneEinheit = new Set<number>();
  for (const z of zeilen.slice(k + 1)) {
    const nr = /\d+/.exec(z[kreis] ?? '')?.[0], q = kreise.find((x) => x.nr === Number(nr));
    if (!q) { if (z[kreis]) hinweise.push(`„${z[kreis]}“ passt zu keinem Stromkreis im Plan.`); continue; }
    const w = werte.get(q.wurzel) ?? {};
    spalten.forEach((g, i) => {
      if (!g || !z[i]) return;
      const v = messzahl(z[i]);
      if (v == null) return void hinweise.push(`Stromkreis ${q.nr}, „${kopf[i]}“: „${z[i]}“ ist keine Zahl.`);
      const f = faktor(g, z[i]) ?? faktor(g, kopf[i]);
      if (f == null) ohneEinheit.add(i);
      const n = Math.round(v * (f ?? 1) * 1e6) / 1e6;
      // Bei mehreren Messungen je Stromkreis zählt der ungünstigste Wert
      w[g] = w[g] == null ? n : g === 'isolation' || g === 'kurzschluss' ? Math.min(w[g], n) : Math.max(w[g], n);
    });
    if (Object.keys(w).length) werte.set(q.wurzel, w);
  }
  for (const i of ohneEinheit) hinweise.push(`Spalte „${kopf[i]}“ hat keine Einheit, angenommen ist ${MESSUNGEN[spalten[i]!].einheit}.`);
  if (!werte.size) throw Error('Kein Messwert passt zu einem Stromkreis im Plan.');
  return { spalten: spalten.flatMap((g, i) => (g ? [{ name: kopf[i], groesse: g }] : [])), werte, hinweise };
}
