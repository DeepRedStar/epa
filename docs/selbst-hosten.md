# Selbst hosten mit Docker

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
und lädt weitere Nutzer und Firmen über Links ein. Ein E-Mail-Versand ist dafür nicht nötig.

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

## E-Mail und offene Registrierung

Beides ist freiwillig. Die Werte stehen in einer Datei `.env` neben der `compose.yaml` und gelten nach `docker compose up -d`:

```bash
APP_URL=https://plan.example.org
SMTP_URL=smtp://nutzer:passwort@mail.example.org:587
MAIL_ABSENDER=elektroplaner@example.org
REGISTRIERUNG=offen
HINTER_PROXY=ja
IMPRESSUM_URL=https://example.org/impressum
DATENSCHUTZ_URL=https://example.org/datenschutz
```

| Wert | Bedeutung |
| --- | --- |
| `APP_URL` | Adresse, unter der Nutzer die App öffnen; steht in den E-Mails |
| `SMTP_URL` | Zugang zum Mailserver, `smtp://` mit Port 587 oder `smtps://` mit Port 465. Sonderzeichen im Passwort als Prozentzeichen-Code, zum Beispiel `%40` für `@` |
| `MAIL_ABSENDER` | Absenderadresse; der Mailserver muss sie erlauben |
| `REGISTRIERUNG` | `offen`: Jeder darf eine eigene Firma anlegen. Leer: nur auf Einladung |
| `HINTER_PROXY` | `ja`, wenn ein Reverse-Proxy davor steht, der `X-Forwarded-For` ergänzt. Ohne Proxy leer lassen, sonst lassen sich die Begrenzungen umgehen |
| `IMPRESSUM_URL`, `DATENSCHUTZ_URL` | Links auf Anmeldeseite, Startseite und Kundenansicht |
| `ZEITSTEMPEL_URL` | Adresse eines Zeitstempeldienstes nach RFC 3161. Er bekommt nur die Prüfsumme. Leer: aus |
| `SPEICHER_JE_FIRMA_MB` | Höchstmenge an Plänen und Fotos je Firma in Megabyte, zum Beispiel `2000`. Leer: unbegrenzt |

`APP_URL`, `SMTP_URL` und `MAIL_ABSENDER` gehören zusammen. Damit gibt es auch „Passwort vergessen“. Ob der
Versand klappt, steht nach dem Start im Protokoll.

Wer die Registrierung öffnet, bietet einen öffentlichen Dienst an und ist für Impressum, Datenschutz und die Daten
der Nutzer verantwortlich. Unter „Nutzer verwalten“ sieht der Betreiber alle Firmen und kann sie sperren.

## Daten sichern

Alle Projekte und Konten liegen in der Datenbank. Sichern:

```bash
docker compose exec -T datenbank pg_dump -U elektroplaner --clean --if-exists elektroplaner > sicherung.sql
```

Zurückspielen, ersetzt den heutigen Stand:

```bash
docker compose exec -T datenbank psql -U elektroplaner elektroplaner < sicherung.sql
```

`docker compose down` behält die Daten, `docker compose down -v` löscht sie.

## Was Sie wissen sollten

- **HTTPS:** Außerhalb des eigenen Netzes gehört ein Reverse-Proxy mit HTTPS davor, sonst laufen Passwörter unverschlüsselt. Er muss `Host` unverändert und `X-Forwarded-Proto` weitergeben. Setzen Sie dann auch `HINTER_PROXY=ja`.
- **Arbeiten ohne Netz:** Starten ohne Verbindung geht nur mit HTTPS, das verlangen die Browser. Ohne HTTPS überbrückt die App Unterbrechungen nur, solange die Seite offen bleibt. Projekte liegen dafür unverschlüsselt im Browser des Geräts, bis man sich abmeldet; Geräte sollten deshalb gesperrt sein.
- **Datenbank-Passwort:** Die Datenbank ist nur für die App erreichbar. Ein eigenes Passwort setzen Sie vor dem ersten Start als `DB_PASSWORT` in einer Datei `.env` (nur Buchstaben und Ziffern). Später müsste es auch in der Datenbank geändert werden.
- **Einrichtungscode:** lässt sich mit `EINRICHTUNGSCODE` in `.env` vorgeben.
- **Projekte aus dem Browser:** Nach der Anmeldung bietet die Startseite an, sie zu übernehmen. Dafür muss die App unter derselben Adresse laufen wie zuvor. Sonst einzeln „Als Datei sichern“ und auf dem Server „Projektdatei öffnen“.
- **Passwort vergessen:** Ein Admin erzeugt unter „Nutzer verwalten“ einen Passwort-Link. Jede Firma sollte deshalb zwei Admins haben. Mit eingerichtetem E-Mail-Versand geht es auch ohne Admin.
- **Eigene Grenzwerte:** am einfachsten in der App, siehe [Grenzwerte](grenzwerte.md).
- **Eigene Regeldatei**, gilt für alle Firmen ohne eigene Werte: in `compose.yaml` den Abschnitt `volumes` einkommentieren. Aufbau siehe [Rechenkern](rechenkern.md#regeldatei). Prüfprotokolle verlangen darin seit 0.27.0 `stand` und `freigabe`.
- **Geänderte Version anbieten:** Die AGPL-3.0 verlangt, dass deren Nutzer an den geänderten Quellcode kommen. Den Link auf der Startseite setzen Sie beim Bauen: `docker build --build-arg QUELLCODE_URL=https://… .`

## Demo auf GitHub Pages

`.github/workflows/demo.yml` veröffentlicht den Stand von `main`. Einmalig nötig: in den Einstellungen des
Repos unter „Pages“ als Quelle „GitHub Actions“ wählen. Die Demo hat keinen Server und keine Anmeldung.

## Neue Version veröffentlichen (für Betreuer des Repos)

1. Version in `package.json` und `CHANGELOG.md` eintragen.
2. Den Stand mit `v` und Versionsnummer markieren, zum Beispiel `v0.3.0`, und die Markierung hochladen.
3. GitHub testet, baut und veröffentlicht das Image (`.github/workflows/docker.yml`) und hängt den Windows-Installer an das Release (`.github/workflows/windows.yml`).
4. Beim ersten Mal das Paket in den Paketeinstellungen auf GitHub auf „Public“ stellen, falls es privat angelegt wurde.
