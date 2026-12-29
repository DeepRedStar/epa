/** Protokolle: Aufbau je Art. Entwürfe liegen im Projekt, abgeschlossene Dokumente unveränderlich auf dem Server. */
import type { Projekt, Protokoll, ProtokollArt } from './typen';
import { neueId } from './projekt';

export const PROTOKOLLE: Record<ProtokollArt, { name: string; zweck: string }> = {
  pruefung: { name: 'Prüfprotokoll', zweck: 'Erstprüfung nach DIN VDE 0100-600: Besichtigen, Erproben, Messen' },
  wiederholung: { name: 'Wiederkehrende Prüfung', zweck: 'Prüfung einer bestehenden Anlage nach DIN VDE 0105-100' },
  arbeit: { name: 'Checkliste vor Arbeitsbeginn', zweck: 'Fünf Sicherheitsregeln und Gefährdungen vor Arbeiten an der vorhandenen Anlage' },
  abnahme: { name: 'Abnahmeprotokoll', zweck: 'Der Auftraggeber nimmt die Leistung an, mit Mängeln und Vorbehalten' },
  uebergabe: { name: 'Übergabebericht', zweck: 'Unterlagen und Einweisung' },
  bestand: { name: 'Bestandsaufnahme', zweck: 'Hält den vorgefundenen Zustand mit Datum fest' },
  daten: { name: 'Messprotokoll Datennetz', zweck: 'Messwerte jeder Datenleitung aus Kupfer und Glasfaser' },
};

/** Mit Messwerten; nur Prüfer schließen sie ab, und nur mit freigegebener Regeldatei */
export const istPruefung = (a: ProtokollArt) => mitKreisen(a) || a === 'daten';
/** Misst Stromkreise, nicht Datenleitungen */
export const mitKreisen = (a: ProtokollArt) => a === 'pruefung' || a === 'wiederholung';

export interface FeldInfo { k: string; name: string; art?: 'lang' | 'datum' | 'wahl'; pflicht?: true; werte?: [string, string][] }
const KOPF: FeldInfo[] = [{ k: 'auftraggeber', name: 'Auftraggeber', pflicht: true }, { k: 'ort', name: 'Ort der Anlage', pflicht: true }];
const URTEIL: FeldInfo = { k: 'urteil', name: 'Ergebnis', art: 'wahl', pflicht: true, werte: [['ohne', 'Keine Mängel festgestellt'], ['mangel', 'Mängel festgestellt, Betrieb erst nach Beseitigung'], ['eingeschraenkt', 'Mängel festgestellt, Betrieb mit Einschränkung möglich']] };
export const FELDER: Record<ProtokollArt, FeldInfo[]> = {
  pruefung: [
    ...KOPF,
    { k: 'anlass', name: 'Anlass', art: 'wahl', pflicht: true, werte: [['neu', 'Neue Anlage'], ['erweiterung', 'Erweiterung'], ['aenderung', 'Änderung']] },
    { k: 'grundlage', name: 'Prüfgrundlage mit Ausgabe', pflicht: true },
    { k: 'nichtGeprueft', name: 'Nicht geprüft wurde', art: 'lang' },
    URTEIL,
    { k: 'naechste', name: 'Nächste Prüfung empfohlen bis', art: 'datum' },
  ],
  wiederholung: [
    ...KOPF,
    { k: 'grundlage', name: 'Prüfgrundlage mit Ausgabe', pflicht: true },
    { k: 'letzte', name: 'Letzte Prüfung am', art: 'datum' },
    { k: 'nutzung', name: 'Änderungen seit der letzten Prüfung', art: 'lang' },
    { k: 'nichtGeprueft', name: 'Nicht geprüft wurde', art: 'lang' },
    URTEIL,
    { k: 'naechste', name: 'Nächste Prüfung empfohlen bis', art: 'datum' },
  ],
  arbeit: [
    ...KOPF,
    { k: 'arbeiten', name: 'Geplante Arbeiten', art: 'lang', pflicht: true },
    { k: 'verantwortlich', name: 'Verantwortlich vor Ort', pflicht: true },
    { k: 'gefahren', name: 'Weitere Gefährdungen und Schutzmaßnahmen', art: 'lang' },
    { k: 'urteil', name: 'Entscheidung', art: 'wahl', pflicht: true, werte: [['frei', 'Arbeit darf beginnen'], ['gesperrt', 'Arbeit darf nicht beginnen']] },
  ],
  abnahme: [
    ...KOPF,
    { k: 'leistung', name: 'Abgenommene Leistung', art: 'lang', pflicht: true },
    { k: 'vorbehalte', name: 'Vorbehalte des Auftraggebers', art: 'lang' },
    { k: 'urteil', name: 'Ergebnis', art: 'wahl', pflicht: true, werte: [['ohne', 'Abgenommen ohne Mängel'], ['mangel', 'Abgenommen mit den genannten Mängeln'], ['verweigert', 'Abnahme verweigert']] },
  ],
  uebergabe: [...KOPF, { k: 'teilnehmer', name: 'Eingewiesene Personen' }, { k: 'bemerkung', name: 'Bemerkungen', art: 'lang' }],
  bestand: [...KOPF, { k: 'umfang', name: 'Nicht zugänglich oder nicht aufgenommen', art: 'lang' }, { k: 'bemerkung', name: 'Bemerkungen', art: 'lang' }],
  daten: [
    ...KOPF,
    { k: 'grundlage', name: 'Messnorm mit Ausgabe', pflicht: true },
    { k: 'klasse', name: 'Gemessen als Kategorie oder Klasse', pflicht: true },
    { k: 'wellenlaenge', name: 'Glasfaser: Wellenlängen der Messung' },
    { k: 'nichtGeprueft', name: 'Nicht gemessen wurde', art: 'lang' },
    { k: 'urteil', name: 'Ergebnis', art: 'wahl', pflicht: true, werte: [['ohne', 'Alle gemessenen Strecken in Ordnung'], ['mangel', 'Mängel festgestellt']] },
  ],
};

