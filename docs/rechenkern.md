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

Die Länge ist der reine Weg im Plan ohne Materialzuschlag. Leitungen laufen nur waagerecht und senkrecht, an der Decke im rechten Winkel zur Wand.
Deckenleuchten erreicht die App geradeaus von bis zu vier Wänden, Leuchten im selben Raum direkt untereinander. Durch eine
Wand führt an der Decke kein Weg, die Leitung geht dann in der Zone an der Wand hindurch.

**Automatik:** Sie nimmt die kleinste Sicherung, die Ib und den Mindestnennstrom abdeckt, und dann den
kleinsten Querschnitt, der Belastbarkeit und Spannungsfall einhält. Beides lässt sich an der Leitung fest vorgeben.

**Häufung:** Sie wird aus dem Plan ermittelt. Stromkreise gelten als gehäuft, wenn sie zusammen mehr als
`haeufungAbLaenge` Meter denselben Weg nehmen. Der Wert lässt sich überschreiben.

## Höchstlast je Raum

Code: `src/rechnen/raumlast.ts`. Für jeden Raum gilt die höchste Leistung, die dort gleichzeitig läuft. Vorschlag ist
die Summe aller Geräte im Raum, ein eigener Wert ersetzt ihn. Wandgeräte zählen zu dem Raum, in den sie zeigen.

- **Höchstlast kleiner als die Summe:** Sie kann ganz an einem Stromkreis anfallen. Ein Stromkreis rechnet je Raum
  deshalb mit dem kleineren Wert aus Höchstlast und seinen eigenen Geräten.
- **Höchstlast größer als die Summe:** Alle Geräte im Raum wachsen im gleichen Verhältnis.
- Innerhalb eines Stromkreises verteilt sich die Leistung im Verhältnis der Geräte. Der Spannungsfall an einem
  einzelnen Gerät kann dadurch etwas zu klein ausfallen, wenn die ganze Last am Ende der Leitung hängt.
- Geräte außerhalb von Räumen und Räume, die nur einen Namen, aber keine Maße haben, zählen voll.

## Zuleitung zu einem Unterverteiler

Code: `src/rechnen/zuleitung.ts`. Die Zuleitung ist immer dreiphasig und fünfadrig.

1. Höchstlasten der Räume addieren und mit der Gleichzeitigkeit multiplizieren, getrennt je Außenleiter. Ein Raum
   zählt je Außenleiter höchstens mit seiner Höchstlast, denn sie kann ganz auf einem liegen. Ib ist der am stärksten belastete Außenleiter.
2. Vorsicherung: kleinster Nennstrom, der für Ib reicht, den Mindestwert einhält und größer ist als die größte
   Sicherung im Unterverteiler, möglichst um den Selektivitätsfaktor der Regeldatei.
3. Spannungsfall ΔU = (Ib + I_N) · l / (κ · A), bezogen auf 230 V. I_N ist der Strom im Neutralleiter aus der ungleichen
   Belastung. Bei gleicher Last ergibt das die übliche Drehstromformel, bei Last auf nur einem Außenleiter Hin- und
   Rückweg. Der Leistungsfaktor bleibt hier außen vor, das rechnet zur sicheren Seite.
4. Querschnitt: kleinster Wert, der den Mindestquerschnitt, In ≤ Iz und den Anteil der Zuleitung am Spannungsfall einhält.
5. Danach werden die Stromkreise des Unterverteilers mit dem Spannungsfall der Zuleitung gerechnet. Der Grenzwert
   gilt für beide Strecken zusammen.

## Bewertung

| Stufe | Wann |
| --- | --- |
| In Ordnung | alle Bedingungen erfüllt |
| Prüfen | Spannungsfall nahe an der Grenze, Leistung eines Großgeräts fehlt, Leitung ohne Weg, kein Verbraucher, ein- und dreiphasig gemischt |
| Nicht zulässig | Überlastschutz verletzt, Spannungsfall zu hoch oder Wert außerhalb der Tabellen |

## Noch nicht geprüft

- besondere Regeln für Bäder
- Selektivität anhand der Kennlinien, bisher über die Nennströme und die [Tabellen der Hersteller](produktlager.md)
- Aufteilung einphasiger Verbraucher auf die Außenleiter

Abschaltung, Kurzschlussschutz und Leistungsbilanz prüft die App nur mit erfasstem [Hausanschluss](hausanschluss.md).

## Offene Fragen an die fachliche Abnahme

1. Soll der Spannungsfall von Steckdosenkreisen mit dem Betriebsstrom oder mit dem Nennstrom der Sicherung gerechnet werden? Heute: Betriebsstrom, das ergibt kleinere Werte.
2. Welche Leistung ist je Steckdose anzunehmen? Heute: ein Platzhalter.
3. Ab welcher gemeinsamen Strecke zählt Häufung?
4. Welche Verlegearten fehlen im Alltag? Heute: A2, B2 und C.
5. Zuleitungen: Welcher Faktor auf die Summe der Raum-Höchstlasten, welcher Mindestquerschnitt, welche Mindestabsicherung und welcher Anteil am Spannungsfall sind üblich?
6. Darf der Leistungsfaktor bei Zuleitungen unberücksichtigt bleiben?

## Regeldatei

Mit Server lassen sich die Werte in der App eintragen, siehe [Grenzwerte](grenzwerte.md). Die Datei ist dann nur die Ausgangslage.

`public/regeln/regeln.json` enthält alle Grenzwerte. Die App lädt sie beim Start; in der gebauten App
liegt sie unter `dist/regeln/regeln.json` und lässt sich ohne neuen Build austauschen. Ist sie fehlerhaft,
rechnet die App nicht und nennt den Fehler.

