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
könnten. Programmiert wird im Werkzeug des Herstellers, für KNX gibt die App die [Gruppenadressen](#knx-gruppenadressen-für-die-ets) aus.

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

### KNX-Gruppenadressen für die ETS

Code: `src/modell/knx.ts` (Adressen), `src/rechnen/ets.ts` (Datei), `src/ui/knx.ts`, Tests: `tests/knx.test.ts`.

Für Schaltungen mit dem System KNX schreibt „Gruppenadressen für die ETS speichern“ im Schritt „Unterlagen“ eine XML-Datei für den Import
der Gruppenadressen. Das ETS-Projekt braucht dreistufige Adressen.

| Hauptgruppe | Mittelgruppen (Datenpunkttyp) |
| --- | --- |
| 1 Beleuchtung | 0 Schalten (1.001), 1 Dimmen (3.007), 2 Helligkeit (5.001), 3 Status Schalten (1.011), 4 Status Helligkeit (5.001) |
| 2 Rollladen und Sonnenschutz | 0 Auf und Ab (1.008), 1 Stopp (1.010, bei Jalousien 1.007), 2 Position, 3 Status Position, bei Jalousien 4 Lamelle, 5 Status Lamelle (alle 5.001) |
| 3 Steckdosen | 0 Schalten (1.001), 3 Status Schalten (1.011) |
| 5 Zentral | 0/1 Licht, 1/1 Antriebe der Zentralsteuerung (1.008), 1/2 Alarm vom Wächter (1.005) |

- **Nummer:** Die letzte Zahl gehört zur Schaltung und ist bei allen ihren Adressen gleich: 1/0/7 schaltet, 1/3/7 meldet den Zustand.
- **Fest:** Beim ersten Speichern werden die Nummern festgeschrieben. Spätere Planänderungen verschieben nichts, Nummern gelöschter Schaltungen
  werden nicht wieder verwendet. „Adressen neu vergeben“ beginnt von vorn.
- **Wechsel der Hauptgruppe:** Schaltet eine Schaltung erst Licht und später nur noch Steckdosen, wandert sie in die andere Hauptgruppe.
- **Mehrere Leuchten** einer Schaltung teilen sich eine Adresse, weil sie an einem Aktorkanal hängen.
- **Grenze:** 255 Nummern je Projekt.
- Den Datenpunkttyp bitte mit den Objekten des gewählten Aktors abgleichen.

Nicht enthalten sind Geräte, physikalische Adressen, Parameter, Szenen, Sperren für Bewegungsmelder, Heizung und Taster ohne Verbraucher.

**Noch nicht erprobt:** Der Aufbau der Datei folgt der Testdatei eines quelloffenen Programms, das ETS-Ausgaben verarbeitet. Eine amtliche
Beschreibung des Formats lag nicht vor, und weder die ETS noch ein anderes Programm hat unsere Datei bisher eingelesen. Bitte den Import zuerst in einem
leeren Projekt versuchen.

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
