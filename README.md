# Elektroplaner

Web-App für die Elektroplanung von Wohnungen und Häusern: Grundriss anlegen, Geräte
setzen, Leitungen ziehen, Dimensionierung prüfen.

> ⚠️ **Nicht für echte Anlagen verwenden.** Alle Grenzwerte sind erfundene Platzhalter.
> Auch mit echten Werten ersetzt die App keine Fachprüfung; die Verantwortung für die
> Anlage bleibt bei der Elektrofachkraft.

## Starten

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
| 3 | Verteiler | offen |
| 4 | Unterlagen als PDF | offen |
| 5 | Server, Nutzer, Teilen, Docker | offen |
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

## Lizenz

Noch nicht festgelegt. Bis dahin sind alle Rechte vorbehalten.
