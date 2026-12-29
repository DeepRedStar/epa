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

## Noch nicht enthalten

Fotos, Aufnahme ohne Netz auf dem Server, eingefrorener Bestand mit Datum, Messwerte des Bestands, geführter Ablauf vor Ort,
Status für Wände. Ändert sich an einem Gerät nur die Leistung, zeigt der Vergleich am Hausanschluss für beide Stände den
neuen Wert.
