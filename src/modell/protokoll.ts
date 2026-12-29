/** Protokolle: Aufbau je Art. Entwürfe liegen im Projekt, abgeschlossene Dokumente unveränderlich auf dem Server. */
import type { Projekt, Protokoll, ProtokollArt } from './typen';
import { neueId } from './projekt';

export const PROTOKOLLE: Record<ProtokollArt, { name: string; zweck: string }> = {
  pruefung: { name: 'Prüfprotokoll', zweck: 'Erstprüfung nach DIN VDE 0100-600: Besichtigen, Erproben, Messen' },
  abnahme: { name: 'Abnahmeprotokoll', zweck: 'Der Auftraggeber nimmt die Leistung an, mit Mängeln und Vorbehalten' },
  uebergabe: { name: 'Übergabebericht', zweck: 'Unterlagen und Einweisung' },
  bestand: { name: 'Bestandsaufnahme', zweck: 'Hält den vorgefundenen Zustand mit Datum fest' },
};

export interface FeldInfo { k: string; name: string; art?: 'lang' | 'datum' | 'wahl'; pflicht?: true; werte?: [string, string][] }
const KOPF: FeldInfo[] = [{ k: 'auftraggeber', name: 'Auftraggeber', pflicht: true }, { k: 'ort', name: 'Ort der Anlage', pflicht: true }];
export const FELDER: Record<ProtokollArt, FeldInfo[]> = {
  pruefung: [
    ...KOPF,
    { k: 'anlass', name: 'Anlass', art: 'wahl', pflicht: true, werte: [['neu', 'Neue Anlage'], ['erweiterung', 'Erweiterung'], ['aenderung', 'Änderung'], ['wiederholung', 'Wiederkehrende Prüfung']] },
    { k: 'grundlage', name: 'Prüfgrundlage mit Ausgabe', pflicht: true },
    { k: 'nichtGeprueft', name: 'Nicht geprüft wurde', art: 'lang' },
    { k: 'urteil', name: 'Ergebnis', art: 'wahl', pflicht: true, werte: [['ohne', 'Keine Mängel festgestellt'], ['mangel', 'Mängel festgestellt, Betrieb erst nach Beseitigung'], ['eingeschraenkt', 'Mängel festgestellt, Betrieb mit Einschränkung möglich']] },
    { k: 'naechste', name: 'Nächste Prüfung empfohlen bis', art: 'datum' },
  ],
  abnahme: [
    ...KOPF,
    { k: 'leistung', name: 'Abgenommene Leistung', art: 'lang', pflicht: true },
    { k: 'vorbehalte', name: 'Vorbehalte des Auftraggebers', art: 'lang' },
    { k: 'urteil', name: 'Ergebnis', art: 'wahl', pflicht: true, werte: [['ohne', 'Abgenommen ohne Mängel'], ['mangel', 'Abgenommen mit den genannten Mängeln'], ['verweigert', 'Abnahme verweigert']] },
  ],
  uebergabe: [...KOPF, { k: 'teilnehmer', name: 'Eingewiesene Personen' }, { k: 'bemerkung', name: 'Bemerkungen', art: 'lang' }],
  bestand: [...KOPF, { k: 'umfang', name: 'Nicht zugänglich oder nicht aufgenommen', art: 'lang' }, { k: 'bemerkung', name: 'Bemerkungen', art: 'lang' }],
};

/** Wer unterschreibt */
export const UNTERSCHRIFTEN: Record<ProtokollArt, { k: string; name: string; quali?: true }[]> = {
  pruefung: [{ k: 'pruefer', name: 'Prüfende Elektrofachkraft', quali: true }],
  abnahme: [{ k: 'auftraggeber', name: 'Auftraggeber' }, { k: 'betrieb', name: 'Elektrobetrieb' }],
  uebergabe: [{ k: 'auftraggeber', name: 'Auftraggeber' }, { k: 'betrieb', name: 'Elektrobetrieb' }],
  bestand: [{ k: 'betrieb', name: 'Aufgenommen von' }],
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
export const DREHFELD = { rechts: 'rechts', links: 'links' } as const;
export const ERGEBNISSE = { ok: 'In Ordnung', mangel: 'Mangel', entfaellt: 'Entfällt' } as const;

export function protokollAnlegen(S: Projekt, art: ProtokollArt, kreise: number[], heute: string): Protokoll {
  const angaben: Record<string, string> = { ...(S.kunde ? { auftraggeber: S.kunde } : {}), ...(S.adresse ? { ort: S.adresse } : {}) };
  if (art === 'pruefung') angaben.anlass = !S.art ? 'neu' : S.art === 'aenderung' || S.art === 'sanierung' ? 'aenderung' : 'erweiterung';
  const p: Protokoll = { id: neueId(S), art, datum: heute, angaben, punkte: {}, ...(art === 'pruefung' ? { kreise } : {}) };
  (S.protokolle ??= []).push(p);
  return p;
}
