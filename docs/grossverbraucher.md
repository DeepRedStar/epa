# Großverbraucher und Motoren

Code: `src/modell/grossgeraete.ts` (Katalog, Vorlagen), `src/rechnen/motor.ts` (Rechnung), `src/ui/grossfelder.ts`,
Tests: `tests/motor.test.ts`. Die Grenzwerte sind Platzhalter und fachlich nicht abgenommen.

## Vorlagen

Der Grundkatalog nennt übliche Leistungen, bei Motoren bewusst keine. Maßgeblich ist immer das Typenschild. Eine Vorlage
ersetzt alle elektrischen Angaben des Geräts, danach ist jede einzeln änderbar.

Eigene Vorlagen entstehen aus einem fertig ausgefüllten Gerät. Derselbe Name ersetzt die vorhandene Vorlage. Geräte in
Projekten behalten ihre Werte, auch wenn die Vorlage später geändert oder gelöscht wird.

| Betrieb | Ort | Ändern |
| --- | --- | --- |
| Server | Tabelle `geraetevorlage`, je Firma | Meister und Admins |
| Browser | im Browser, für alle Namen darin | jeder |

Vorlagen aus dem Browser wandern beim Übernehmen der Projekte auf den Server nicht mit.

## Angaben am Gerät

| Angabe | Folge |
| --- | --- |
| Eigener Stromkreis | „Prüfen“, sobald weitere Verbraucher am selben Stromkreis hängen |
| Läuft lange mit voller Leistung | zählt am Hausanschluss und in Zuleitungen ohne Abzug für Gleichzeitigkeit, voreingestellt bei Wallbox und Wärmepumpe |
| Anschluss über Steckdose | Mindest-Sicherung für Steckdosen; Steckdose statt Anschlussdose im Material |
| FI-Typ | der FI davor bekommt den höchsten verlangten Typ, Reihenfolge A, F, B |

Ohne Angabe nennt die App keinen FI-Typ. Welcher nötig ist, sagt der Hersteller.

## Motoren

- Aufgenommene Leistung: `P = P_Welle / η`, daraus der Strom mit cos φ. Ist der Bemessungsstrom bekannt, gilt er.
- Fehlen cos φ oder Wirkungsgrad, rechnet die App mit 1 und weist darauf hin, dass der echte Strom höher ist.
- Beim Anlauf läuft ein Motor an, alles andere am Stromkreis ist in Betrieb. Die Höchstlast des Raums und die
  Gleichzeitigkeit mindern den Anlaufstrom nicht.
- Kennlinie: die erste von B, C und D, deren Vielfaches des Nennstroms den Anlaufstrom abdeckt. Reicht auch D nicht, ist der
  Stromkreis nicht zulässig.
- Spannungsfall beim Anlauf: mit dem cos φ des Betriebs gerechnet. Bei einem Unterverteiler zählt der ganze Anlaufstrom
  zusätzlich in der Zuleitung.
- Stern-Dreieck mit Anlasser im Verteiler braucht sechs Leiter und Schutzleiter bis zum Motor.

Das Vielfache des Anlaufstroms gilt für die gewählte Anlaufart, bei Sanftanlauf und Frequenzumrichter also nach Angabe von
deren Hersteller.

## Noch nicht enthalten

Betriebsart und Schalthäufigkeit, Platz für Anlasser im Verteiler, Vorrangschaltung, zweiphasiger Herdanschluss,
Wiederanlauf und Not-Halt als abhakbare Prüfpunkte, gleichzeitiger Anlauf mehrerer Motoren.

## Offene Fragen an die fachliche Abnahme

1. Ist der Vergleich des Anlaufstroms mit einem Vielfachen je Kennlinie genau genug, oder zählt auch die Dauer?
2. Welcher Spannungsfall ist beim Anlauf erlaubt?
3. Soll bei gemischten FI-Typen die Automatik Geräte mit Typ B auf einen FI legen?

## Zweiphasige Geräte

Unter „Phasen“ gibt es für Großgeräte auch „Zweiphasig“, zum Beispiel für Kochfelder. Jeder der beiden Außenleiter trägt die halbe
Leistung. Die Leitung braucht vier Adern, die Sicherung ist zweipolig.

## Vorrangschaltung

„Abschalten, solange ein anderes Gerät läuft“ verbindet zwei große Geräte, zum Beispiel Speicherheizung und Durchlauferhitzer. In der
Leistungsbilanz zählt dann nur das größere. Voraussetzung: Das abgeschaltete Gerät hat einen eigenen Stromkreis und beide hängen
am selben Verteiler. Sonst rechnet die App ohne Abzug und sagt, warum.
