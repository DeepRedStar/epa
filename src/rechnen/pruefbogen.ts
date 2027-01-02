/** Prüfbogen für Grenzwerte: jede Angabe mit Platz für Quelle und Haken, die erfundenen zuerst. */
import { ABSCHNITTE, BELASTUNG, felderVon, istDabei, wertVon, wieVorlage, type Regeldaten, type Regelfeld } from './regelfelder';

export interface Bogenzeile { titel: string; wert: string; einheit: string }
export interface Bogenabschnitt { titel: string; zeilen: Bogenzeile[]; /** Strombelastbarkeit, eine Zeile je Querschnitt */ belastung?: { q: string; werte: string[] }[] }
export interface Pruefbogen { erfunden: Bogenabschnitt[]; eigene: Bogenabschnitt[]; weggelassen: string[]; anzahl: { erfunden: number; eigene: number } }

const z = (v: unknown): string => (typeof v === 'number' ? String(v).replace('.', ',') : v == null || v === '' ? 'fehlt' : String(v));
function wertText(f: Regelfeld, w: unknown): string {
  const l = Array.isArray(w) ? w : [];
  switch (f.art) {
    case 'ja': return w ? 'ja' : 'nein';
    case 'liste': return l.length ? l.map(z).join('; ') : 'fehlt';
    case 'paare': return l.length ? l.map((x) => `${f.kopf![0]} ${z(x[0])}: ${z(x[1])}`).join('\n') : 'fehlt';
    case 'auswahl': return l.length ? l.map((k) => f.wahl![k]).join(', ') : 'keine';
    case 'reihe': return w == null ? 'keine Angabe' : l.map((x) => (x == null ? '–' : z(x))).join(' / ');
    case 'texte': return l.map(z).join(' / ');
    case 'ip': return w ? `IP${w}` : 'fehlt';
    case 'tag': return w ? String(w).split('-').reverse().join('.') : 'fehlt';
    default: return w == null && f.frei ? 'keine Angabe' : z(w);
  }
}

/** `vorlage` ist die mitgelieferte Datei, solange sie erfunden ist, sonst null */
export function pruefbogen(d: Regeldaten, vorlage: Regeldaten | null): Pruefbogen {
  const b: Pruefbogen = { erfunden: [], eigene: [], weggelassen: [], anzahl: { erfunden: 0, eigene: 0 } };
  const belastung = (x: Regeldaten) => ((x.querschnitte ?? []) as unknown[]).map((q, i) => ({ q: z(q), werte: BELASTUNG.map(({ v, a }) => z((wertVon(x, `strombelastbarkeit/${v}/${a}`) as unknown[] | undefined)?.[i])) }));
  const alt = new Set(vorlage ? belastung(vorlage).map((x) => JSON.stringify(x)) : []);
  for (const a of ABSCHNITTE) {
    if (!istDabei(d, a)) { b.weggelassen.push(a.titel); continue; }
    // Die Schwellen für Anmeldungen stehen mit Quelle in der Datei und sind nicht erfunden
    const gleich = new Set(vorlage && a.k !== 'anmeldung' ? wieVorlage(d, vorlage, a).map((f) => f.pfad) : []);
    for (const teil of ['erfunden', 'eigene'] as const) {
      const passt = (x: boolean) => x === (teil === 'erfunden');
      const zeilen = felderVon(d, a).filter((f) => f.art !== 'belastbarkeit' && passt(gleich.has(f.pfad)) && !(f.frei && wertVon(d, f.pfad) == null)).map((f) => ({ titel: f.titel, wert: wertText(f, wertVon(d, f.pfad)), einheit: f.einheit === '0 bis 1' ? '(0 bis 1)' : f.einheit ?? '' }));
      const strom = a.k === 'belastbarkeit' ? belastung(d).filter((x) => passt(alt.has(JSON.stringify(x)))) : [];
      if (!zeilen.length && !strom.length) continue;
      b[teil].push({ titel: a.titel, zeilen, ...(strom.length ? { belastung: strom } : {}) });
      b.anzahl[teil] += zeilen.length + strom.length;
    }
  }
  return b;
}