/** Wer unterschreibt */
export const UNTERSCHRIFTEN: Record<ProtokollArt, { k: string; name: string; quali?: true }[]> = {
  pruefung: [{ k: 'pruefer', name: 'Prüfende Elektrofachkraft', quali: true }],
  wiederholung: [{ k: 'pruefer', name: 'Prüfende Elektrofachkraft', quali: true }],
  arbeit: [{ k: 'betrieb', name: 'Verantwortliche Elektrofachkraft' }],
  abnahme: [{ k: 'auftraggeber', name: 'Auftraggeber' }, { k: 'betrieb', name: 'Elektrobetrieb' }],
  uebergabe: [{ k: 'auftraggeber', name: 'Auftraggeber' }, { k: 'betrieb', name: 'Elektrobetrieb' }],
  bestand: [{ k: 'betrieb', name: 'Aufgenommen von' }],
  daten: [{ k: 'pruefer', name: 'Prüfende Person', quali: true }],
};

export type Messgroesse = 'schutzleiter' | 'isolation' | 'schleife' | 'kurzschluss' | 'fiZeit' | 'fiStrom' | 'spannungsfall';
export const MESSUNGEN: Record<Messgroesse, { name: string; einheit: string; kurz: string }> = {
  schutzleiter: { name: 'Schutzleiter durchgängig', einheit: 'Ω', kurz: 'R PE' },
  isolation: { name: 'Isolationswiderstand', einheit: 'MΩ', kurz: 'R iso' },
  schleife: { name: 'Schleifenimpedanz', einheit: 'Ω', kurz: 'Z s' },
  kurzschluss: { name: 'Kurzschlussstrom', einheit: 'A', kurz: 'I k' },
  fiZeit: { name: 'FI, Auslösezeit', einheit: 'ms', kurz: 'FI t' },
  fiStrom: { name: 'FI, Auslösestrom', einheit: 'mA', kurz: 'FI I' },
  spannungsfall: { name: 'Spannungsfall', einheit: '%', kurz: 'ΔU' },
};
export type Datengroesse = 'laenge' | 'reserve' | 'daempfung1' | 'daempfung2';
export const DATENMESSUNGEN: Record<Datengroesse, { name: string; einheit: string }> = {
  laenge: { name: 'Länge', einheit: 'm' }, reserve: { name: 'Kleinste Reserve', einheit: 'dB' },
  daempfung1: { name: 'Dämpfung Faser 1', einheit: 'dB' }, daempfung2: { name: 'Dämpfung Faser 2', einheit: 'dB' },
};
export const VERDRAHTUNG = { ok: 'In Ordnung', fehler: 'Fehler' } as const;
export const GERAETEURTEIL = { ok: 'Bestanden', mangel: 'Nicht bestanden', ohne: 'Nur Verdrahtung geprüft' } as const;
export const DREHFELD = { rechts: 'rechts', links: 'links' } as const;
export const ERGEBNISSE = { ok: 'In Ordnung', mangel: 'Mangel', entfaellt: 'Entfällt' } as const;

export function protokollAnlegen(S: Projekt, art: ProtokollArt, kreise: number[], heute: string, strecken: string[] = []): Protokoll {
  const angaben: Record<string, string> = { ...(S.kunde ? { auftraggeber: S.kunde } : {}), ...(S.adresse ? { ort: S.adresse } : {}) };
  if (art === 'pruefung') angaben.anlass = !S.art ? 'neu' : S.art === 'aenderung' || S.art === 'sanierung' ? 'aenderung' : 'erweiterung';
  const p: Protokoll = { id: neueId(S), art, datum: heute, angaben, punkte: {}, ...(mitKreisen(art) ? { kreise } : art === 'daten' ? { strecken } : {}) };
  (S.protokolle ??= []).push(p);
  return p;
}
