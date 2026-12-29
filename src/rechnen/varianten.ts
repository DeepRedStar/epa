/** Vergleicht dieselbe Bedienung mit herkömmlicher Verdrahtung und mit Bus: Leitungen, Stromkreise, Platz und Preis. */
import { neuVerlegen } from '../modell/anschliessen';
import { stromkreiseBilden, wegeBerechnen } from '../modell/leitungswege';
import { artVorschlag, mitTaster } from '../modell/schaltung';
import type { Projekt, Schaltgruppe } from '../modell/typen';
import { materialErmitteln } from './material';
import { projektPruefen } from './pruefung';
import type { Regeln } from './regeln';

export interface Variante { name: string; steuerung?: 'bus'; leitung: number; kreise: number; te: number; schalter: number; aktoren: number; summe: number; ohnePreis: number }

/** Stellt alle Schaltungen um. Zurück auf Schalter bekommen Schaltungen die Art, die zur Zahl der Bedienstellen passt. */
export function umstellen(gruppen: Schaltgruppe[], steuerung?: Schaltgruppe['steuerung']) {
  for (const g of gruppen) {
    if (steuerung) g.steuerung = steuerung;
    else if (g.steuerung) { delete g.steuerung; if (g.art !== 'jalousie' && !mitTaster(g.art)) g.art = artVorschlag(g.stellen.length); }
  }
}

/** Beide Varianten werden auf einer Kopie frisch verlegt, damit nur die Steuerung den Unterschied macht. */
export function variantenVergleichen(S: Projekt, r: Regeln): Variante[] {
  return ([undefined, 'bus'] as const).map((steuerung) => {
    const T = structuredClone(S);
    umstellen(T.gruppen, steuerung);
    neuVerlegen(T);
    const wege = wegeBerechnen(T), kreise = stromkreiseBilden(T), p = projektPruefen(T, wege, kreise, r), m = materialErmitteln(T, wege, p, r);
    const menge = (f: (k: string) => boolean) => m.positionen.filter((x) => f(x.key)).reduce((s, x) => s + x.menge, 0);
    return {
      name: steuerung ? 'Bus' : 'Schalter', ...(steuerung ? { steuerung } : {}), leitung: menge((k) => k.startsWith('leitung-') || k.startsWith('erdkabel-')), kreise: kreise.liste.length, te: p.verteiler.reduce((s, v) => s + v.te, 0),
      schalter: menge((k) => k === 'schalter' || k.startsWith('schalter-')), aktoren: menge((k) => k.endsWith('aktor')), summe: m.summe, ohnePreis: m.ohnePreis,
    };
  });
}
