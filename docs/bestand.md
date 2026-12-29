# Bestandsaufnahme

Code: `src/modell/bestand.ts`, `src/ui/bestand.ts`, Tests: `tests/bestand.test.ts`.

## Status

Ein Element ohne Status ist neu. Wände, Türen und Fenster haben keinen Status.

| Status | Gerechnet | Material | Rückbauliste |
| --- | --- | --- | --- |
| Neu | ja | ja | nein |
| Bestand, bleibt | ja | nein | nein |
| Bestand, wird ersetzt | ja | ja | ja |
| Rückbau | nein | nein | ja |
| Vermutet | ja, mit Hinweis | nein | nein |

- Die App rechnet mit der Anlage nach den Arbeiten (`ergebnisProjekt`). Dafür entsteht bei Rückbau eine Kopie ohne die
  zurückgebauten Teile; das gespeicherte Projekt bleibt vollständig.
- Hängt ein bleibendes Gerät hinter einem Rückbau, gilt es als nicht angeschlossen.
- Vorhandene Leitungen zu ausgebauten Teilen fallen aus der Rechnung und stehen unter „Vor Ort zu klären“.
- „Ich erfasse: Bestand“ gibt allem, was dazukommt, den Status Bestand.
- „Offene Geräte anschließen“ und „neu verlegen“ lassen vorhandene Leitungen, wie sie sind.

## Was die App im Bestand nicht annimmt

- Fehlen Sicherung oder Querschnitt eines vorhandenen Stromkreises, rechnet sie mit ihrem Vorschlag und meldet „Prüfen“.
- Die Belegung eines vorhandenen Verteilers samt FI gilt als Vorschlag, bis sie von Hand festgelegt ist.
- Bestandsschutz beurteilt sie nie. Entscheidung, Begründung und Person stehen beim Befund.

## Kundenansicht

Kunden sehen die Anlage nach den Arbeiten, ohne Status und ohne Befunde. Offene Befunde mit Gefahr oder Mangel erscheinen
vor der Freigabe als Hinweis für den Betrieb.

## Fotos und Rundgang

- Ein Foto gehört zu einem Befund. „Foto festhalten“ legt dafür einen Befund „Unauffällig“ an.
- Bilder werden auf 1600 Pixel verkleinert und neu geschrieben; Standort und Kameradaten gehen dabei verloren.
- Sie liegen neben den Plänen in der Tabelle `vorlage`, nicht im Projekt. Entfernte Fotos bleiben dort, weil Rückgängig und
  freigegebene Versionen sie noch brauchen.
- Der Rundgang (`src/modell/rundgang.ts`) ergibt sich aus dem Projekt; gespeichert wird nur, was abgehakt ist.

## Arbeiten ohne Netz

Code: `src/ui/ablage.ts`, `src/ui/unterwegs.ts`, `public/sw.js`.

1. Jedes geöffnete Projekt liegt auch in IndexedDB, die letzten 15 bleiben dort.
2. Eine Änderung wird zuerst auf dem Gerät als „offen“ abgelegt, dann an den Server geschickt.
3. Ist er nicht erreichbar, geht es auf dem Gerät weiter, auch nach Neuladen. Neue Projekte bekommen eine vorläufige Kennung.
4. Danach überträgt die App erst Fotos und Pläne, dann das Projekt mit der Fassung, auf der es beruht.
5. Passt die Fassung nicht mehr oder bearbeitet gerade jemand anderes, entsteht ein neues Projekt „… (Kopie)“.

- Die Bearbeitungssperre läuft nach zweieinhalb Minuten ohne Verbindung ab. Andere können dann übernehmen, siehe Punkt 5.
- Offenes gehört zum Konto. Es bleibt beim Abmelden liegen und erscheint nur, wenn sich dasselbe Konto wieder anmeldet.
- Der Service Worker hält nur die Oberfläche und die Regeldatei bereit, nie Antworten von `api/`.
- PDF- und IFC-Import brauchen Verbindung, wenn sie in dieser Version noch nie benutzt wurden.

## Noch nicht enthalten

Status für Wände. Ändert sich an einem Gerät nur die Leistung, zeigt der Vergleich am Hausanschluss für beide Stände den
neuen Wert. Messwerte und ein eingefrorener Bestand mit Datum gehören zu den Protokollen.
