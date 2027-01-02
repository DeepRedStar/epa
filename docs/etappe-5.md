# Etappe 5: Server, Nutzer und Teilen

> Seit 0.45.0 gilt: ein Betrieb je Server, neue Nutzer nur auf Einladung. Die Abschnitte zu mehreren Firmen und zur offenen Registrierung beschreiben den früheren Stand.

Stand: alle vier Teilschritte sind fertig.

## Entschieden (2026-12-28)

| Thema | Entscheidung |
| --- | --- |
| Betriebsarten | mit Server und Anmeldung oder wie bisher nur im Browser |
| Firmen | mehrere je Server, Daten strikt getrennt |
| Neue Nutzer | Einladungslink; der Betreiber kann zusätzlich die offene Registrierung einschalten |
| Rollen | Admin, Meister, Mitarbeiter |
| Sichtbarkeit | je Projekt wählbar: privat, ganze Firma oder einzelne Personen |
| Gleichzeitiges Bearbeiten | einer bearbeitet, die anderen sehen zu und können übernehmen, sobald das Projekt frei ist |
| Kundenansicht | 3D-Ansicht, Installationsplan, Materialliste ohne Preise |
| Kundenlink | geheimer Link ohne Passwort, jederzeit widerrufbar, zeigt immer die zuletzt freigegebene Version |
| Private Projekte | Admins sehen und bearbeiten alle Projekte ihrer Firma, damit nichts verloren geht, wenn jemand ausscheidet |
| Neue Projekte | sieht zunächst nur der Ersteller, dazu die Admins |
| Teilen | Ersteller und Admins legen fest, wer ein Projekt sieht oder bearbeitet |
| Sperre | nach 10 Minuten ohne Eingabe wird ein Projekt frei; Meister und Admins können jederzeit sofort übernehmen |
| Preise | sichtbar für alle in der Firma mit Projektzugriff, nie für Kunden |
| Freigabe trotz Prüffehlern | erlaubt nach Warnung und Bestätigung; wird in der Version vermerkt, nur intern sichtbar |
| Absender auf der Kundenseite | Firmenname, Telefon und E-Mail, vom Admin für die Firma eingetragen |

## Rechte

| Recht | Admin | Meister | Mitarbeiter |
| --- | --- | --- | --- |
| Projekte anlegen und bearbeiten, soweit freigegeben | ja | ja | ja |
| Version für Kunden freigeben, Kundenlink verwalten | ja | ja | nein |
| Nutzer und Firma verwalten | ja | nein | nein |

## Annahmen, solange niemand widerspricht

- Ein Nutzer gehört zu genau einer Firma; Projekte werden nicht über Firmengrenzen geteilt.
- Wer sich offen registriert, gründet eine neue Firma und wird deren Admin.
- Die offene Registrierung verlangt eine bestätigte E-Mail-Adresse und geht deshalb nur mit eingerichtetem Mailversand. Mit Einladungen läuft der Server ohne.
- Ohne Mailversand erzeugt ein Admin den Link zum Zurücksetzen eines Passworts.
- Freigegebene Versionen sind unveränderlich und enthalten Nummer, Datum, Bearbeiter und Notiz. Preise werden gar nicht erst an die Kundenansicht übertragen.
- Vorhandene Browser-Projekte lassen sich einmalig auf den Server übernehmen.

## Aufbau des Servers

- `server/api.ts`: Schnittstelle unter `/api`; jede Projektabfrage ist auf die Firma des Nutzers eingeschränkt.
- `server/datenbank.ts`: Schema in nummerierten Schritten, wird beim Start aktualisiert.
- `src/modell/pruefen.ts`: Der Server nimmt nur Projektdaten mit bekannten Feldern und richtigen Typen an.
- `src/ui/ablage.ts`: gemeinsame Schnittstelle für Browser und Server.
- Passwörter liegen als scrypt-Hash, Sitzungs- und Einladungsschlüssel als Prüfsumme in der Datenbank.
- Nach 10 Fehlversuchen je Konto oder 100 je Adresse ist die Anmeldung 15 Minuten gesperrt.
- Jeder Speichervorgang nennt die Version, auf der er aufbaut. Passt sie nicht, wird nichts überschrieben.

