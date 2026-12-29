# Hausanschluss

Code: `src/rechnen/anschluss.ts`, `src/ui/anschluss.ts`, Tests: `tests/anschluss.test.ts`. Die Grenzwerte sind Platzhalter
und fachlich nicht abgenommen.

Netz → Hausanschlusskasten → Zähler → Hauptverteiler → Unterverteiler. Der Hausanschluss gehört zum Projekt und hat noch
keinen Platz im Plan, die Länge der Hauptleitung wird deshalb eingegeben. Fehlende Angaben meldet die App als „Prüfen“, sie
nimmt keine Werte an.

## Leistungsbilanz

- Strom je Außenleiter: Je Raum zählt höchstens seine Höchstlast. Die Last der Unterverteiler geht ohne deren eigene
  Gleichzeitigkeit ein, danach gilt einmal die Gleichzeitigkeit der ganzen Anlage.
- Vorschlag für die Gleichzeitigkeit: nach Anzahl der Wohnungen aus der Regeldatei, je Projekt änderbar.
- Geräte mit „Läuft lange mit voller Leistung“ zählen am Hausanschluss und in Zuleitungen ohne Abzug.
- Liegt der Bedarf höchstens um `ueberlastToleranz` über der Sicherung, meldet die App „Prüfen“, darüber „Nicht zulässig“.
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
Materialliste, zweipolige FI bei einphasigem Anschluss, Prüfung der Abschaltung in IT-Netzen.

## Offene Fragen an die fachliche Abnahme

1. Welche Faktoren gelten je Anzahl der Wohnungen, und welche Geräte zählen als Dauerläufer?
2. Genügt der Vergleich der Nennströme als Hinweis zur Selektivität?
3. Welcher Kurzschlussstrom ist anzusetzen, wenn der Netzbetreiber keinen nennt?

## Im Plan

„Hausanschlusskasten im Plan setzen“ führt zum Werkzeug „Daten, Melder“, dort gibt es unter „Hausanschluss“ auch den Zählerschrank.
„Offene Teile verbinden“ im Schritt „Leitungen“ zieht die Hauptleitung bis zum Hauptverteiler. Ist sie vollständig, bietet der
Hausanschluss ihre Länge zur Übernahme an. Material und Querschnitt kommen weiter aus den Angaben zum Hausanschluss.

## Wohnungen und Zähler

Für Mehrfamilienhäuser legen Sie unter „Hausanschluss“ Wohnungen mit Zählernummer an. Am Unterverteiler wählen Sie, zu welcher
Wohnung er gehört. Was direkt am Hauptverteiler hängt, zählt als Allgemeinstrom.

- Je Wohnung zeigt die App Verteiler, Stromkreise, Vorsicherung und Bedarf.
- Hängt ein Raum an zwei Zählern, steht dort „Prüfen“: Sonst zahlt jemand fremden Strom.
- Anzahl der Wohnungen und Zähler übernimmt die App für Gleichzeitigkeit und Material, solange Sie nichts eintragen.

Mieterstrom und Zähler für Erzeugungsanlagen plant die App nicht.
