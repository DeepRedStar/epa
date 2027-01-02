# Unterlagen

Code: `src/ui/unterlagen.ts` (Blätter), `src/rechnen/material.ts` (Mengen), Tests: `tests/material.test.ts`.

Die Ausgabe läuft über die Druckfunktion des Browsers. Für ein PDF im Druckfenster „Als PDF speichern“ wählen.
**Skalierung auf 100 % lassen**, sonst stimmt der Maßstab nicht.

## Kundenmappe

Deckblatt, Unterlagen ohne Preise und abgeschlossene Protokolle, siehe [Protokolle](protokolle.md#kundenmappe).

## Installationsplan

- Größter passender Maßstab von 1:20 bis 1:1000 auf A4, hoch oder quer. Kann der Browser kein Querformat je Seite, bleibt der Plan hochkant.
- Am Gerät stehen die Nummer des Stromkreises und der Buchstabe der Schaltung, dazu die Einbauhöhe, wenn sie von der Legende abweicht. Die Höhen der Steckdosen stellen Sie im Schritt „Geräte“ ein.

## Nachtrag mit Zustimmung des Kunden

Code: `src/rechnen/nachtrag.ts`, `src/ui/versionen.ts`, `src/ui/kunde.ts`. Nur mit Server.

1. Unter „Versionen“ beim Freigeben „Den Kunden um Zustimmung bitten“ ankreuzen und kurz beschreiben, was sich ändert.
2. Der Kunde öffnet seinen Link. Er sieht den Text und die Unterschiede im Material, mit Mengen und ohne Preise.
3. Er gibt seinen Namen ein und stimmt zu oder lehnt ab. Das geht je Version einmal und nur für die neueste.
4. Die Antwort steht mit Name, Zeit und Bemerkung unter „Versionen“.

- Verglichen wird mit der letzten Version, der zugestimmt wurde. Gibt es keine, dann mit der vorigen.
- Wer den Link hat, kann antworten. Die App prüft nicht, wer den Namen eintippt. Für größere Beträge ist eine Unterschrift sicherer.
- Preise nennt die Seite nicht. Den Preis des Nachtrags vereinbaren Sie im Angebot.
- Verschickt der Server E-Mails, bekommt der Besitzer des Projekts eine Nachricht, ohne Namen und Bemerkung des Kunden.

## Lageplan

Erscheint, sobald ein Außenbereich oder eine Erdtrasse eingezeichnet ist. Er zeigt das Haus, Außenbereiche, Gräben mit Länge
und Tiefe, Verteiler und alles, was draußen sitzt. Das ganze Grundstück lässt sich als Außenbereich zeichnen, aber nur rechteckig.
Fremde Leitungen kennt die App nicht; dafür ist eine Leitungsauskunft nötig.

## Verteilerplan

Ein Blatt je Verteiler, bei Unterverteilern mit den Werten der Zuleitung.

Ansicht der Reihen und Tabelle je FI mit Sicherung, Außenleiter, Leitung, Betriebsstrom und Spannungsfall.

## Stromlaufplan der ganzen Anlage

Code: `src/rechnen/uebersicht.ts` (Blätter und Querverweise), `src/ui/uebersicht.ts` (Zeichnung), Tests: `tests/uebersicht.test.ts`.

Haken „Stromlaufplan der ganzen Anlage“, in der Kundenmappe ist er dabei. Der Plan ist **einpolig** und entsteht aus der Planung:

- **Blatt 1** zeigt Hausanschluss, Hauptleitung, Erder und Zähler, bei mehreren Wohnungen je Zähler einen Abzweig.
- **Danach** folgen Hauptverteiler und Unterverteiler mit Überspannungsschutz, FI, Sicherungen, Brandschutzschaltern, Vorrangschaltung und Schaltgeräten.
- **Je Stromkreis:** Nummer, Sicherung, Außenleiter, Leitung, Länge bis zum entferntesten Gerät und Ziel.
- **Querverweise** nennen Blatt und Pfad, also die Spalte. Ein FI mit seinen Stromkreisen bleibt zusammen, solange er auf ein Blatt passt.
- Was nicht erfasst ist, steht als „offen“ im Plan.

Er ersetzt keinen allpoligen Schaltplan und keinen Klemmenplan. Geändert wird er nur über die Planung.

## Bestand

Rückbauplan je Geschoss und ein Blatt mit Befunden, offenen Punkten und Rückbauliste. Erscheint nur bei Projekten mit
[Bestand](bestand.md).

## Hausanschluss

Angaben zum Anschluss, Bedarf und Reserve, dazu Schleifenimpedanz und Abschaltung je Stromkreis. Erscheint, sobald der
[Hausanschluss](hausanschluss.md) erfasst ist.

## Schaltungen

Tabelle aller Schaltungen mit Kennbuchstabe, Bedienstellen, geschalteten Geräten, Stromkreis und offenen Punkten.

## Großverbraucher

Tabelle aller Großverbraucher mit Anschluss, Leistung, Strom, Stromkreis und Motorwerten.

## Materialliste

- Leitungen: Weg im Plan plus Zuschlag, je Leitungstyp auf ganze Meter gerundet. Die Adernzahl folgt aus der [Schaltung](schaltungen.md#adern-je-leitung).
- Je Steckdose und Schalter eine Gerätedose, eine tiefe, wo mehrere Leitungen ankommen; Abzweigdosen wie im Plan; je Großgerät eine Anschlussdose oder Steckdose.
- Verteilergehäuse, FI-Schutzschalter, Leitungsschutzschalter und Vorsicherungen aus der Belegung aller Verteiler.
- Abdeckrahmen sind nach Größe enthalten, siehe [Baustelle](baustelle.md#mehrfachsteckdosen-und-rahmen).
- Nicht enthalten: Befestigung und die Großgeräte selbst. Im Angebot gibt es dafür einen Zuschlag für Kleinmaterial in %.
- Preise sind netto, gelten je Projekt und erscheinen nur mit „Preise mitdrucken“, damit Einkaufspreise nicht versehentlich zum Kunden gehen.

## Angebot und Aufmaß

Code: `src/rechnen/angebot.ts`, `src/ui/angebot.ts`, Tests: `tests/angebot.test.ts`.

Einzelpreis = Materialpreis × (1 + Zuschlag) + Montagezeit × Stundensatz, auf Cent gerundet.

- Preise, Zeiten und Stundensatz trägt der Betrieb ein. Die App gibt nichts vor, nur 19 % Umsatzsteuer als änderbaren Regelsatz.
- Ohne Materialpreis ist eine Position „offen“ und fehlt in der Summe. Ein Preis von 0 ist erlaubt. Eine fehlende Montagezeit zählt als 0.
- Weitere Leistungen, etwa Anfahrt oder Prüfung, lassen sich frei ergänzen, auch als Abzug.
- Im Aufmaß zählt nicht Gemessenes mit der geplanten Menge und trägt einen Stern.
- Kunden sehen beides nicht über den Kundenlink.

Die App ersetzt kein Buchhaltungsprogramm: Rechnungen, fortlaufende Nummern und Steuerfragen gehören nicht dazu.

## Zeichnung für CAD-Programme

Code: `src/ui/dxfplan.ts` (Plan), `src/modell/umriss.ts` (Wände), `src/rechnen/dxf.ts` (Dateiformat), Tests: `tests/dxf.test.ts`.

„Installationsplan als DXF speichern“ schreibt den Plan maßstäblich im Format AutoCAD 2000. Bei mehreren Geschossen entsteht ein ZIP-Archiv mit einer
Datei je Geschoss; alle haben denselben Nullpunkt und liegen im CAD genau übereinander.

**Lage und Einheit:** Haben Sie den Grundriss als DXF eingelesen, liegt die Ausgabe genau auf diesem Plan, in dessen Einheit. So lässt sie sich dem
Planungsbüro zurückgeben. Das gilt für Pläne, die ab Version 0.47.0 eingelesen wurden. Sonst ist eine Einheit ein Millimeter.

| Ebenen | Inhalt |
| --- | --- |
| `WAND`, `WAND_TRAGEND`, `WAND_NEU`, `TUER_FENSTER`, `EINBAU`, `RAUM`, `AUSSEN` | Grundriss, Raumnamen und Maße |
| `ELT_STECKDOSE`, `ELT_SCHALTER`, `ELT_LEUCHTE`, `ELT_GERAET`, `ELT_VERTEILER`, `ELT_DOSE` | Geräte als Blöcke |
| `ELT_LEITUNG`, `ELT_KANAL`, `ELT_STEIGPUNKT`, `GRABEN` | Leitungen in der Farbe des Stromkreises, Kanäle, Gräben |
| `ELT_TEXT` | am Gerät: Stromkreis, Schaltung, abweichende Höhe, Schutzart |
| `NETZ_DATEN`, `NETZ_FERNSEHEN`, `NETZ_SPRECHANLAGE`, `NETZ_BUS`, `NETZ_MELDER`, `NETZ_HAUSANSCHLUSS` | Datennetz und Schwachstrom |
| `WAND_ABBRUCH`, `ELT_RUECKBAU` | Abbruch und Rückbau, zunächst ausgeblendet (gefroren) |
| `LEGENDE`, `HINWEIS` | Titel, Zeichen und Stromkreise neben dem Plan, Warnung vor Platzhalterwerten |

- In der Datei stehen nur Ebenen, auf denen etwas liegt.
- Jedes Zeichen ist ein Block mit festem Namen, zum Beispiel `ELT_STECKDOSE`. Ein Betrieb kann ihn im CAD gegen sein eigenes Zeichen tauschen oder die Geräte zählen.
- Kunde und Anschrift gehen nicht mit, Projekt-, Geschoss- und Raumnamen schon.
- Nicht enthalten sind Maßketten, Verteiler- und Stromlaufpläne.

Die Prüfung mit ezdxf fand keinen Fehler, LibreCAD öffnet und zeichnet die Dateien richtig. In AutoCAD selbst ist es noch nicht erprobt.

## Übergabe an Handwerkersoftware

Code: `src/rechnen/uebergabe.ts`, `src/ui/uebergabe.ts`, Tests: `tests/uebergabe.test.ts`.

| Datei | Inhalt | Wofür |
| --- | --- | --- |
| GAEB DA XML 3.3, Phase 83 (`.x83`) | Leistungsverzeichnis mit Mengen, ohne Preise | im eigenen Programm kalkulieren |
| Excel (`.xlsx`) und CSV | Positionen mit Hersteller, Artikelnummer, Materialpreis und Einzelpreis | Programme ohne GAEB, eigene Listen |

- Mengen kommen aus dem Plan oder, sobald erfasst, aus dem Aufmaß. Nicht Gemessenes zählt mit der geplanten Menge.
- Weitere Leistungen sind dabei. Der Zuschlag für Kleinmaterial fehlt, ihn rechnet das eigene Programm.
- Hersteller und Artikelnummer stehen nur dort, wo das [Produktlager](produktlager.md) sie kennt.
- Kunde und Anschrift gehen nicht mit, der Projektname schon.
- Die Ordnungszahlen zählen je Gruppe in Zehnerschritten. Nach einer Planänderung können sie sich verschieben, bitte dann neu einlesen.
- GAEB erlaubt vier Zeichen für die Einheit. Längere eigene Einheiten stehen vollständig im Langtext.

Mehrere Testdateien haben die Prüfung gegen das offizielle Schema, Stand 2021-05, bestanden. Die App ist nicht GAEB-zertifiziert, und
in einem Handwerkerprogramm ist das Einlesen noch nicht erprobt. Das Schema liegt nicht im Repo.

## Offene Fragen an die fachliche Abnahme

1. Welches Kleinmaterial soll die Liste enthalten, und nach welcher Faustregel?
2. Genügen die vereinfachten Symbole, oder braucht der Plan genormte Schaltzeichen?
