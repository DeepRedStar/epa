# Hausanschluss

Code: `src/rechnen/anschluss.ts`, `src/ui/anschluss.ts`, Tests: `tests/anschluss.test.ts`. Die Grenzwerte sind Platzhalter
und fachlich nicht abgenommen.

Netz → Hausanschlusskasten → Zähler → Hauptverteiler → Unterverteiler. Der Hausanschluss gehört zum Projekt und hat noch
keinen Platz im Plan, die Länge der Hauptleitung wird deshalb eingegeben. Fehlende Angaben meldet die App als „Prüfen“, sie
nimmt keine Werte an.

## Leistungsbilanz

- Strom je Außenleiter: Je Raum zählt höchstens seine Höchstlast. Die Last der Unterverteiler geht ohne deren eigene
  Gleichzeitigkeit ein, danach gilt einmal die Gleichzeitigkeit der ganzen Anlage.
- Verglichen wird mit der kleineren Sicherung aus Hausanschlusskasten und Schutz vor dem Zähler.
- Reicht der Anschluss nicht, nennt die App Möglichkeiten. Entscheiden muss die Elektrofachkraft mit dem Netzbetreiber.

## Fehlerfall

- Schleifenimpedanz: `Zs = Zs Übergabepunkt + Σ 2·l / (κ·A) · Erwärmungsfaktor` über Hauptleitung, Zuleitung und Stromkreis bis
  zum entferntesten Punkt. Schutzleiter und Neutralleiter gelten als so dick wie der Außenleiter, induktive Anteile fehlen.
- Abschaltung: `230 V / Zs` muss den Auslösestrom erreichen, also Nennstrom mal Faktor der Kennlinie. Ohne gewählte Kennlinie
  nimmt die App B an und schreibt es dazu.

| Fall | Bewertung |
| --- | --- |
| Sicherung löst sofort aus | in Ordnung |
| zu wenig Strom, FI vorhanden | prüfen |
| zu wenig Strom, kein FI | nicht zulässig |
| TT-Netz ohne FI | nicht zulässig |

- Schaltvermögen: höchster Kurzschlussstrom am Hauptverteiler, mit kalter Hauptleitung gerechnet.
- Erwärmung: Durchlassenergie der Sicherung laut Regeldatei höchstens `(k·A)²`.
- Selektivität: Die vordere Sicherung muss um den Faktor der Regeldatei größer sein. Kennlinien der Hersteller sind damit
  nicht verglichen.

## Noch nicht enthalten

Platz des Kastens im Plan, mehrere Wohnungen mit eigenem Zähler und Verteiler, Hauptleitung und Zählerplatz in der
Materialliste, zweipolige FI bei einphasigem Anschluss, Prüfung der Abschaltung in IT-Netzen, Vergleich von Bestand und Planung.

## Offene Fragen an die fachliche Abnahme

1. Welche Gleichzeitigkeit gilt für Ein- und für Mehrfamilienhäuser?
2. Genügt der Vergleich der Nennströme als Hinweis zur Selektivität?
3. Soll ein Stromkreis mit FI, dessen Sicherung beim Kurzschluss zu spät auslöst, zulässig bleiben?
4. Welcher Kurzschlussstrom ist anzusetzen, wenn der Netzbetreiber keinen nennt?
