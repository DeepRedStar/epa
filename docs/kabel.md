# Kabelmanagement

## Leitungen von Hand führen

Die App verlegt jede Leitung auf dem kürzesten Weg. Im Schritt „Leitungen“ lässt sich das ändern:

- **Verbinden:** mit dem Werkzeug „Leitung“ zwei Geräte nacheinander antippen.
- **Verschieben:** Leitung antippen und an eine andere Wand ziehen. Es entsteht ein Punkt, über den sie läuft, oben oder unten an
  der Wand. Mehrere Punkte sind möglich. „Wieder selbsttätig führen“ entfernt sie.
- **Umhängen:** Ein Ende an ein anderes Gerät legen. Kabelnummer und Vorgaben bleiben, der gezogene Verlauf entfällt.

Auch von Hand geführte Leitungen laufen nur waagerecht und senkrecht. Vorhandene Leitungen lassen sich nicht verschieben.
„Neu verlegen“ verwirft auch die von Hand geführten.

## Kabelnummern und Kabelliste

Jede Leitung bekommt eine Nummer: `W3` ist die Leitung von Stromkreis 3, bei mehreren `W3.1`, `W3.2` und so weiter. Im Netz
für [Daten, Bus und Melder](datennetz.md) steht D für Daten, A für Antenne, S für Sprechanlage, B für Bus und M für Melder.

Die Nummern folgen dem Plan. „Nummern festschreiben“ hält sie fest, sobald beschriftet ist; neue Leitungen weichen dann aus.
Eine eigene Nummer lässt sich an jeder Leitung eintragen. Doppelte meldet die App.

Die Liste mit Typ, Länge, Anfang und Ende steht im Schritt „Leitungen“ und in den Unterlagen, dazu als CSV-Datei.
Etiketten zum Ausschneiden gibt es zwei je Leitung.

## Rohre und Kanäle

Im Schritt „Leitungen“ mit „Rohr, Kanal“ an einer Wand entlangziehen, oder am Steigpunkt „Rohr oder Kanal im Schacht“ wählen.
Die App erkennt, welche Leitungen dort laufen, und prüft Füllgrad, Reserve und dickste Leitung. Strom und Daten in
einem Kanal verlangen einen Trennsteg.

Grenzen: waagerechte Strecken in der oberen oder unteren Zone und der senkrechte Schacht. Senkrechte Stücke zu einzelnen
Geräten lassen sich nicht einzeichnen. Leitungen ändern ihren Weg nicht wegen eines Kanals.

## Durchführungen

Der Schritt „Prüfen“ listet, wo Leitungen durch Decken, ins Erdreich oder an einer Brandwand laufen. Je Stelle lassen sich
Ausführung, System, Datum und Fotos festhalten. Nur eine als Brandwand markierte Wand verlangt eine Angabe. Ob sonst ein
Schott nötig ist, entscheidet die Fachkraft; für einen festen Grund gibt es „Keine Anforderung, begründet“.

Bei Brandwänden zählen alle Leitungen, die in der Wand liegen oder sie kreuzen.

## Klemmen und Bestellung

Der Klemmenplan zählt je Dose, wie viele Leiter eines Potentials zusammenkommen, das Gerät eingeschlossen. Daraus entstehen
Klemmen für 2, 3 oder 5 Leiter in der Materialliste.

Für die Bestellung teilt die App alle Strecken auf Ringe auf, die längsten zuerst, jede aus einem Stück. Was länger als ein
Ring ist, erscheint als Meterware. Preise gelten weiter je Meter.

Füllgrade und Außendurchmesser stehen in der Regeldatei unter `kabel` und sind Platzhalter.