| Feld | Bedeutung |
| --- | --- |
| `platzhalter` | `true` blendet den Warnhinweis ein. Erst nach fachlicher Prüfung auf `false` setzen |
| `quelle` | Herkunft der Werte |
| `stand` | Ausgabestand als `"JJJJ-MM-TT"`. Nötig für Prüfprotokolle |
| `freigabe` | wer die Werte geprüft hat: `{ "name": "…", "datum": "JJJJ-MM-TT" }`. Nötig für Prüfprotokolle, erscheint darin |
| `leitfaehigkeit` | κ in m/(Ω·mm²) |
| `spannung` | Bezugsspannungen in V |
| `querschnitte`, `nennstroeme` | auswählbare Werte, aufsteigend |
| `strombelastbarkeit` | je Verlegeart ein Wert in A pro Querschnitt, für zwei und drei belastete Adern. `D` (Erdreich) darf in älteren Dateien fehlen |
| `temperatur`, `haeufung` | Zeilen `[bis einschließlich, Faktor]` |
| `haeufungAbLaenge` | gemeinsame Strecke in m, ab der Häufung zählt |
| `spannungsfall` | Grenze in % und Anteil, ab dem gewarnt wird |
| `mindestNennstrom` | kleinste automatisch gewählte Sicherung in A |
| `annahmeLeistung` | Leistung in W für Geräte ohne Angabe |
| `verteiler` | FI-Pflicht je Geräteart, FI-Nennströme, Höchst- und Mindestzahlen, Reihengröße, Reserve |
| `unterverteiler` | Gleichzeitigkeit, Mindestwerte und Spannungsfallanteil der Zuleitung in %. Darf in älteren Dateien fehlen |
| `schaltungen` | Höchststrom für Schalter und für Schaltgeräte im Verteiler in A, deren Platz in Teilungseinheiten. Darf in älteren Dateien fehlen. Seit Version 0.25 auch Zeitschaltuhr, Vorrangschaltung und Dimmer |
| `motoren` | Spannungsfall beim Anlauf in % und je Kennlinie das Vielfache des Nennstroms, bis zu dem die Sicherung hält. Darf in älteren Dateien fehlen |
| `hausanschluss` | Auswahl der Sicherungen in A, Gleichzeitigkeit, dieselbe nach Wohnungen als Zeilen `[ab Anzahl, Faktor]`, Warnschwelle, Toleranz bei Überlast, Spannungsfall der Hauptleitung in %. Darf in älteren Dateien fehlen |
| `aufteilung` | Höchstens Steckdosen, Leuchten und Leistung je Stromkreis beim automatischen Anschließen. Darf fehlen |
| `kurzschluss` | Erwärmungsfaktor, Auslösefaktoren, Schaltvermögen, Materialbeiwert, Durchlassenergie als Zeilen `[bis Nennstrom, A²s]`, Selektivität, FI-Fehlerstrom, Berührungsspannung. Darf in älteren Dateien fehlen |
| `pruefung` | Sollwerte im Prüfprotokoll: Schutzleiterwiderstand in Ω, Isolationswiderstand in MΩ, FI-Auslösezeit in ms, Vorschlag für die nächste Prüfung in Jahren. Darf in älteren Dateien fehlen |
| `umgebung` | Schutzart je Raumart, Raumarten mit FI-Pflicht, Maße und Regeln der Schutzbereiche, Mindesttiefe für Erdkabel in m. Darf in älteren Dateien fehlen |
| `energie.pv` | Kälteste und wärmste Zelltemperatur in °C, höchster Spannungsfall der Gleichstromleitung in %. Darf fehlen, dann steht die Prüfung auf „Prüfen“ |
| `umgebung.becken`, `umgebung.sauna` | Abstände, Höhen, Schutzart und erlaubte Gerätearten je Bereich. Dürfen fehlen, dann prüft die App dort nichts und sagt es |
| `schaltungen.teBusversorgung` | Platzbedarf der Bus-Spannungsversorgung in TE. Darf in älteren Dateien fehlen |
| `schutz` | Abstand für weiteren Überspannungsschutz, Räume mit Brandschutzschalter, Platzbedarf. Darf fehlen |
| `ausstattung` | Anschlüsse je Nutzung für drei Stufen, Höhen und Eckabstand für barrierefreies Planen. Darf fehlen |
| `kabel` | Füllgrade für Rohr, Kanal und Rinne, Außendurchmesser der Leitungen. Darf in älteren Dateien fehlen |
| `netz` | Höchstlängen für Datenleitungen aus Kupfer und Glasfaser und für die Buslinie, Dämpfung je km und je Steckverbindung, Nutzungen mit Rauchwarnmelder. Darf in älteren Dateien fehlen |
| `energie` | Grenzen für Spannungsanhebung in % und Schieflast der Einspeisung in VA. Darf in älteren Dateien fehlen |
| `anmeldung` | Schwellen für Anmeldungen aus Gesetz und Verordnung, mit Quelle und Stand. Keine Platzhalter. Darf in älteren Dateien fehlen |

Ein Projekt merkt sich `stand` und Prüfsumme der freigegebenen Datei. Wechselt sie, rechnet die App sofort mit den neuen
Werten und zeigt im Schritt „Prüfen“ einen Hinweis, bis jemand die Ergebnisse angesehen und die neue Fassung übernommen hat.

**Echte Normwerte gehören nie in dieses Repo.** Dateien mit der Endung `.lokal.json` ignoriert Git.
