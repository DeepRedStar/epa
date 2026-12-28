# Verteiler

Code: `src/rechnen/verteiler.ts` und `zuleitung.ts`, Tests: `tests/verteiler.test.ts` und `unterverteiler.test.ts`. Die Regeln sind Platzhalter und fachlich nicht abgenommen.

## Automatik

1. Einphasige Stromkreise kommen, die größten zuerst, jeweils auf den schwächsten Außenleiter.
2. Die App nimmt so wenige FI, wie die Regeln erlauben, und mehr, wenn der Strom es verlangt.
3. Beleuchtung wird reihum auf die FI verteilt, damit beim Auslösen nicht überall das Licht ausgeht.
4. Der FI-Nennstrom richtet sich nach dem am stärksten belasteten Außenleiter.

Sobald jemand etwas verschiebt, wird die Belegung gespeichert und nicht mehr automatisch geändert.
Neue Stromkreise erscheinen dann unter „Ohne FI“. „Wieder automatisch verteilen“ verwirft die Handbelegung.

## Unterverteiler

- Sie hängen direkt am Hauptverteiler, nie aneinander und nie an einem anderen Stromkreis.
- Belegung und Größe funktionieren wie beim Hauptverteiler und werden am Unterverteiler gespeichert.
- Im Hauptverteiler belegt die Zuleitung drei Teilungseinheiten und bleibt ohne FI, die sitzen im Unterverteiler.
- L1 bis L3 im Unterverteiler sind L1 bis L3 im Hauptverteiler. Die Zuleitung zählt dort mit ihrem Strom je
  Außenleiter, die Gleichzeitigkeit eingerechnet.

Wie Zuleitung und Vorsicherung berechnet werden, steht im [Rechenkern](rechenkern.md#zuleitung-zu-einem-unterverteiler).

## Prüfung

| Prüfung | Bewertung |
| --- | --- |
| Stromkreis ohne FI, obwohl vorgeschrieben | nicht zulässig |
| Summe der Betriebsströme je Außenleiter über dem FI-Nennstrom | nicht zulässig |
| zu viele Stromkreise an einem FI | nicht zulässig |
| Geräte passen nicht in die Reihen | nicht zulässig |
| zu wenige FI, ungleiche Außenleiter, FI ohne Stromkreis, zu wenig Reserve | prüfen |

Platzbedarf: FI vier Teilungseinheiten, Sicherung einphasig eine, dreiphasig drei.

## Offene Fragen an die fachliche Abnahme

1. Reicht die Summe der Betriebsströme für die FI-Auslegung, oder zählt der Nennstrom der Sicherungen oder der Vorsicherung?
2. Soll die App auch FI/LS-Kombinationen anbieten, etwa für Kühlgeräte oder Bäder?
3. Welche Zusatzgeräte braucht der Verteiler: Hauptschalter, Überspannungsschutz, Zählerplatz?
4. Welche FI-Typen sind nötig, wenn der [Hersteller](grossverbraucher.md#angaben-am-gerät) nichts angibt?
5. Welche Art von Vorsicherung ist für Unterverteiler vorgesehen, und wie soll die App die Selektivität prüfen?
