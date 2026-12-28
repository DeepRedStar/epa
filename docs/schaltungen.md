# Schaltungen

Code: `src/modell/schaltung.ts` (Gruppen und Adern), `src/modell/anschliessen.ts` (Automatik), `src/rechnen/schaltungen.ts`
(Prüfung), Tests: `tests/schaltung.test.ts`. Die Grenzwerte sind Platzhalter und fachlich nicht abgenommen.

## Schaltgruppe

Eine Schaltgruppe verbindet Bedienstellen mit Leuchten und Steckdosen, unabhängig vom Verlauf der Leitungen. Sie hat einen
Kennbuchstaben, der im Plan an den Geräten steht.

| Art | Bedienstellen | Eingebaut werden |
| --- | --- | --- |
| Ausschaltung | 1 | Ausschalter |
| Wechselschaltung | 2 | zwei Wechselschalter |
| Kreuzschaltung | ab 3 | außen Wechselschalter, dazwischen Kreuzschalter |
| Stromstoßschaltung | beliebig viele | Taster, Stromstoßschalter im Verteiler |
| Treppenlicht | beliebig viele | Taster, Zeitschalter im Verteiler, voreingestellt 3 Minuten |

- Gehört ein Schalter zu zwei Schaltungen, wird er zum Serien-, Doppelwechsel- oder Doppeltaster. Ein Kreuzschalter lässt sich
  so nicht kombinieren.
- Leuchten und Steckdosen gehören immer nur zu einer Schaltung.
- Alles in einer Schaltung muss am selben Stromkreis hängen.

## Adern je Leitung

Ein Leiter liegt in jeder Leitung, auf deren beiden Seiten er gebraucht wird:

| Leiter | Gebraucht an |
| --- | --- |
| Außenleiter | Verteiler, dauerhaft versorgte Geräte, erster Schalter, alle Taster |
| Neutralleiter | Verteiler und alle Verbraucher, auf Wunsch auch jeder Schalter |
| Schutzleiter | überall |
| Korrespondierende, je zwei | zwischen zwei aufeinanderfolgenden Schaltern |
| Geschalteter Leiter | letzter Schalter und Lasten; bei Tastern Verteiler und Lasten |
| Tasterleiter | Verteiler und alle Taster |

Verlegt werden Mantelleitungen mit 3, 4, 5 oder 7 Adern, 7 nur bis 2,5 mm². Reicht eine Leitung nicht, nimmt die App mehrere
und meldet „Prüfen“. Jede hat einen eigenen Schutzleiter.

Liegt der Schalter nicht auf dem direkten Weg zur Last, läuft der Strom über den Schalter und zurück. Der Spannungsfall
rechnet mit dem Mittel aus der Länge des Außenleiters und des Neutralleiters.

## Klemmstellen

| Auswahl | Verlauf beim automatischen Anschließen |
| --- | --- |
| Tiefe Gerätedosen (voreingestellt) | von Gerät zu Gerät: erst die Bedienstellen, dann die Lasten |
| Abzweigdosen | je Raum und Schaltung eine Dose 30 cm unter der Decke, von dort eine Leitung zu jedem Gerät |

Die Auswahl ändert vorhandene Leitungen nicht. „Alle Leitungen neu verlegen“ verwirft Leitungen, Abzweigdosen, Vorgaben und
Belegungen und schließt neu an. Einzelne Geräte ohne Schaltung bekommen weiter eine eigene Leitung ohne Dose.

## Noch nicht enthalten

Dimmer, Bewegungs- und Präsenzmelder, Dämmerungs- und Zeitschaltung, Schütze, Stromstoßschalter in der Dose, Stromlaufplan.

## Offene Fragen an die fachliche Abnahme

1. Welche Ströme dürfen Schalter, Stromstoß- und Zeitschalter bei Leuchten mit LED und bei Steckdosen schalten?
2. Sollen Schalterdosen ohne besondere Auswahl einen Neutralleiter bekommen?
3. Darf eine Schaltung auf zwei Leitungen nebeneinander verteilt sein?
