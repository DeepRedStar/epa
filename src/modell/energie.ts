/** Energietechnik: Wallbox, Wärmepumpe, Klimaanlage, Photovoltaik und Speicher. */
import type { AnmeldeStand, Energie, EnergieArt, Geraet } from './typen';

export const ENERGIE: Record<EnergieArt, string> = { wallbox: 'Wallbox', waermepumpe: 'Wärmepumpe', klima: 'Klimaanlage', pv: 'Photovoltaik, Wechselrichter', speicher: 'Batteriespeicher' };
export const ANMELDESTAND: Record<AnmeldeStand, string> = { offen: 'Offen', gestellt: 'Gestellt', bestaetigt: 'Bestätigt', abgelehnt: 'Abgelehnt', entfaellt: 'Entfällt, mit Begründung' };

export const energieVon = (d?: Geraet): Energie | undefined => (d?.t === 'big' ? d.energie : undefined);
/** Speist nur ein und ist nie eine Last */
export const nurErzeuger = (d?: Geraet) => energieVon(d)?.art === 'pv';
/** Kann Strom in den Verteiler liefern */
export const istQuelle = (d?: Geraet) => { const a = energieVon(d)?.art; return a === 'pv' || a === 'speicher'; };
/** Vom Lastmanagement geregelt */
export const istGesteuert = (d?: Geraet) => energieVon(d)?.rang != null && !nurErzeuger(d);

/** Was die App nicht prüfen kann und eine Person bestätigt; passend zu Art und Angaben */
export function klaerpunkte(e: Energie): { k: string; text: string }[] {
  const l: Record<EnergieArt, [string, string][]> = {
    wallbox: [['ort', 'Aufstellort, Kabellänge und Anfahrschutz sind geklärt']],
    waermepumpe: [['steuerkreis', 'Eigener Stromkreis für Steuerung und Regler ist geplant'], ['zaehler', 'Zählerkonzept ist mit Kunde und Netzbetreiber geklärt']],
    klima: [['kondensat', 'Kondensatablauf oder Pumpe ist geklärt'], ['aussen', 'Aufstellung und Schutz des Außengeräts sind geklärt']],
    pv: [['trennung', 'Freischaltstelle auf der Gleich- und Wechselstromseite ist festgelegt'], ['ueberspannung', 'Überspannungsschutz und Potentialausgleich der Module sind geklärt'], ['dcweg', 'Weg der Gleichstromleitungen durch das Haus ist geklärt'], ['zaehler', 'Zähler- und Messkonzept ist geklärt']],
    speicher: [['ort', 'Aufstellort passt: Temperatur, Brandschutz, Rettungsweg'], ...(e.ersatz ? [['umschaltung', 'Ersatzbetrieb: Umschaltung vom Netz und Netzform sind geklärt'], ['abschaltung', 'Ersatzbetrieb: Abschaltung im Fehlerfall ist nachgewiesen']] as [string, string][] : [])],
  };
  return l[e.art].map(([k, text]) => ({ k, text }));
}
