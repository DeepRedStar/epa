# Produktlager

Schutzgeräte der Hersteller mit Nennstrom, Kennlinie, Schaltvermögen und Artikelnummer, dazu ihre Selektivitätstabellen. Zu finden
auf der Startseite. Code: `src/modell/katalog.ts`, `src/import/katalogdatei.ts`, `src/ui/lager.ts`, Tests: `tests/katalog.test.ts`.

Mitgeliefert ist nur ein erfundenes Beispiel. Tabellen und Kataloge der Hersteller sind urheberrechtlich geschützt und gehören
nicht in dieses Repo. Geladene Dateien bleiben auf dem Gerät und sind nicht für die ganze Firma sichtbar.

## Daten laden

| Datei | Produkte | Selektivitätstabellen |
| --- | --- | --- |
| Katalogdatei der App (JSON) | ja | ja |
| BMEcat mit ETIM-Merkmalen (XML) | Leitungsschutzschalter, Klasse EC000042 | nein |
| CSV | ja | nein |

- Mehrere Dateien ergänzen sich. Gleiche Artikelnummern und Tabellen werden ersetzt.
- **BMEcat** geben Hersteller und Großhandel an ihre Kunden ab. Die Kennlinie liest die App aus der Bezeichnung, etwa „B16“.
- **CSV** braucht die Spalten `hersteller;reihe;art;in`, möglich sind auch `kennlinie;pole;ka;te;nr;name`. Arten sind `ls`, `sicherung`, `sls` und `fi`.

Eine direkte Abfrage beim Hersteller gibt es nicht. Eine frei nutzbare Schnittstelle mit Selektivitätswerten ist uns nicht bekannt,
bekannte Produktschnittstellen verlangen einen Zugang als Partner.

## Selektivität prüfen

Im Schritt „Verteiler“ je Einbauort die Baureihe wählen. Die App sucht die Tabelle für beide Geräte und vergleicht die Grenze mit
dem höchsten Kurzschlussstrom am Hauptverteiler.

| Tabelle | Bewertung |
| --- | --- |
| voll selektiv, oder Grenze mindestens so hoch wie der Kurzschlussstrom | in Ordnung |
| Grenze kleiner, keine Selektivität, kein Wert oder keine Tabelle | prüfen |
| Kurzschlussstrom nicht eingetragen | prüfen, mit Angabe der Grenze |

- Ohne gewählte Kennlinie rechnet die App mit B und schreibt das dazu.
- Hinter einem Unterverteiler ist der Kurzschlussstrom kleiner. Gerechnet wird trotzdem mit dem am Hauptverteiler, also vorsichtig.
- Der [Vergleich der Nennströme](verteiler.md#selektivität) steht weiter darüber. Maßgebend ist die Tabelle.
- Die Materialliste nennt die Artikelnummer, wenn das Produktlager sie für Baureihe, Nennstrom, Kennlinie und Polzahl kennt.

## Katalogdatei

```json
{
  "quelle": "Woher die Daten stammen",
  "produkte": [{ "h": "Hersteller", "r": "Reihe", "art": "ls", "In": 16, "kennlinie": "B", "pole": 1, "kA": 5, "te": 1, "nr": "Artikelnummer" }],
  "tabellen": [{
    "vorn": { "h": "Hersteller", "r": "Sicherung", "In": [50, 63] },
    "hinten": { "h": "Hersteller", "r": "Reihe", "kennlinie": "B" },
    "zeilen": [{ "In": 16, "kA": [1, "T"] }],
    "quelle": "Druckschrift, Ausgabe, Seite"
  }]
}
```

`kA` hat je Nennstrom davor einen Wert: Grenze in kA, `"T"` für volle Selektivität, `0` für keine und `null` für keine Angabe.

## Offene Fragen

1. Sollen alle in der Firma dasselbe Produktlager nutzen? Heute liegt es je Gerät.
2. Gibt es Zugangsdaten für eine Schnittstelle eines Herstellers oder Großhändlers?
