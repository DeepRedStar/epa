# Selbst hosten mit Docker

Ein Server gehört zu einem Betrieb. Das erste Konto wird Admin und lädt die Kollegen ein.

Für einen einzelnen Windows-PC geht es einfacher mit dem [Windows-Programm](windows.md).

Benötigt Docker mit Compose. Das Image läuft auf PCs und Servern (amd64) sowie auf ARM-Geräten wie dem Raspberry Pi mit 64 Bit.

## Starten

```bash
git clone https://github.com/DeepRedStar/epa.git
```

```bash
cd epa && docker compose up -d
```

Gibt es noch kein fertiges Image, baut Compose es aus dem Quellcode. Beim ersten Start denkt sich
der Server einen Einrichtungscode aus:

```bash
docker compose logs elektroplaner
```

Dann <http://localhost:8080> öffnen und mit dem Code das erste Konto anlegen. Es verwaltet den Server
und lädt die Mitglieder des Betriebs über Links ein: „Nutzer verwalten“, „Einladen“. Von selbst kann sich niemand anmelden. Ein E-Mail-Versand ist dafür nicht nötig.

Ein anderer Port geht so:

```bash
PORT=9000 docker compose up -d
```

Nur die App ohne Anmeldung und Datenbank, Projekte bleiben im Browser:

```bash
docker run -d --name elektroplaner --restart unless-stopped -p 8080:8080 ghcr.io/deepredstar/epa:latest
```

## Aktualisieren

```bash
git pull && docker compose pull --ignore-buildable && docker compose up -d --build
```

## E-Mail-Versand

Freiwillig. Die Werte stehen in einer Datei `.env` neben der `compose.yaml` und gelten nach `docker compose up -d`:

```bash
APP_URL=https://plan.example.org
SMTP_URL=smtp://nutzer:passwort@mail.example.org:587
MAIL_ABSENDER=elektroplaner@example.org
HINTER_PROXY=ja
IMPRESSUM_URL=https://example.org/impressum
DATENSCHUTZ_URL=https://example.org/datenschutz
```

| Wert | Bedeutung |
| --- | --- |
| `APP_URL` | Adresse, unter der Nutzer die App öffnen; steht in den E-Mails |
| `SMTP_URL` | Zugang zum Mailserver, `smtp://` mit Port 587 oder `smtps://` mit Port 465. Sonderzeichen im Passwort als Prozentzeichen-Code, zum Beispiel `%40` für `@` |
| `MAIL_ABSENDER` | Absenderadresse; der Mailserver muss sie erlauben |
| `PORT` | Anschluss der App, sonst `8080`. Mit Reverse-Proxy auf demselben Rechner `127.0.0.1:8080`, dann kommt niemand am Proxy vorbei |
| `HINTER_PROXY` | `ja`, wenn ein Reverse-Proxy davor steht, der `X-Forwarded-For` ergänzt. Ohne Proxy leer lassen, sonst lassen sich die Begrenzungen umgehen. Fehlt der Wert trotz Proxy, steht ein Hinweis im Protokoll |
| `IMPRESSUM_URL`, `DATENSCHUTZ_URL` | Links auf Anmeldeseite, Startseite und Kundenansicht |
| `TELEMETRIE_URL` | Empfänger der [Telemetrie](telemetrie.md). Gesendet wird nur nach Zustimmung. `aus` schaltet auch die Frage ab |
| `ZEITSTEMPEL_URL` | Adresse eines Zeitstempeldienstes nach RFC 3161. Er bekommt nur die Prüfsumme. Leer: aus |
| `SPEICHER_JE_FIRMA_MB` | Höchstmenge an Plänen, Fotos und abgeschlossenen Dokumenten in Megabyte, zum Beispiel `2000`. Leer: unbegrenzt |

`APP_URL`, `SMTP_URL` und `MAIL_ABSENDER` gehören zusammen. Damit gibt es auch „Passwort vergessen“. Ob der
Versand klappt, steht nach dem Start im Protokoll.

## Daten sichern

### Automatische Sicherung

Der Server sichert jede Nacht die ganze Datenbank verschlüsselt, liest die Datei zur Probe wieder ein und hebt die letzten 30 auf. In der Datei `.env`:

