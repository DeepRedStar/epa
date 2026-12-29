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
| Auf und Ab, verriegelt | 1 | Jalousieschalter; nur für Antriebe am Fenster |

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
| Auf und Ab | Schalter und Antrieb, zwei Leiter statt des Außenleiters |

Verlegt werden Mantelleitungen mit 3, 4, 5 oder 7 Adern, 7 nur bis 2,5 mm². Reicht eine Leitung nicht, nimmt die App mehrere
und meldet „Prüfen“. Jede hat einen eigenen Schutzleiter.

Liegt der Schalter nicht auf dem direkten Weg zur Last, läuft der Strom über den Schalter und zurück. Der Spannungsfall
rechnet mit dem Mittel aus der Länge des Außenleiters und des Neutralleiters.


## Rollladen, Jalousie, Markise

Ein Antrieb ist ein Großgerät mit der Angabe „Antrieb am Fenster“. Die App prüft:

- Zwei Schalter für einen Antrieb sind nicht zulässig, dafür braucht es Bus oder Funk.
- Mehrere Antriebe an einem Schalter: „Prüfen“, nur mit Trennrelais oder Erlaubnis des Herstellers.
- Jalousie und Markise ohne Wind- oder Sonnenwächter: „Prüfen“.
- Fenster im Rettungsweg muss sich ohne Strom öffnen lassen.

## Bus und Funk

Je Schaltung lässt sich wählen, ob der Schalter selbst schaltet oder über Bus oder Funk nur sendet. Dann schaltet ein Aktor
im Verteiler. Der Taster braucht keine Leitung aus dem Stromkreis, die Last bekommt ihren geschalteten Leiter direkt vom
Verteiler. Beim Bus kommt eine Spannungsversorgung in den Hauptverteiler.

„Varianten vergleichen“ verlegt das Projekt auf einer Kopie einmal mit Schaltern und einmal mit Bus und stellt Leitung,
Stromkreise, Platz im Verteiler und Preis gegenüber.

Vereinfacht: Jede Leitung vom Verteiler zählt als eigener Stromkreis, auch wenn mehrere Aktorkanäle an einer Sicherung hängen
könnten. Programmierung ist nicht vorgesehen.

### Aktor in der Dose

„Aktor in der Schalterdose“ lässt die Verdrahtung herkömmlich: Der Strom kommt am Schalter an, dahinter schaltet der Aktor die Last.

- Die erste Bedienstelle in der Liste trägt den Aktor. Sie bekommt den Neutralleiter und eine tiefe Dose.
- Mehrere Bedienstellen werden Taster, die zur ersten Dose verdrahtet sind.
- Wechsel-, Kreuz- und Zeitschaltung sowie Bewegungsmelder gehen damit nicht, dafür gibt es den Aktor im Verteiler.
- Einzelne Dimmer für die Dose kommen ohne Neutralleiter aus. Die App plant ihn trotzdem immer ein.

### Systeme

| System | Bus | Funk | Dose | Zusätzlich in der Materialliste |
| --- | --- | --- | --- | --- |
| KNX | ja | ja | ja | – |
| Loxone | Tree | Air | ja | Miniserver |
| Homematic IP | Wired | ja | ja | Wired Access Point beim Bus, sonst Access Point oder Zentrale |
| Busch-free@home | ja | ja | ja | System Access Point |
| eNet (Gira, Jung) | – | ja | ja | eNet Server |
| Eltako | – | ja | ja | Funkantennenmodul bei Aktoren im Verteiler |
| Shelly | – | WLAN | ja | – |

- Das System steht je Schaltung oder über „Smart-Home-System für alle Schaltungen“ für alle zugleich. Neue Schaltungen übernehmen das zuletzt gewählte.
- Jedes System bekommt eigene Positionen und damit eigene Preise. Jeder Kanal zählt einzeln, Mehrfachaktoren bitte selbst zusammenfassen.
- Mehrere Systeme in einem Projekt sind möglich, die App weist darauf hin.
- Die Belastung prüft die App gegen die Regeldatei, nicht gegen das Datenblatt des Herstellers.
- Platz im Verteiler ist nur für Aktoren und Busversorgung gerechnet, nicht für Miniserver, Server oder Antennenmodul.

Code: `src/modell/smarthome.ts`, Tests: `tests/smart.test.ts`. Die Zuordnung stammt aus Herstellerunterlagen und Fachwissen, Stand
29.12.2026. Produktreihen ändern sich, vor der Bestellung bitte beim Hersteller prüfen.

## Klemmstellen

| Auswahl | Verlauf beim automatischen Anschließen |
| --- | --- |
| Tiefe Gerätedosen (voreingestellt) | von Gerät zu Gerät: erst die Bedienstellen, dann die Lasten |
| Abzweigdosen | je Raum und Schaltung eine Dose 30 cm unter der Decke, von dort eine Leitung zu jedem Schalter und zur ersten Leuchte |

Die Auswahl ändert vorhandene Leitungen nicht. „Alle Leitungen neu verlegen“ verwirft Leitungen, Abzweigdosen, Vorgaben und
Belegungen und schließt neu an.

**Mehrere Leuchten:** Ein Kabel führt zur ersten, von dort geht es zur nächsten weiter. Dabei werden L mit L und N mit N verbunden.
Das wird oft „in Reihe“ genannt, elektrisch ist es eine Parallelschaltung: Jede Leuchte hat die volle Spannung, die Ströme addieren sich.

## Noch nicht enthalten

Dimmer, Bewegungs- und Präsenzmelder, Dämmerungs- und Zeitschaltung, Schütze, Stromstoßschalter in der Dose, Stromlaufplan.

## Offene Fragen an die fachliche Abnahme

1. Welche Ströme dürfen Schalter, Stromstoß- und Zeitschalter bei Leuchten mit LED und bei Steckdosen schalten?
2. Sollen Schalterdosen ohne besondere Auswahl einen Neutralleiter bekommen?
3. Darf eine Schaltung auf zwei Leitungen nebeneinander verteilt sein?

## Dimmer, Bewegungsmelder und Zeitschaltung

- **Dimmer:** „Leuchten dimmbar“ macht aus dem ersten Schalter einen Dimmer. Mit Stromstoßschaltung, Bus oder Funk sitzt er im
  Verteiler. Steckdosen lassen sich nicht dimmen. Ob Leuchtmittel und Dimmer zusammenpassen, sagt der Hersteller.
- **Bewegungsmelder:** Haken an der Bedienstelle. Mehrere Melder schalten nebeneinander, jeder bekommt einen Neutralleiter. Melder
  und Schalter zusammen gehen nur als Treppenlicht mit Tastern oder über Bus und Funk.
- **Zeitschaltung:** Uhr im Verteiler, nach Uhrzeit oder nach Sonnenstand. Ein Taster ist möglich, aber nicht nötig.

## Stromlaufplan

Unter jeder Schaltung steht ihr Stromlaufplan, oben der Außenleiter, unten der Neutralleiter. In die Unterlagen kommt er mit dem Haken
„Stromlaufpläne der Schaltungen“. Der Schutzleiter ist nicht gezeichnet, Klemmen stehen im [Kabelplan](kabel.md).
