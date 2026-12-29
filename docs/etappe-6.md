# Etappe 6: Mehrere Geschosse, Unterverteiler und IFC-Import

Stand: fertig mit Version 0.12.0. Der IFC-Import ist nur mit selbst erzeugten Modellen geprüft, noch nicht mit Dateien aus
CAD-Programmen.

## Entschieden (2026-12-28)

| Thema | Entscheidung |
| --- | --- |
| Geschosse | ein Projekt enthält alle Geschosse; dieser Umbau kommt vor dem Import |
| Leitungen zwischen Geschossen | über Steigpunkte an einer Wand; ohne eigenen schlägt die App einen über dem Verteiler vor |
| Verteiler | ein Hauptverteiler und beliebig viele Unterverteiler mit eigener Zuleitung |
| Neues Geschoss | beim Anlegen wählbar: leer, nur Außenwände oder alle Wände und Räume des Geschosses darunter; Geräte werden nie mitkopiert |
| Aus dem IFC-Modell | Wände mit Dicke, Türen, Fenster, Raumnamen, Raumhöhen und vorhandene Elektrogeräte |
| Übrige Bauteile | blass als Vorlage im Plan; runde Wände als kurze gerade Stücke |
| Testdateien | selbst erzeugt, es liegen keine echten Dateien vor |

## Annahmen, solange niemand widerspricht

- Jedes Geschoss hat eine eigene Raumhöhe und Deckenstärke, voreingestellt sind 2,50 m und 0,30 m.
- Ein Stromkreis darf Geräte in mehreren Geschossen versorgen.
- Unterverteiler hängen am Hauptverteiler, nicht aneinander.
- Zuleitung und Vorsicherung eines Unterverteilers berechnet die App aus den Höchstlasten seiner Räume mit einem einstellbaren Gleichzeitigkeitsfaktor.
- Der Grenzwert für den Spannungsfall gilt für Zuleitung und Stromkreis zusammen.
- Selektivität wird nur über die Nennströme verglichen, siehe [Verteiler](verteiler.md#selektivität).
- Neue Grenzwerte sind wieder gekennzeichnete Platzhalter in `public/regeln/regeln.json`.
- Installationsplan: ein Blatt je Geschoss. Verteilerplan: ein Blatt je Verteiler. Materialliste: eine für das ganze Projekt.
- Vorhandene Projekte werden beim Öffnen zu Projekten mit einem Geschoss. Freigegebene Versionen und Kundenlinks funktionieren weiter.
- Gelesen wird die IFC-Datei nur im Browser. Gespeichert werden die übernommenen Bauteile, nicht die Datei.

## Teilschritte

1. **Geschosse (fertig):** Datenmodell, Umschalter im Plan, Steigpunkte, Leitungswege über Geschosse, 3D-Ansicht, Unterlagen, Kundenansicht.
2. **Unterverteiler (fertig):** Zuleitung, Vorsicherung, Spannungsfall über beide Strecken, Verteilerpläne.
3. **IFC-Import, Gebäude (fertig):** Geschosse, Wände, Öffnungen, Räume, Vorlage.
4. **IFC-Import, Elektrogeräte (fertig):** Steckdosen, Schalter, Leuchten und Verteiler erkennen und zuordnen.

## Geschosse und Steigpunkte im Einzelnen

- Die Liste der Geschosse geht von unten nach oben. Der Fußboden des untersten liegt auf 0, jedes weitere um
  Raumhöhe und Deckenstärke höher.
- Ein Steigpunkt gilt für das ganze Haus. Er erreicht ein Geschoss, wenn dort höchstens 0,5 m entfernt eine Wand
  steht, die an dieser Stelle weder Tür noch Fenster hat.
- Leitungen dürfen kein Geschoss überspringen, das der Steigpunkt nicht erreicht.
- Außenwände erkennt die App daran, dass man von außerhalb des Grundrisses an sie herankommt. Hat der Grundriss
  Lücken, gelten auch Innenwände als außen.
- Türen, Fenster und Geräte werden nie in ein neues Geschoss kopiert.
- Maße ändern sich nur im eigenen Geschoss. Steigpunkte bleiben dabei stehen.
- Deckendurchbrüche und Brandschutz an Decken prüft die App nicht.

## IFC-Import im Einzelnen

Ein leeres Projekt wird gefüllt, sonst entsteht ein neues. Vorhandenes überschreibt der Import nie.

| Aus dem Modell | Im Projekt |
| --- | --- |
| Geschosse | nur solche mit Wänden; Raumhöhe aus den Räumen, sonst aus Wandhöhe und Geschossabstand |
| Wände | Achse und Dicke aus der Geometrie; Enden bis zur querenden Wand, höchstens 0,5 m; schräg stehende Wände fehlen |
| Runde Wände | gerade Stücke mit höchstens 2 cm Abweichung |
| Türen, Fenster | Breite, Unter- und Oberkante aus der Öffnung in der Wand |
| Öffnungen ohne Tür | als Tür, wenn sie bis zum Boden reichen; Nischen und kleine Aussparungen nicht |
| Räume | Langname, sonst Kurzname; Umriss der Bodenfläche |
| Elektrogeräte | nach Klasse, sonst nach Typ, zuletzt nach Namen; an die nächste Wand, höchstens 0,3 m vor ihrer Oberfläche |
| Verteiler | der als Haupt- oder Zählerverteiler benannte, sonst der unterste ist Hauptverteiler, die übrigen Unterverteiler |
| Übrige Bauteile | Kanten von oben als Vorlage, sehr feine Bauteile nur als Rechteck |

Nicht übernommen und im Bericht genannt: Daten-, Telefon- und Antennendosen, Geräte ohne Wand wie Bodendosen, Türen in
Glasfassaden. Nicht im Modell gesucht: Türanschlag, Leistung der Großverbraucher, Kabel und Stromkreise.

Umriss und Fläche eines Raums aus dem Modell lassen sich nicht von Hand ändern, und sie folgen verschobenen Wänden nicht.

## Baustein

`web-ifc` unter MPL-2.0, mit der AGPL-3.0 verträglich. Er wird erst beim ersten IFC-Import geladen, etwa 0,6 MB
komprimiert zuzüglich Programmcode, und läuft neben der Oberfläche her. Die Sicherheitsrichtlinie des Servers erlaubt dafür
WebAssembly.

## Offene Fragen an die fachliche Abnahme

- Welche Gleichzeitigkeitsfaktoren sind für Unterverteiler in Wohngebäuden üblich?
- Welche Mindestquerschnitte und Mindestabsicherungen sollen für Zuleitungen gelten?