```bash
SICHERUNG_SCHLUESSEL=ein-langer-zufälliger-Text
SICHERUNG_WEBDAV_URL=https://nutzer:passwort@speicher.example.org/elektroplaner/
```

| Wert | Bedeutung |
| --- | --- |
| `SICHERUNG_SCHLUESSEL` | schaltet die Sicherung ein, mindestens 16 Zeichen. **Ohne ihn ist keine Sicherung lesbar.** Bewahren Sie ihn getrennt vom Server auf, zum Beispiel im Passwortmanager |
| `SICHERUNG_WEBDAV_URL` | zweiter Ort: ein vorhandener Ordner mit WebDAV, etwa Nextcloud, ein Netzwerkspeicher oder Speicher bei einem anderen Anbieter. Nur `https://`, Sonderzeichen im Passwort als Prozentzeichen-Code |
| `SICHERUNG_BEHALTEN` | so viele Sicherungen bleiben an beiden Orten, sonst `30` |
| `SICHERUNG_ZIEL` | Ordner auf dem Server statt des Docker-Volumes, zum Beispiel `/mnt/sicherung`. Er muss dem Nutzer mit der Nummer 1000 gehören |

Ohne zweiten Ort hilft die Sicherung nicht, wenn der Server ausfällt. Den Stand zeigt „Nutzer verwalten“, „Betrieb“; dort geht auch „Jetzt sichern“.
Schlägt eine Sicherung fehl, bekommen die Admins eine E-Mail, falls der [Versand](#e-mail-versand) eingerichtet ist.

Vorhandene Dateien ansehen und eine prüfen:

```bash
docker compose exec elektroplaner ls /sicherung
```

```bash
docker compose run --rm elektroplaner node dist-server/index.js sicherung-pruefen /sicherung/elektroplaner-2027-01-02-010000.epa
```

Zurückspielen, auch auf einem neuen Server mit demselben Schlüssel. Vorher die App anhalten:

```bash
docker compose stop elektroplaner
```

```bash
docker compose run --rm elektroplaner node dist-server/index.js sicherung-zurueckspielen /sicherung/elektroplaner-2027-01-02-010000.epa --ersetzen
```

```bash
docker compose start elektroplaner
```

Der bisherige Stand wird nicht gelöscht, sondern liegt danach unter dem angezeigten Namen in derselben Datenbank. Alle müssen sich neu anmelden.
Üben Sie das Zurückspielen einmal, bevor Sie es brauchen.

### Von Hand

Unverschlüsselt, mit den Mitteln von PostgreSQL:

```bash
docker compose exec -T datenbank pg_dump -U elektroplaner --clean --if-exists elektroplaner > sicherung.sql
```

Zurückspielen, ersetzt den heutigen Stand:

```bash
docker compose exec -T datenbank psql -U elektroplaner elektroplaner < sicherung.sql
```

`docker compose down` behält die Daten, `docker compose down -v` löscht sie.

## Überwachen

`/api/gesund` antwortet mit 200, solange die Datenbank erreichbar und die letzte Sicherung höchstens 26 Stunden alt ist, sonst mit 503. Ein
Überwachungsdienst auf einem anderen Rechner kann die Adresse alle paar Minuten abfragen. Sie braucht keine Anmeldung und verrät nichts über Nutzer
oder Daten. Ist keine Sicherung eingerichtet, zählt nur die Datenbank.

## Zweiter Faktor

Jeder Nutzer kann unter „Konto“ einen zweiten Faktor einschalten. Dann verlangt die Anmeldung zusätzlich einen Code aus einer Authenticator-App, auch nach
einem Passwort-Link. Für Admins ist das dringend zu empfehlen. Verlorenes Handy: einen der zehn Ersatzcodes nehmen oder einen anderen Admin
bitten. Ist niemand mehr da, hilft auf dem Server:

```bash
docker compose run --rm elektroplaner node dist-server/index.js zweiter-faktor-aus name@example.org
```

## Was Sie wissen sollten

- **HTTPS:** Außerhalb des eigenen Netzes gehört ein Reverse-Proxy mit HTTPS davor, sonst laufen Passwörter unverschlüsselt. Er muss `Host` unverändert und `X-Forwarded-Proto` weitergeben. Setzen Sie dann auch `HINTER_PROXY=ja`.
- **Arbeiten ohne Netz:** Starten ohne Verbindung geht nur mit HTTPS, das verlangen die Browser. Ohne HTTPS überbrückt die App Unterbrechungen nur, solange die Seite offen bleibt. Projekte liegen dafür unverschlüsselt im Browser des Geräts, bis man sich abmeldet; Geräte sollten deshalb gesperrt sein.
- **Datenbank-Passwort:** Die Datenbank ist nur für die App erreichbar. Ein eigenes Passwort setzen Sie vor dem ersten Start als `DB_PASSWORT` in einer Datei `.env` (nur Buchstaben und Ziffern). Später müsste es auch in der Datenbank geändert werden.
- **Zu viele Versuche:** Nach zehn falschen Passwörtern für ein Konto ist die Anmeldung von diesem Anschluss aus 15 Minuten gesperrt, nach 100 Versuchen von überall. Ein Neustart der App hebt das auf.
- **Große Projekte:** Freigaben und Protokolle rechnet der Server höchstens 15 Sekunden lang, damit andere weiterarbeiten können.
- **Rechte des Containers:** Die App läuft ohne Sonderrechte mit schreibgeschütztem Dateisystem und schreibt nur nach `/sicherung`.
- **Einrichtungscode:** lässt sich mit `EINRICHTUNGSCODE` in `.env` vorgeben.
- **Projekte aus dem Browser:** Nach der Anmeldung bietet die Startseite an, sie zu übernehmen. Dafür muss die App unter derselben Adresse laufen wie zuvor. Sonst einzeln „Als Datei sichern“ und auf dem Server „Projektdatei öffnen“.
- **Mehrere Firmen aus früheren Versionen:** Bis 0.44.0 konnte ein Server mehrere Firmen verwalten. Vorhandene bleiben getrennt und nutzbar, neue lassen sich nicht anlegen, gesperrte nicht mehr entsperren. Empfohlen ist je Betrieb ein eigener Server; jede Firma kann dafür ihre Daten herunterladen und die Projekte dort öffnen.
- **Alle Daten mitnehmen:** Admins laden unter „Nutzer verwalten“ ein ZIP-Archiv mit allen Projekten, freigegebenen Versionen, abgeschlossenen Dokumenten und Einstellungen. Projekte lassen sich wieder öffnen, Konten, Versionen und abgeschlossene Dokumente nur lesen.
- **Passwort vergessen:** Ein Admin erzeugt unter „Nutzer verwalten“ einen Passwort-Link. Jede Firma sollte deshalb zwei Admins haben. Mit eingerichtetem E-Mail-Versand geht es auch ohne Admin.
- **Eigene Grenzwerte:** am einfachsten in der App, siehe [Grenzwerte](grenzwerte.md).
- **Eigene Regeldatei**, gilt ohne eigene Werte in der App: in `compose.yaml` unter `volumes` die Zeile mit `regeln.json` einkommentieren. Aufbau siehe [Rechenkern](rechenkern.md#regeldatei). Prüfprotokolle verlangen darin seit 0.27.0 `stand` und `freigabe`.
- **Geänderte Version anbieten:** Die AGPL-3.0 verlangt, dass deren Nutzer an den geänderten Quellcode kommen. Den Link auf der Startseite setzen Sie beim Bauen: `docker build --build-arg QUELLCODE_URL=https://… .`

## Demo auf GitHub Pages

`.github/workflows/demo.yml` veröffentlicht den Stand von `main`. Einmalig nötig: in den Einstellungen des
Repos unter „Pages“ als Quelle „GitHub Actions“ wählen. Die Demo hat keinen Server und keine Anmeldung.

## Neue Version veröffentlichen (für Betreuer des Repos)

1. Version in `package.json` und `CHANGELOG.md` eintragen.
2. Den Stand mit `v` und Versionsnummer markieren, zum Beispiel `v0.3.0`, und die Markierung hochladen.
3. GitHub testet, baut und veröffentlicht das Image (`.github/workflows/docker.yml`) und hängt den Windows-Installer an das Release (`.github/workflows/windows.yml`).
4. Beim ersten Mal das Paket in den Paketeinstellungen auf GitHub auf „Public“ stellen, falls es privat angelegt wurde.
