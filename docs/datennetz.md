# Daten, Fernsehen, Sprechanlage, Bus und Melder

Diese Teile hängen nicht am Stromkreis und haben ein eigenes Leitungsnetz (`netz` und `netzleitungen` im Projekt). Die
Wege sucht dieselbe Rechnung wie bei den Stromleitungen, auch über Geschosse.

## Bedienung

1. Schritt „Geräte“, Werkzeug „Daten, Melder“: rechts die Art wählen, dann in den Raum tippen.
2. Schritt „Leitungen“: „Offene Teile verbinden“, oder zwei Teile nacheinander antippen.
3. Schritt „Prüfen“ zeigt Auffälligkeiten und schlägt Rauchwarnmelder vor.

In den Unterlagen gibt es je Geschoss einen eigenen „Plan für Daten, Bus und Melder“. Kunden sehen ihn ebenfalls.

| Netz | Beginnt an | Form |
|---|---|---|
| Daten, Telefon, Fernsehen | Netzwerkverteiler | Stern |
| Sprechanlage | Zentrale der Sprechanlage | Stern |
| Bus | Hauptverteiler | Linie, auch über Bustaster aus den [Schaltungen](schaltungen.md) |
| Alarmanlage | Einbruchmeldezentrale | Stern |
| Rauch- und Wärmemelder | | ohne Leitung |

## Was geprüft wird

- fehlende Zentrale, offene Teile, Leitungen ohne Weg
- Länge jeder Datenleitung und der gesamten Buslinie
- Buslinie ohne Ring und mit Anschluss an den Verteiler
- Strecken auf demselben Weg wie Stromleitungen: „Prüfen“, bis die Trennung bestätigt ist
- Kameras: Bildbereich muss als geklärt bestätigt sein
- Rauchwarnmelder in Küche oder Bad; Räume ohne Melder, sobald der erste gesetzt ist

Die Längen und die Liste der Räume mit Rauchwarnmelder stehen in der Regeldatei unter `netz` und sind Platzhalter.
Welche Räume verlangt sind, regelt das jeweilige Bundesland.

## Nutzung der Räume

Die App schlägt die Nutzung aus dem Raumnamen vor, zum Beispiel „Kinderzimmer“ als Kind. Im Schritt „Räume“ lässt sie sich ändern.

## Nicht enthalten

Netzwerkkomponenten, Stromversorgung über die Datenleitung (PoE), Dämpfung im Antennennetz, Programmierung des Busses und
die Planung einer zertifizierten Alarmanlage. Netzteile am Stromkreis setzen Sie als Steckdose oder Großgerät.
