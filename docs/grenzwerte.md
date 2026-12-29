# Eigene Grenzwerte

Die mitgelieferten Grenzwerte sind erfunden. Für echte Anlagen trägt eine Elektrofachkraft die Werte aus eigenen, gültigen
Unterlagen ein. Code: `src/rechnen/regelfelder.ts`, `src/ui/grenzwerte.ts`, Tests: `tests/regelfelder.test.ts`, `tests/server.test.ts`.
Nur mit Server; ohne Anmeldung gilt immer die [Regeldatei](rechenkern.md#regeldatei).

## Ablauf

1. Prüfer sind alle Meister. Andere trägt ein Admin unter „Nutzer verwalten“ als Prüfer ein. Dort steht auch die Qualifikation, die in den Dokumenten erscheint.
2. Auf der Startseite „Grenzwerte“ öffnen und die Herkunft der Werte angeben.
3. Abschnitt für Abschnitt ausfüllen. Die App nennt Angaben, die noch wie in den Platzhaltern stehen.
4. Der Prüfer bestätigt jeden Abschnitt. Ändert danach jemand einen Wert darin, ist die Bestätigung weg.
5. Der Prüfer gibt die Fassung frei. Sie gilt sofort für alle Projekte der Firma.

| Wer | Eintragen | Bestätigen, freigeben | Zurückziehen |
| --- | --- | --- | --- |
| Meister | ja | ja | ja |
| Mitarbeiter mit Prüferlaubnis | ja | ja | ja |
| Admin | ja | nur mit Prüferlaubnis | ja |
| Mitarbeiter | nein | nein | nein |

## Gut zu wissen

- **Weglassen:** Abschnitte außer den ersten vier lassen sich abschalten. Die App prüft dort dann nichts.
- **Fassungen:** Name, Qualifikation und Datum setzt der Server. Eine freigegebene Fassung lässt sich nicht ändern oder löschen.
- **Zurückziehen:** Danach gilt wieder die Regeldatei des Servers. Abgeschlossene Protokolle behalten ihre Werte.
- **Projekte** rechnen sofort mit der neuen Fassung und weisen darauf hin.
- **Ohne Netz** rechnet die App mit den zuletzt geladenen Werten Ihrer Firma. Bearbeiten geht nur mit Verbindung.
- **Datei:** Gesicherte Entwürfe tragen `platzhalter: true`, damit sie nirgends ungeprüft als freigegeben gelten.

Die App prüft Aufbau und grobe Unmöglichkeiten, zum Beispiel Faktoren über 1. Ob ein Wert der Norm entspricht, kann sie nicht wissen.
Normtexte sind urheberrechtlich geschützt: Geben Sie gesicherte Dateien nicht weiter und legen Sie sie nicht in dieses Repo.
