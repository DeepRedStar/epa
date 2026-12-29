# Windows-Programm

Der ganze Elektroplaner auf einem PC, ohne Docker und ohne Server im Netz. Enthalten sind auch Konten, eigene Grenzwerte und abgeschlossene Protokolle.

## Installieren

1. Unter [Releases](https://github.com/DeepRedStar/epa/releases) die Datei `Elektroplaner-Setup-….exe` laden und öffnen. Benötigt Windows 10 oder neuer mit 64 Bit, aber keine Administratorrechte.
2. Windows meldet wahrscheinlich „Der Computer wurde durch Windows geschützt“, weil das Programm kein gekauftes Zertifikat hat. Laden Sie es nur von der Adresse oben. Weiter geht es mit „Weitere Informationen“ und „Trotzdem ausführen“.
3. Beim ersten Start Firma, Name, E-Mail-Adresse und Passwort eintragen. Die Angaben bleiben auf diesem Computer.

Wer Prüfprotokolle allein abschließt, trägt sich danach unter „Nutzer verwalten“ selbst als Prüfer mit Qualifikation ein. Dafür braucht es außerdem [eigene, freigegebene Grenzwerte](grenzwerte.md).

## Daten sichern

Alles liegt im Benutzerordner von Windows, zu öffnen über „Datei“, „Datenordner öffnen“.

- **„Sicherung speichern“** legt alle Projekte, Konten und Protokolle in eine Datei. Sie ist nicht verschlüsselt. Bewahren Sie sie außerhalb des Computers auf.
- **„Sicherung zurückspielen“** ersetzt den heutigen Stand und startet das Programm neu. Der bisherige Stand bleibt als `datenbank-alt-…` im Datenordner liegen.
- **Vor jeder neuen Version** sichert das Programm von selbst in den Ordner `sicherungen`. Die letzten fünf bleiben. Gegen einen Defekt des Computers hilft das nicht.
- **Einzelne Projekte** wandern mit „Als Datei sichern“ auf einen anderen Computer, in den Browser oder auf einen Server.

Beim Deinstallieren bleiben die Daten erhalten.

## Aktualisieren

„Hilfe“, „Neue Version suchen“ öffnet die Releases. Neues Setup laden und darüber installieren. Zurück auf eine ältere Version geht nur mit einer Sicherung von damals.

## Grenzen

- Nur für einen Computer: Andere Geräte erreichen das Programm nicht. Kundenlinks und Einladungen funktionieren deshalb nur an diesem PC. Für mehrere Personen ist [Docker](selbst-hosten.md) der richtige Weg.
- Wer an Ihrem Windows-Konto sitzt, kommt an die Daten, auch über „Passwort vergessen“. Sperren Sie den Computer.
- Es gibt keine automatischen Aktualisierungen.
- Gebaut und gestartet wird das Programm automatisch auf einem Windows-Rechner von GitHub. Auf Büro-PCs ist es noch nicht erprobt.

## Technik

Electron zeigt die Oberfläche, der Server ist derselbe wie im Docker-Image. Statt PostgreSQL läuft PGlite, ein eingebettetes PostgreSQL.
Der Server hört nur auf `127.0.0.1`, Port 47811.

```bash
npm ci && npm run build:desktop
```

```bash
cd desktop && npm ci && npm start
```

Den Installer baut `.github/workflows/windows.yml` und hängt ihn bei markierten Versionen an das Release. Code: `desktop/haupt.mjs`, `server/desktop.ts`, Tests: `tests/desktop.test.ts`.

**PGlite nicht nebenbei aktualisieren:** Die Fassung in `desktop/package.json` ist fest eingetragen. Wechselt darin die Hauptversion von PostgreSQL, lassen sich vorhandene Datenordner und Sicherungen nicht mehr öffnen. Dann braucht es zuerst einen Umzug der Daten.
