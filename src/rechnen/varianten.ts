/** Vergleicht dieselbe Bedienung mit herkömmlicher Verdrahtung und mit Bus: Leitungen, Stromkreise, Platz und Preis. */
import { bauart, bauartSetzen, type Bauart } from '../modell/smarthome';
import { neuVerlegen } from '../modell/anschliessen';
import { stromkreiseBilden, wegeBerechnen } from '../modell/leitungswege';
import { artAnpassen } from '../modell/schaltung';
import type { Projekt, Schaltgruppe } from '../modell/typen';
import { materialErmitteln } from './material';
import { projektPruefen } from './pruefung';
import { kreisgrenzen, type Regeln } from './regeln';

export interface Variante { name: string; steuerung?: 'bus'; leitung: number; kreise: number; te: number; schalter: number; aktoren: number; summe: number; ohnePreis: number }

/** Stellt alle Schaltungen um. Zurück auf Schalter bekommen Schaltungen die Art, die zur Zahl der Bedienstellen passt. */
export function umstellen(gruppen: Schaltgruppe[], neu?: Bauart, S?: Projekt) {
  for (const g of gruppen) {
    const alt = bauart(g);
    bauartSetzen(g, neu, S);
    // Taster an einem Aktor in der Dose werden wieder Wechselschalter
    if (!neu && alt) { if (alt === 'dose' && g.art === 'stromstoss') g.art = 'aus'; artAnpassen(g); }
  }
}

/** Beide Varianten werden auf einer Kopie frisch verlegt, damit nur die Steuerung den Unterschied macht. */
export function variantenVergleichen(S: Projekt, r: Regeln): Variante[] {
  return ([undefined, 'bus'] as const).map((steuerung) => {
    const T = structuredClone(S);
    umstellen(T.gruppen, steuerung);
    neuVerlegen(T, kreisgrenzen(r));
    const wege = wegeBerechnen(T), kreise = stromkreiseBilden(T), p = projektPruefen(T, wege, kreise, r), m = materialErmitteln(T, wege, p, r);
    const menge = (f: (k: string) => boolean) => m.positionen.filter((x) => f(x.key)).reduce((s, x) => s + x.menge, 0);
    return {
      name: steuerung ? 'Bus' : 'Schalter', ...(steuerung ? { steuerung } : {}), leitung: menge((k) => k.startsWith('leitung-') || k.startsWith('erdkabel-')), kreise: kreise.liste.length, te: p.verteiler.reduce((s, v) => s + v.te, 0),
      schalter: menge((k) => k === 'schalter' || k.startsWith('schalter-')), aktoren: menge((k) => k.includes('aktor')), summe: m.summe, ohnePreis: m.ohnePreis,
    };
  });
}