## Teilen und Sperre im Einzelnen

- Rechte prüft allein der Server, die Oberfläche blendet nur aus. Es gilt das höhere aus Firmen- und Personenrecht.
- Eine Sperre gehört zu Nutzer und Fenster. Dasselbe Konto kann in einem zweiten Fenster weiterarbeiten.
- Das Fenster meldet sich alle 10 Sekunden. Bleibt das 150 Sekunden aus, etwa nach einem Absturz, ist das Projekt frei.
- „Sofort übernehmen“ gilt für Meister nur bei Projekten, die sie bearbeiten dürfen.
- Wer das Projekt verliert, bekommt einen Hinweis. Noch nicht gespeicherte Änderungen landen in einer eigenen Kopie.
- Wird das Bearbeitungsrecht entzogen, endet auch die Sperre.

## Versionen und Kundenlink im Einzelnen

- Der Server berechnet Stromkreise und Materialliste bei der Freigabe und speichert das Ergebnis mit. Eine spätere Regeldatei ändert freigegebene Versionen nicht.
- Der Kunde bekommt nur die in `src/rechnen/freigabe.ts` aufgezählten Felder: Grundriss, Lage der Geräte und Leitungen, Querschnitt und Sicherung je Stromkreis, Material ohne Preise, Projektname, Kunde und Adresse.
- Nicht enthalten sind Preise, Notiz, Prüfhinweise, Namen der Bearbeiter, Gerätebezeichnungen und -leistungen, Verteilerbelegung und importierte Vorlage.
- Der Hinweis auf Platzhalterwerte bleibt auch für Kunden sichtbar.
- Der Schlüssel steht im Link hinter dem `#` und damit nicht in Serverprotokollen. In der Datenbank liegt er lesbar, damit er erneut angezeigt werden kann.
- Widerrufen löscht den Schlüssel; ein neuer Link hat einen anderen. Mit dem Projekt werden auch Versionen und Link gelöscht.
- Wiederherstellen ersetzt nur den Arbeitsstand und lässt sich rückgängig machen.
- Versionen gibt es nur mit Server, nicht im Browser-Modus.

## Offene Registrierung im Einzelnen

- Aus ist sie, solange der Betreiber sie nicht einschaltet und den E-Mail-Versand einrichtet.
- Gespeichert wird bis zur Bestätigung nur ein Link mit Adresse, der nach 24 Stunden verfällt. Passwort-Links gelten eine Stunde.
- Die Antwort ist immer gleich. Niemand erfährt, ob es zu einer Adresse ein Konto gibt.
- Je Stunde höchstens 3 E-Mails an dieselbe Adresse, 10 je Besucher und 200 insgesamt.
- Links in E-Mails nutzen die fest eingestellte Adresse der App, nie die der Anfrage.
- Der Betreiber sieht je Firma Name, Admin-Adresse, Anzahl der Nutzer und Projekte. Sperren löscht nichts.
- Eine Begrenzung des Speicherplatzes je Firma gibt es noch nicht.

## Teilschritte

1. **Server und Anmeldung (fertig):** Node.js und PostgreSQL im Docker Compose, Firmen, Rollen, Einladungen, Projekte zentral speichern, Browser-Projekte übernehmen.
2. **Teilen (fertig):** Sichtbarkeit je Projekt, Lese- und Bearbeitungsrecht, Bearbeitungssperre.
3. **Versionen und Kundenlink (fertig):** Freigabe, Verlauf, Wiederherstellen, Kundenansicht.
4. **Offene Registrierung (fertig):** Mailversand, Bestätigung, Schutz vor Missbrauch.
