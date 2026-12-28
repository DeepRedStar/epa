# Etappe 5: Server, Nutzer und Teilen

Stand: geplant, noch nicht gebaut.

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

## Rechte

| Recht | Admin | Meister | Mitarbeiter |
| --- | --- | --- | --- |
| Projekte anlegen und bearbeiten, soweit freigegeben | ja | ja | ja |
| Version für Kunden freigeben, Kundenlink verwalten | ja | ja | nein |
| Nutzer und Firma verwalten | ja | nein | nein |

## Annahmen, solange niemand widerspricht

- Ein Nutzer gehört zu genau einer Firma; Projekte werden nicht über Firmengrenzen geteilt.
- Admins sehen alle Projekte ihrer Firma, auch private. So geht nichts verloren, wenn jemand ausscheidet.
- Wer sich offen registriert, gründet eine neue Firma und wird deren Admin.
- Die offene Registrierung verlangt eine bestätigte E-Mail-Adresse und geht deshalb nur mit eingerichtetem Mailversand. Mit Einladungen läuft der Server ohne.
- Ohne Mailversand erzeugt ein Admin den Link zum Zurücksetzen eines Passworts.
- Freigegebene Versionen sind unveränderlich und enthalten Nummer, Datum, Bearbeiter und Notiz. Preise werden gar nicht erst an die Kundenansicht übertragen.
- Vorhandene Browser-Projekte lassen sich einmalig auf den Server übernehmen.

## Teilschritte

1. **Server und Anmeldung:** Node.js und PostgreSQL im Docker Compose, Firmen, Rollen, Einladungen, Projekte zentral speichern, Browser-Projekte übernehmen.
2. **Teilen:** Sichtbarkeit je Projekt, Lese- und Bearbeitungsrecht, Bearbeitungssperre.
3. **Versionen und Kundenlink:** Freigabe, Verlauf, Wiederherstellen, Kundenansicht.
4. **Offene Registrierung:** Mailversand, Bestätigung, Schutz vor Missbrauch.
