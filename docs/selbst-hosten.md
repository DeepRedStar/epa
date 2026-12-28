# Selbst hosten mit Docker

Benötigt Docker mit Compose. Das Image läuft auf PCs und Servern (amd64) sowie auf ARM-Geräten wie dem Raspberry Pi mit 64 Bit.

## Starten

```bash
git clone https://github.com/DeepRedStar/epa.git
```

```bash
cd epa && docker compose up -d
```

Danach ist die App unter <http://localhost:8080> erreichbar. Gibt es noch kein fertiges Image,
baut Compose es aus dem Quellcode. Ein anderer Port geht so:

```bash
PORT=9000 docker compose up -d
```

Ohne Repo, sobald eine Version veröffentlicht ist:

```bash
docker run -d --name elektroplaner --restart unless-stopped -p 8080:8080 ghcr.io/deepredstar/epa:latest
```

## Aktualisieren

```bash
git pull && docker compose pull --ignore-buildable && docker compose up -d --build
```

## Was Sie wissen sollten

- **Projekte liegen im Browser, nicht auf dem Server.** Jeder Browser hat eigene Projekte; wer die Browserdaten löscht, löscht sie mit. Gemeinsame Projekte kommen mit Etappe 5.
- **Keine Anmeldung.** Wer die Adresse erreicht, kann die App öffnen. Für den Zugriff aus dem Internet gehört ein Reverse-Proxy mit HTTPS und Zugangsschutz davor.
- **Eigene Regeldatei:** in `compose.yaml` den Abschnitt `volumes` einkommentieren. Aufbau siehe [Rechenkern](rechenkern.md#regeldatei).
- **Geänderte Version anbieten:** Die AGPL-3.0 verlangt, dass deren Nutzer an den geänderten Quellcode kommen. Den Link auf der Startseite setzen Sie beim Bauen: `docker build --build-arg QUELLCODE_URL=https://… .`

## Neue Version veröffentlichen (für Betreuer des Repos)

1. Version in `package.json` und `CHANGELOG.md` eintragen.
2. Den Stand mit `v` und Versionsnummer markieren, zum Beispiel `v0.3.0`, und die Markierung hochladen.
3. GitHub testet, baut und veröffentlicht das Image (`.github/workflows/docker.yml`).
4. Beim ersten Mal das Paket in den Paketeinstellungen auf GitHub auf „Public“ stellen, falls es privat angelegt wurde.
