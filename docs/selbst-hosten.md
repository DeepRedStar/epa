# Selbst hosten mit Docker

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
und lädt weitere Nutzer und Firmen über Links ein. Ein Mailversand ist nicht nötig.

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

- **HTTPS:** Außerhalb des eigenen Netzes gehört ein Reverse-Proxy mit HTTPS davor, sonst laufen Passwörter unverschlüsselt. Er muss `Host` unverändert und `X-Forwarded-Proto` weitergeben.
- **Datenbank-Passwort:** Die Datenbank ist nur für die App erreichbar. Ein eigenes Passwort setzen Sie vor dem ersten Start als `DB_PASSWORT` in einer Datei `.env` (nur Buchstaben und Ziffern). Später müsste es auch in der Datenbank geändert werden.
- **Einrichtungscode:** lässt sich mit `EINRICHTUNGSCODE` in `.env` vorgeben.
- **Projekte aus dem Browser:** Nach der Anmeldung bietet die Startseite an, sie zu übernehmen. Dafür muss die App unter derselben Adresse laufen wie zuvor.
- **Passwort vergessen:** Ein Admin erzeugt unter „Nutzer verwalten“ einen Passwort-Link. Jede Firma sollte deshalb zwei Admins haben.
- **Eigene Regeldatei:** in `compose.yaml` den Abschnitt `volumes` einkommentieren. Aufbau siehe [Rechenkern](rechenkern.md#regeldatei).
- **Geänderte Version anbieten:** Die AGPL-3.0 verlangt, dass deren Nutzer an den geänderten Quellcode kommen. Den Link auf der Startseite setzen Sie beim Bauen: `docker build --build-arg QUELLCODE_URL=https://… .`

## Demo auf GitHub Pages

`.github/workflows/demo.yml` veröffentlicht den Stand von `main`. Einmalig nötig: in den Einstellungen des
Repos unter „Pages“ als Quelle „GitHub Actions“ wählen. Die Demo hat keinen Server und keine Anmeldung.

## Neue Version veröffentlichen (für Betreuer des Repos)

1. Version in `package.json` und `CHANGELOG.md` eintragen.
2. Den Stand mit `v` und Versionsnummer markieren, zum Beispiel `v0.3.0`, und die Markierung hochladen.
3. GitHub testet, baut und veröffentlicht das Image (`.github/workflows/docker.yml`).
4. Beim ersten Mal das Paket in den Paketeinstellungen auf GitHub auf „Public“ stellen, falls es privat angelegt wurde.
