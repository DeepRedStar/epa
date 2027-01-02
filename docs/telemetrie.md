# Telemetrie

Der Elektroplaner kann dem Projekt melden, welche Version läuft und wo Fehler auftreten. Das geschieht **nur, wenn ein Admin zugestimmt hat**.

Code: `server/telemetrie.ts`, Tests: `tests/betrieb.test.ts`.

> **Stand:** Einen Empfänger gibt es noch nicht. Solange keine Adresse eingetragen ist, wird niemand gefragt, nichts gesammelt und nichts gesendet.

## Was gesendet wird

Einmal am Tag eine Nachricht wie diese:

```json
{
  "format": 1,
  "kennung": "0b7c0c52-5d0e-4f0e-9a51-3f6f0c1f7a11",
  "version": "0.45.0",
  "art": "docker",
  "nutzer": "2 bis 5",
  "projekte": "11 bis 50",
  "fehler": [{ "art": "TypeError", "stelle": "index-Ab12.js:10:200", "anzahl": 2 }]
}
```

| Angabe | Bedeutung |
| --- | --- |
| `kennung` | zufällig, entsteht mit der Zustimmung und verfällt beim Ausschalten |
| `art` | `docker` oder `windows` |
| `nutzer`, `projekte` | nur grobe Stufen |
| `fehler` | Art und bis zu drei Stellen im Programm seit der letzten Meldung. Der Text der Meldung fehlt, weil er Eingaben enthalten kann |

**Nie gesendet** werden Namen, E-Mail-Adressen, Firma, Adresse des Servers, Projekte, Pläne, Fotos, Kundendaten, Preise, Messwerte und welche Funktionen jemand benutzt.
Beim Verbinden sieht der Empfänger technisch bedingt die Internetadresse des Anschlusses.

Die Demo und die App ohne Server senden nichts.

## Zustimmen, ansehen, ausschalten

Admins sehen die Frage einmal auf der Startseite. Unter „Nutzer verwalten“, „Betrieb“ steht jederzeit die genaue nächste Nachricht und der Schalter.
Die erste Meldung geht frühestens eine Stunde nach der Zustimmung hinaus. Nach dem Zurückspielen einer Serversicherung wird neu gefragt.

| `TELEMETRIE_URL` in `.env` | Wirkung |
| --- | --- |
| leer | Empfänger des Projekts, zurzeit keiner |
| `https://…` | eigener Empfänger |
| `aus` | keine Telemetrie und keine Frage |

## Für den Bau des Empfängers

Der Empfänger gehört nicht in dieses Repo. Er bekommt ein `POST` mit dem JSON oben, `Content-Type: application/json`, und antwortet mit 2xx.
Umleitungen folgt der Sender nicht. Lehnt der Empfänger ab, kommt am nächsten Tag ein neuer Versuch mit den gesammelten Fehlern.

- Eingaben streng prüfen: Jeder kann an die Adresse senden. Größe und Häufigkeit begrenzen.
- Internetadressen nicht speichern, auch nicht in den Protokollen des Webservers.
- Nach `kennung` löschen können und eine Aufbewahrungsdauer festlegen.
- Die Stellen lassen sich nur mit dem gebauten Programm derselben Version zuordnen.

Der feste Empfänger steht in `server/telemetrie.ts` unter `EMPFAENGER`. Bevor er eingetragen wird, braucht es eine Datenschutzerklärung, die ihn nennt.
