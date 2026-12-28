# Elektroplaner

**[▶ Demo im Browser öffnen](https://deepredstar.github.io/epa/?demo)** – ohne Installation und Anmeldung, die Daten bleiben in Ihrem Browser.

Web-App für die Elektroplanung von Wohnungen und Häusern: Grundriss anlegen, Geräte
setzen, Leitungen ziehen, Dimensionierung prüfen.

![Beispielwohnung mit Plan, 3D-Ansicht und Prüfung der Stromkreise](docs/bilder/planung.png)

> ⚠️ **Nicht für echte Anlagen verwenden.** Alle Grenzwerte sind erfundene Platzhalter.
> Auch mit echten Werten ersetzt die App keine Fachprüfung; die Verantwortung für die
> Anlage bleibt bei der Elektrofachkraft.

## Selbst hosten

Mit Docker, aus dem Ordner des Repos:

```bash
docker compose up -d
```

Danach <http://localhost:8080> öffnen. Mehr dazu: [Selbst hosten](docs/selbst-hosten.md).

## Entwickeln

Benötigt Node.js 22 oder neuer.

```bash
npm install
npm run dev
```

| Befehl | Zweck |
| --- | --- |
| `npm run dev` | Entwicklungsserver |
| `npm test` | automatische Tests |
| `npm run build` | Typprüfung und fertige App in `dist/` |
| `npm run preview` | fertige App lokal ansehen |

## Stand

| Etappe | Inhalt | Stand |
| --- | --- | --- |
| 1 | Prototyp: Räume, 3D, Geräte, Leitungen, Längen | fertig |
| 2 | Rechenkern: Querschnitt, Absicherung, Spannungsfall | fertig, mit Platzhalterwerten |
| 3 | Verteiler: Automatik, Belegung von Hand, Prüfung | fertig, mit Platzhalterwerten |
| 4 | Unterlagen: Installationsplan, Verteilerplan, Materialliste | fertig, mit Platzhalterwerten |
| 5 | Server, Nutzer, Teilen, Docker | Docker-Paket fertig, Rest offen |
| 6 | IFC-Import | offen |
| 7 | Kataloge und Preise | offen |

Projekte liegen vorerst nur im Browser (localStorage). DWG-Dateien bitte als DXF speichern.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `src/modell` | Projektdaten, Geometrie, Leitungswege, Stromkreise |
| `src/rechnen` | Rechenkern und Aufbau der Regeldatei |
| `src/import` | DXF, PDF, Bilder, Wanderkennung |
| `src/ui` | Plan, 3D-Ansicht, Seitenleiste, Startseite |
| `public/regeln` | austauschbare Regeldatei mit den Grenzwerten |
| `tests` | automatische Tests |

`modell` und `rechnen` kennen die Oberfläche nicht und laufen später auch auf dem Server.

## Dokumentation

- [Änderungsprotokoll](CHANGELOG.md)
- [Konzept, technischer Teil](docs/konzept.md)
- [Rechenkern und Regeldatei](docs/rechenkern.md)
- [Verteiler](docs/verteiler.md)
- [Unterlagen](docs/unterlagen.md)
- [Etappe 5: Entscheidungen und Plan](docs/etappe-5.md)
- [Selbst hosten mit Docker](docs/selbst-hosten.md)

## Lizenz

[AGPL-3.0](LICENSE): Jeder darf die App nutzen, selbst hosten, ändern und weitergeben. Wer eine geänderte
Version weitergibt oder als Webdienst anbietet, muss deren Quellcode offenlegen. Ohne Gewähr.
Fremde Bausteine stehen in [public/lizenzen.txt](public/lizenzen.txt).
