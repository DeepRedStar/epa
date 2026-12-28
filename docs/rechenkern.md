# Rechenkern

Berechnet für jeden Stromkreis Betriebsstrom, Sicherung, Querschnitt und Spannungsfall und
bewertet das Ergebnis je Leitung. Code: `src/rechnen`, Tests: `tests/rechnen.test.ts`.

> ⚠️ Die Rechenregeln sind noch nicht von einer Elektrofachkraft abgenommen und nicht an den
> gültigen Normausgaben geprüft.

## Rechenweg

**Stromkreis:** Jede Leitung, die am Verteiler beginnt, bildet mit allem dahinter einen Stromkreis.
Querschnitt, Sicherung und Verlegeart gelten für den ganzen Stromkreis.

**Betriebsstrom** aus der Leistung P und der Gleichzeitigkeit g:

- einphasig: `I = P / (230 V · cos φ)`
- dreiphasig: `I = P / (√3 · 400 V · cos φ)`
- `Ib = g · Summe aller I`

Schalter haben keine eigene Leistung.

**Überlastschutz:** `Ib ≤ In ≤ Iz`, mit `Iz = Tabellenwert · Faktor Temperatur · Faktor Häufung`.
Sobald ein Verbraucher dreiphasig ist, gilt die Spalte für drei belastete Adern.

**Spannungsfall:** Jedes Teilstück trägt den Strom aller Geräte dahinter. Die Werte addieren sich vom
Verteiler bis zum Ende.

- einphasig: `ΔU = 2 · I · l · cos φ / (κ · A)`, bezogen auf 230 V
- dreiphasig: `ΔU = √3 · I · l · cos φ / (κ · A)`, bezogen auf 400 V

Die Länge ist der reine Weg im Plan ohne Materialzuschlag.

**Automatik:** Sie nimmt die kleinste Sicherung, die Ib und den Mindestnennstrom abdeckt, und dann den
kleinsten Querschnitt, der Belastbarkeit und Spannungsfall einhält. Beides lässt sich an der Leitung fest vorgeben.

**Häufung:** Sie wird aus dem Plan ermittelt. Stromkreise gelten als gehäuft, wenn sie zusammen mehr als
`haeufungAbLaenge` Meter denselben Weg nehmen. Der Wert lässt sich überschreiben.

## Bewertung

| Stufe | Wann |
| --- | --- |
| In Ordnung | alle Bedingungen erfüllt |
| Prüfen | Spannungsfall nahe an der Grenze, Leistung eines Großgeräts fehlt, Leitung ohne Weg, kein Verbraucher, ein- und dreiphasig gemischt |
| Nicht zulässig | Überlastschutz verletzt, Spannungsfall zu hoch oder Wert außerhalb der Tabellen |

## Noch nicht geprüft

- Abschaltbedingung (Schleifenimpedanz)
- besondere Regeln für Bäder
- Kurzschlussschutz
- Aufteilung einphasiger Verbraucher auf die Außenleiter

## Offene Fragen an die fachliche Abnahme

1. Soll der Spannungsfall von Steckdosenkreisen mit dem Betriebsstrom oder mit dem Nennstrom der Sicherung gerechnet werden? Heute: Betriebsstrom, das ergibt kleinere Werte.
2. Welche Leistung ist je Steckdose anzunehmen? Heute: ein Platzhalter.
3. Ab welcher gemeinsamen Strecke zählt Häufung?
4. Welche Verlegearten fehlen im Alltag? Heute: A2, B2 und C.

## Regeldatei

`public/regeln/regeln.json` enthält alle Grenzwerte. Die App lädt sie beim Start; in der gebauten App
liegt sie unter `dist/regeln/regeln.json` und lässt sich ohne neuen Build austauschen. Ist sie fehlerhaft,
rechnet die App nicht und nennt den Fehler.

| Feld | Bedeutung |
| --- | --- |
| `platzhalter` | `true` blendet den Warnhinweis ein. Erst nach fachlicher Prüfung auf `false` setzen |
| `quelle` | Herkunft der Werte |
| `leitfaehigkeit` | κ in m/(Ω·mm²) |
| `spannung` | Bezugsspannungen in V |
| `querschnitte`, `nennstroeme` | auswählbare Werte, aufsteigend |
| `strombelastbarkeit` | je Verlegeart ein Wert in A pro Querschnitt, für zwei und drei belastete Adern |
| `temperatur`, `haeufung` | Zeilen `[bis einschließlich, Faktor]` |
| `haeufungAbLaenge` | gemeinsame Strecke in m, ab der Häufung zählt |
| `spannungsfall` | Grenze in % und Anteil, ab dem gewarnt wird |
| `mindestNennstrom` | kleinste automatisch gewählte Sicherung in A |
| `annahmeLeistung` | Leistung in W für Geräte ohne Angabe |
| `verteiler` | FI-Pflicht je Geräteart, FI-Nennströme, Höchst- und Mindestzahlen, Reihengröße, Reserve |

**Echte Normwerte gehören nie in dieses Repo.** Dateien mit der Endung `.lokal.json` ignoriert Git.
