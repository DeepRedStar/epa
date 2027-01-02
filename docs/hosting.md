# Hosting für andere Betriebe

Für alle, die den Elektroplaner als fertigen Dienst anbieten. Grundlage ist die Anleitung [Selbst hosten](selbst-hosten.md).
Wer nur für den eigenen Betrieb hostet, braucht nichts davon: Ohne die Einstellungen unten gibt es keine Fristen und keine Grenzen.

Code: `server/firma.ts`, `server/sicherung.ts`, `server/zweitfaktor.ts`, Tests: `tests/hosting.test.ts`.

## Einrichten

In der Datei `.env`, gültig nach `docker compose up -d`:

| Wert | Bedeutung |
| --- | --- |
| `PROBE_TAGE` | Testzeitraum neuer Firmen in Tagen, zum Beispiel `30`. Leer: keine Frist. Bestehende Firmen ändert das nicht |
| `SPEICHER_JE_FIRMA_MB` | Vorgabe für den Platz je Firma. Zählt Pläne, Fotos und abgeschlossene Dokumente |
| `SICHERUNG_…` | siehe [Automatische Sicherung](selbst-hosten.md#automatische-sicherung) |

## Zeitraum und Speicher je Firma

Unter „Nutzer verwalten“, „Alle Firmen ansehen“ trägt der Betreiber ein, bis wann eine Firma bezahlt hat und wie viel Platz sie bekommt.
Eine Anbindung an einen Zahlungsdienst gibt es nicht: Rechnung und Zahlungseingang laufen außerhalb, das Datum setzen Sie von Hand.

| | während des Zeitraums | danach |
| --- | --- | --- |
| Projekte ansehen, drucken, als Datei sichern | ja | ja |
| Alle Daten herunterladen | ja | ja |
| Abgeschlossene Dokumente und Kundenlinks | ja | ja, neue nicht |
| Planen, Fotos hochladen, abschließen, einladen | ja | nein |
| Passwort, zweiter Faktor, Nutzer sperren | ja | ja |

Der letzte Tag zählt mit. Im Testzeitraum sehen alle Nutzer das Datum, bei bezahlten Firmen die Admins ab 14 Tagen vorher.
Das prüft der Server, nicht nur die Oberfläche. Änderungen, die ohne Netz entstanden sind, bleiben auf dem Gerät und gehen nach der Verlängerung durch.

„Sperren“ ist etwas anderes: Damit kann sich niemand mehr anmelden, auch nicht zum Herunterladen.

## Alle Daten mitnehmen

Admins laden unter „Nutzer verwalten“ ein ZIP-Archiv mit allem, was die Firma eingegeben hat: je Projekt eine Projektdatei mit Plänen und Fotos,
freigegebene Versionen, abgeschlossene Dokumente mit Prüfsummenkette, Messgeräte, Vorlagen und Grenzwerte. Die Projektdateien öffnet jeder
Elektroplaner, auch die kostenlose Fassung im Browser. Passwörter sind nicht enthalten. Das Archiv fasst höchstens rund 4 GB.

Konten, abgeschlossene Dokumente und Versionen lassen sich auf einem anderen Server nicht wieder einlesen, nur lesen und drucken.

## Firma löschen

1. Ein Admin beauftragt das Löschen mit Passwort und Firmenname. Hat die Firma abgeschlossene Dokumente, muss er vorher alle Daten heruntergeladen haben.
2. Ab da ist 30 Tage lang alles nur noch lesbar. Alle Admins bekommen eine E-Mail, und jeder von ihnen kann es zurücknehmen.
3. Danach löscht der Server alles, auch abgeschlossene Dokumente. Es bleibt ein Eintrag ohne Namen mit Zeitpunkt, Anzahl der Dokumente und letzter Prüfsumme.

Auch der Betreiber kann das veranlassen, etwa wenn ein Testzeitraum ohne Vertrag endet. Dann kann nur er es zurücknehmen. Eine gesperrte Firma
kann ihre Daten in der Wartezeit nicht herunterladen, heben Sie die Sperre also vorher auf.

Solange die Wartezeit läuft, verhindert die Datenbank selbst das Löschen abgeschlossener Dokumente. In den Sicherungen steht eine gelöschte Firma,
bis die letzte davon ersetzt ist, in der Voreinstellung 30 Tage. Nach dem Zurückspielen einer älteren Sicherung ist sie wieder da:
Vergleichen Sie dann die Firmen mit Ihren Kündigungen.

## Was der Betreiber selbst klären muss

- Impressum, Datenschutzerklärung und Vertrag zur Auftragsverarbeitung mit jeder Firma (Art. 28 DSGVO), dazu Preise und Geschäftsbedingungen
- Aufbewahrungspflichten: Der Betrieb muss seine Dokumente selbst aufbewahren, bevor er löschen lässt. Was in den Vertrag gehört, sagt eine Rechtsberatung
- Wer bei einer Störung erreichbar ist
- Ob die [Grenzwerte](grenzwerte.md) fachlich geprüft sind. Ohne das darf der Dienst nicht für echte Anlagen beworben werden
