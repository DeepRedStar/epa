# Eigene Grenzwerte

Die mitgelieferten Grenzwerte sind erfunden. Für echte Anlagen trägt eine Elektrofachkraft die Werte aus eigenen, gültigen
Unterlagen ein. Code: `src/rechnen/regelfelder.ts`, `src/ui/grenzwerte.ts`, Tests: `tests/regelfelder.test.ts`, `tests/server.test.ts`.

## Richtwerte ohne Freigabe

Auch ohne Server lassen sich unter „Grenzwerte“ auf der Startseite eigene Werte eintragen oder als Datei laden. Mit Server geht das
im Entwurf mit „Entwurf auf diesem Gerät verwenden“, solange die Firma keine Fassung freigegeben hat.

- **Nicht in jedem Fall VDE-konform:** Die App schreibt das an jede Berechnung und auf jedes Blatt. Für eine genaue Berechnung müssen die Werte geprüft und angepasst werden.
- Die App zählt, wie viele Angaben noch wie in den erfundenen Platzhaltern stehen. Einzelne können zufällig stimmen.
- Prüfprotokolle lassen sich damit nicht abschließen. Kundenlinks rechnen mit den Werten des Servers.
- Die Werte liegen nur auf diesem Gerät. „Zurück zu Platzhaltern“ löscht sie, mit Anmeldung „Entwurf nicht mehr verwenden“.

## Ablauf mit Freigabe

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

## Prüfbogen auf Papier

„Prüfbogen drucken“ auf der Seite „Grenzwerte“ gibt alle Werte zum Abhaken aus, Code: `src/rechnen/pruefbogen.ts`, `src/ui/pruefbogen.ts`.

- Zuerst kommen die Werte, die noch erfunden sind, danach eigene und mit Quelle belegte.
- Je Wert ist Platz für den richtigen Wert, die Quelle und einen Haken, am Ende für Name, Qualifikation und Unterschrift.
- Der Bogen gibt nichts frei. Werte danach eintragen und in der App bestätigen.

## Gut zu wissen

- **Weglassen:** Abschnitte außer den ersten vier lassen sich abschalten. Die App prüft dort dann nichts.
- **Fassungen:** Name, Qualifikation und Datum setzt der Server. Eine freigegebene Fassung lässt sich nicht ändern oder löschen.
- **Zurückziehen:** Danach gilt wieder die Regeldatei des Servers. Abgeschlossene Protokolle behalten ihre Werte.
- **Projekte** rechnen sofort mit der neuen Fassung und weisen darauf hin.
- **Ohne Netz** rechnet die App mit den zuletzt geladenen Werten Ihrer Firma. Bearbeiten geht nur mit Verbindung.
- **Datei:** Gesicherte Entwürfe tragen `platzhalter: true`, damit sie nirgends ungeprüft als freigegeben gelten.

Die App prüft Aufbau und grobe Unmöglichkeiten, zum Beispiel Faktoren über 1. Ob ein Wert der Norm entspricht, kann sie nicht wissen.
Normtexte sind urheberrechtlich geschützt: Geben Sie gesicherte Dateien nicht weiter und legen Sie sie nicht in dieses Repo.
