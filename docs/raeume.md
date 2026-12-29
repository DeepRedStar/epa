# Räume, Bäder und Außenbereich

Seit 0.19.0 kennt die App die Umgebung eines Geräts und prüft sie.

## Raumart

Im Schritt „Räume“ bekommt jeder Raum eine Art: trocken, Bad oder Dusche, feucht oder nass, Keller, Garage, Werkstatt, Technikraum, Außenbereich, Sauna oder Schwimmbad. Daraus folgen die verlangte Schutzart (IP) und ob jeder Stromkreis einen FI braucht. Ein Gerät an der Außenseite einer Hauswand gilt auch ohne eingezeichneten Garten als draußen.

- Neue Geräte ohne Angabe plant die App mit der verlangten Schutzart. Sie steht im Plan und in der Materialliste.
- Bei vorhandenen Geräten ohne Angabe steht „Prüfen“.
- Eine zu niedrige Schutzart ist nicht zulässig.

## Bad und Dusche

Mit „Wanne“ und „Dusche“ zeichnen Sie ein, worauf sich die Schutzbereiche beziehen. Plan und 3D zeigen die Bereiche 1 und 2. Wände begrenzen sie. Bei bodengleichen Duschen gilt ein Umkreis um die Mitte.

| Bereich | Bewertung |
| --- | --- |
| 0, in der Wanne | nicht zulässig |
| 1 und 2, Geräteart ausgeschlossen | nicht zulässig |
| 1 und 2, sonst | Prüfen: Zulassung durch den Hersteller klären |

## Schwimmbecken und Sauna

- „Becken“: Bereich 0 im Becken, Bereich 1 und 2 nach Abstand zum Rand. Das gilt auch für Becken in einem Außenbereich.
- „Saunaofen“: Bereich 1 am Ofen, Bereich 2 darunter, Bereich 3 darüber. Die Höhengrenze steht in der Regeldatei.
- Nicht vorgesehene Geräte sind nicht zulässig. Für alle anderen bleibt „Prüfen“, in der Sauna auch wegen der Hitze.
- Ist Becken oder Ofen nicht eingezeichnet, sagt die App, dass die Bereiche ungeprüft sind.

Nicht geprüft werden Unterwasserleuchten, Potentialausgleich am Becken und Trenntransformatoren.

## Außenbereich und Nebengebäude

- „Außenbereich“ zeichnet Garten, Hof oder Terrasse ohne Wände.
- Leuchten draußen haben eine Höhe über dem Boden.
- „Erdtrasse“ (Schritt „Leitungen“) führt von der Hauswand zu einer anderen Wand, einer Außenleuchte oder einer weiteren Trasse. Leitungen finden den Weg selbst.
- Ein Nebengebäude ist ein weiterer Raum im selben Geschoss. Mit Unterverteiler dort fragt die App nach Erdung, Potentialausgleich und Überspannungsschutz.
- Leitungen mit einem Stück im Erdreich werden als Erdkabel gezählt. Es gilt die kleinere Belastbarkeit aus Haus und Erdreich.

## Vereinfacht

- Die Temperatur im Boden rechnet die App wie die eingestellte Umgebungstemperatur.
- Erdkabel zählt die App auf ganzer Länge, auch im Haus.
- Freistehende Steckdosen brauchen ein kurzes Stück Wand.
- Wasserauslässe außerhalb des Rechtecks kennt sie nicht.

## Offene Fragen an die fachliche Abnahme

- Stimmt die Einteilung der Bereiche an Schwimmbecken und Saunaofen?
- Sind die Schutzarten je Raumart und die erlaubten Gerätearten je Bereich richtig gegliedert?
- Reicht für Nebengebäude eine Bestätigung, oder sollen Erder und Überspannungsschutz als Bauteile geplant werden?
