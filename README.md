# Elektroplaner

**[▶ Mit der Beispielwohnung starten](https://deepredstar.github.io/epa/?demo)** – ohne Installation und Anmeldung, die Daten bleiben in Ihrem Browser.

| Weg | Für wen | Installation | Umfang |
| --- | --- | --- | --- |
| [Im Browser](https://deepredstar.github.io/epa/) | alle, zum Ausprobieren | keine, auf Wunsch [als App](docs/testen.md#als-app-installieren) | Planung, Unterlagen, Protokolle als Entwurf |
| [Windows-Programm](docs/windows.md) | einzelne Betriebe mit einem PC | Setup öffnen | dazu Konten, eigene Grenzwerte, abgeschlossene Protokolle |
| [Mit Docker](#selbst-hosten) | ein Betrieb mit eigenem Server | Docker | dazu Einladen, Teilen und Kundenlinks, für mehrere Personen und Geräte |

Tester sind willkommen: [So können Sie helfen](docs/testen.md).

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

Danach <http://localhost:8080> öffnen und mit dem Einrichtungscode aus `docker compose logs elektroplaner` das erste Konto anlegen. Mehr dazu: [Selbst hosten](docs/selbst-hosten.md).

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
| `npm run build` | Typprüfung, fertige App in `dist/` und Server in `dist-server/` |
| `npm run build:desktop` | zusätzlich den Server für das Windows-Programm |
| `npm start` | gebauten Server starten, mit `DATABASE_URL` samt Anmeldung |
| `npm run preview` | fertige App lokal ansehen |

## Stand

| Etappe | Inhalt | Stand |
| --- | --- | --- |
| 1 | Prototyp: Räume, 3D, Geräte, Leitungen, Längen | fertig |
| 2 | Rechenkern: Querschnitt, Absicherung, Spannungsfall | fertig, mit Platzhalterwerten |
| 3 | Verteiler: Automatik, Belegung von Hand, Prüfung | fertig, mit Platzhalterwerten |
| 4 | Unterlagen: Installationsplan, Verteilerplan, Materialliste | fertig, mit Platzhalterwerten |
| 5 | Server, Nutzer, Teilen, Docker | fertig |
| 6 | Mehrere Geschosse, Unterverteiler, IFC-Import | fertig |
| 7 | Kataloge und Preise | offen |
| 8 | [Schaltungen](docs/schaltungen.md) und Adernzahl | fertig, mit Platzhalterwerten |
| 9 | [Großverbraucher und Motoren](docs/grossverbraucher.md), eigene Vorlagen | fertig, mit Platzhalterwerten |
| 10 | [Hausanschluss](docs/hausanschluss.md), Leistungsbilanz, Abschaltung, Kurzschluss | fertig, mit Platzhalterwerten |
| 11 | [Bestandsaufnahme](docs/bestand.md), Umbau, Befunde, Fotos, Arbeiten ohne Netz | fertig |
| 12 | [Protokolle](docs/protokolle.md), Unterschrift, unveränderliche Ablage, Archiv | fertig, Prüfprotokoll erst mit echten Regelwerten |
| 13 | [Räume, Bäder, Außenbereich](docs/raeume.md), Erdkabel | fertig, mit Platzhalterwerten |
| 14 | [Wallbox, Photovoltaik, Speicher](docs/energie.md), Lastmanagement, Anmeldungen | fertig, mit Platzhalterwerten |
| 15 | [Rollladen, Smart-Home](docs/schaltungen.md), [Daten, Sprechanlage, Bus, Melder](docs/datennetz.md) | fertig, mit Platzhalterwerten |
| 16 | [Kabelmanagement](docs/kabel.md): Kabelliste, Kanäle, Durchführungen, Etiketten | fertig, mit Platzhalterwerten |
| 17 | [Erdung, Schutzgeräte, Ausstattung, Ebenen](docs/schutz.md) | fertig, mit Platzhalterwerten |
| 18 | [Dimmer, Melder, Zeitschaltung, Stromlaufpläne](docs/schaltungen.md), [Vorrangschaltung](docs/grossverbraucher.md) | fertig, mit Platzhalterwerten |
| 19 | [Wohnungen, Zähler und Hausanschluss im Plan](docs/hausanschluss.md) | fertig, mit Platzhalterwerten |
| 20 | [Wiederkehrende Prüfung, Checkliste vor Arbeitsbeginn, Kundenmappe](docs/protokolle.md), [Wände im Umbau](docs/bestand.md), [freigegebene Regeldatei](docs/rechenkern.md#regeldatei) | fertig |
| 21 | [Angebot und Aufmaß](docs/unterlagen.md#angebot-und-aufmaß) | fertig |
| 22 | [Messwerte einlesen](docs/protokolle.md#messwerte-einlesen), [Lageplan](docs/unterlagen.md#lageplan), [Schwimmbecken und Sauna](docs/raeume.md#schwimmbecken-und-sauna) | fertig, mit Platzhalterwerten |
| 23 | [Nachträge mit Zustimmung des Kunden](docs/unterlagen.md#nachtrag-mit-zustimmung-des-kunden) | fertig, nur mit eigenem Server |
| 24 | [Gleichstromseite der Photovoltaik, Ersatzbetrieb](docs/energie.md#gleichstromseite) | fertig, mit Platzhalterwerten |
| 25 | [Seite für eigene Grenzwerte](docs/grenzwerte.md) | fertig, Freigabe nur mit eigenem Server |
| 26 | [Smart-Home-Systeme](docs/schaltungen.md#systeme), Prüferlaubnis für Meister | fertig |
| 27 | [Datennetz mit Kupfer, Glasfaser und Patchfeldern](docs/datennetz.md#leitungen-dosen-und-patchfelder) | fertig, mit Platzhalterwerten |
| 28 | [Messprotokoll für Datenleitungen](docs/protokolle.md#messprotokoll-datennetz) | fertig, Abschluss erst mit echten Regelwerten |
| 29 | [Projektdatei, Installation als App, Rückmeldung](docs/testen.md) | fertig |
| 30 | [Windows-Programm](docs/windows.md) | fertig, auf Büro-PCs noch nicht erprobt |
| 31 | [Zusammengefasste Stromkreise, Anzahl der FI, Selektivität](docs/verteiler.md) | fertig, Platzhalterwerte |
| 32 | Leitungen nur waagerecht und senkrecht, Höhen der Steckdosen je Projekt | fertig |
| 33 | [Baustelle: Wandansichten, Schlitze, Beschriftung, Bautagebuch](docs/baustelle.md) | fertig |
| 34 | [Bauform der Wände, Steckdosen mit eigenem Stromkreis](docs/baustelle.md), [Leitungen von Hand führen](docs/kabel.md#leitungen-von-hand-führen) | fertig |
| 35 | [Produktlager mit Selektivitätstabellen](docs/produktlager.md), [Richtwerte ohne Freigabe](docs/grenzwerte.md#richtwerte-ohne-freigabe) | fertig, Daten der Hersteller selbst laden |
| 36 | [Übergabe an Handwerkersoftware als GAEB, Excel und CSV](docs/unterlagen.md#übergabe-an-handwerkersoftware) | fertig, Einlesen in Handwerkerprogramme noch nicht erprobt |
| 37 | [Einpoliger Stromlaufplan der ganzen Anlage](docs/unterlagen.md#stromlaufplan-der-ganzen-anlage), [Prüfbogen für Grenzwerte](docs/grenzwerte.md#prüfbogen-auf-papier) | fertig, Darstellung noch nicht fachlich abgenommen |
| 38 | [Automatische Sicherung, Überwachung, zweiter Faktor](docs/selbst-hosten.md#daten-sichern), [Telemetrie mit Zustimmung](docs/telemetrie.md) | fertig, Telemetrie noch ohne Empfänger |
| 39 | [Sicherheitsprüfung mit Korrekturen](docs/sicherheit.md) | fertig, Prüfung durch Außenstehende steht aus |
| 40 | [Installationsplan als DXF für CAD-Programme](docs/unterlagen.md#zeichnung-für-cad-programme) | fertig, in AutoCAD noch nicht erprobt |
| 41 | [KNX-Gruppenadressen für die ETS](docs/schaltungen.md#knx-gruppenadressen-für-die-ets) | gebaut, Import in die ETS noch nicht erprobt |
| offen | [Noch nicht gebaute Punkte](docs/erweiterungskonzept.md#noch-nicht-gebaut) | Konzept |

Mit Server liegen Projekte zentral, ohne Anmeldung nur im Browser (localStorage). DWG-Dateien bitte als DXF speichern.
Den Installationsplan gibt die App auch als DXF aus.
Gebäudemodelle liest die App als IFC, [Einzelheiten](docs/etappe-6.md#ifc-import-im-einzelnen).

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `src/modell` | Projektdaten, Geometrie, Leitungswege, Stromkreise |
| `src/rechnen` | Rechenkern und Aufbau der Regeldatei |
| `src/import` | IFC, DXF, PDF, Bilder, Wanderkennung |
| `server` | Schnittstelle, Datenbank und Auslieferung |
| `desktop` | Windows-Programm |
| `src/ui` | Plan, 3D-Ansicht, Seitenleiste, Startseite |
| `public/regeln` | austauschbare Regeldatei mit den Grenzwerten |
| `tests` | automatische Tests |

`modell` und `rechnen` kennen die Oberfläche nicht; der Server prüft damit eingehende Projekte.

## Dokumentation

- [Mittesten](docs/testen.md)
- [Änderungsprotokoll](CHANGELOG.md)
- [Konzept, technischer Teil](docs/konzept.md)
- [Räume, Bäder und Außenbereich](docs/raeume.md)
- [Energie](docs/energie.md)
- [Daten, Sprechanlage, Bus und Melder](docs/datennetz.md)
- [Kabelmanagement](docs/kabel.md)
- [Eigene Grenzwerte eintragen und freigeben](docs/grenzwerte.md)
- [Erdung, Schutzgeräte und Ausstattung](docs/schutz.md)
- [Protokolle und Nachweise](docs/protokolle.md)
- [Erweiterungskonzept](docs/erweiterungskonzept.md)
- [Rechenkern und Regeldatei](docs/rechenkern.md)
- [Verteiler](docs/verteiler.md)
- [Schaltungen](docs/schaltungen.md)
- [Großverbraucher und Motoren](docs/grossverbraucher.md)
- [Hausanschluss](docs/hausanschluss.md)
- [Bestandsaufnahme](docs/bestand.md)
- [Unterlagen](docs/unterlagen.md)
- [Etappe 5: Entscheidungen und Plan](docs/etappe-5.md)
- [Etappe 6: Entscheidungen und Plan](docs/etappe-6.md)
- [Windows-Programm](docs/windows.md)
- [Selbst hosten mit Docker](docs/selbst-hosten.md)
- [Telemetrie](docs/telemetrie.md)
- [Sicherheitsprüfung](docs/sicherheit.md), [Lücken melden](SECURITY.md)

## Lizenz

[AGPL-3.0](LICENSE): Jeder darf die App nutzen, selbst hosten, ändern und weitergeben. Wer eine geänderte
Version weitergibt oder als Webdienst anbietet, muss deren Quellcode offenlegen. Ohne Gewähr.
Fremde Bausteine stehen in [public/lizenzen.txt](public/lizenzen.txt).
