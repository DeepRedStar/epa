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

## Leitungen, Dosen und Patchfelder

Beim ersten Datenteil schlägt die App vor: Leitung Cat 7 S/FTP, Dosen und Patchfelder Cat 6A, Glasfaser OS2 mit 4 Fasern.
Das gilt für das ganze Projekt und lässt sich im Schritt „Leitungen“ ändern, einzelne Leitungen nach dem Antippen auch abweichend.

| Teil | Auswahl |
|---|---|
| Kupferleitung | Cat 5e, 6, 6A, 7, 7A, 8 |
| Schirmung | U/UTP (ohne), F/UTP, U/FTP, S/FTP (umgangssprachlich „SFTP“) |
| Dosen und Patchfelder | Cat 5e, 6, 6A, 8. RJ45 gibt es in Cat 7 nicht, üblich ist Cat 7 als Leitung mit Dosen in Cat 6A. |
| Glasfaser | OM3, OM4 (Multimode), OS2 (Singlemode), 2 bis 24 Fasern |

- **Datendose:** 1 bis 4 Anschlüsse. Jeder bekommt eine eigene Leitung, einen Port und ein eigenes Etikett (D1/1, D1/2).
- **Glasfaserdose:** wird immer mit Glasfaser angeschlossen. An der Glasfaserübergabe und zwischen Verteilern ist beides wählbar.
- **Netzwerkverteiler:** Die App zählt die nötigen Patchfelder und belegt die Ports von vorn. Je zwei Fasern belegen einen Doppelport.
- **Mehrere Verteiler,** zum Beispiel je Geschoss: zwei davon nacheinander antippen, dann Kupfer oder Glasfaser wählen.
- **Ports festhalten:** „Nummern festschreiben“ in der Kabelliste. Danach verschiebt sich nichts mehr, wenn eine Dose dazukommt oder wegfällt.

Code: `src/modell/datennetz.ts`, `src/rechnen/netz.ts`, `src/ui/netz.ts`, Tests: `tests/netz.test.ts`.

## Was geprüft wird

- fehlende Zentrale, offene Teile, Leitungen ohne Weg
- Länge jeder Datenleitung nach Art und der gesamten Buslinie
- Leitung schwächer als Dosen und Patchfelder: „Prüfen“, es zählt das schwächste Teil
- geschirmte Leitungen: Schirm und Patchfeld am Potentialausgleich, zu bestätigen am Netzwerkverteiler
- mehrere Netzwerkverteiler ohne Verbindung, verschiedene Fasern im Projekt, Kupfer im Erdreich
- Buslinie ohne Ring und mit Anschluss an den Verteiler
- Strecken auf demselben Weg wie Stromleitungen: „Prüfen“, bis die Trennung bestätigt ist; Glasfaser zählt nicht mit
- Kameras: Bildbereich muss als geklärt bestätigt sein
- Rauchwarnmelder in Küche oder Bad; Räume ohne Melder, sobald der erste gesetzt ist

Die Längen und die Liste der Räume mit Rauchwarnmelder stehen in der Regeldatei unter `netz` und sind Platzhalter.
Welche Räume verlangt sind, regelt das jeweilige Bundesland.

Nach dem Verlegen hält das [Messprotokoll](protokolle.md#messprotokoll-datennetz) die Messwerte jeder Strecke fest.

## Nutzung der Räume

Die App schlägt die Nutzung aus dem Raumnamen vor, zum Beispiel „Kinderzimmer“ als Kind. Im Schritt „Räume“ lässt sie sich ändern.

## Nicht enthalten

Switches und Router, Schrankgröße, Patchkabel, Spleiße und Stecker für Glasfaser, Stromversorgung über die Datenleitung (PoE), Dämpfung im Antennennetz, Programmierung des Busses und
die Planung einer zertifizierten Alarmanlage. Netzteile am Stromkreis setzen Sie als Steckdose oder Großgerät.
