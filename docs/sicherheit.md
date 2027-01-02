# Sicherheitsprüfung

Stand: Version 0.46.0, 2. Januar 2027. Geprüft wurden Server, Oberfläche, Kundenlinks, Dateiimport, Windows-Programm, Container und die Abläufe auf GitHub.
Jeder Fund unter „Behoben“ wurde vor der Korrektur nachgestellt oder am Quelltext belegt, danach korrigiert und noch einmal geprüft. Die meisten sichert `tests/sicherheit.test.ts` dauerhaft ab.

Geprüft hat dieselbe Entwicklung, die den Code geschrieben hat. Vor einem bezahlten Hosting gehört eine Prüfung durch Außenstehende dazu.

**Betroffen sind alle Versionen bis 0.45.0. Bitte aktualisieren.** Wie Sie Lücken melden, steht in [SECURITY.md](../SECURITY.md).

## Behoben

### Hoch

| Nr. | Fund | Änderung |
| --- | --- | --- |
| 1 | **Anmeldebremse griff nicht bei gleichzeitigen Versuchen.** Von 200 zugleich geschickten Passwörtern prüfte der Server alle 200 statt 10. Dasselbe galt für den zweiten Faktor. | Ein Versuch zählt jetzt vor der Prüfung und wird nur bei Erfolg zurückgenommen (`Bremse` in `server/geheimnis.ts`). Danach: 10 geprüft, 190 abgewiesen. |
| 2 | **Ein einzelnes großes Projekt legte den Server für alle still.** Jeder Mitarbeiter konnte es anlegen, die Freigabe blockierte 14,5 Sekunden lang jede andere Anfrage. | Freigaben und Protokolle rechnen in einem eigenen Thread (`server/rechner.ts`), höchstens 15 Sekunden und je Person nur einmal zugleich. Längste Wartezeit anderer danach: 14 Millisekunden. |
| 3 | **Entzogene Admin-Rechte ließen sich zurückholen.** Einladungen und Passwort-Links, die jemand vorher erzeugt hatte, blieben gültig, auch für fremde Konten. | Wer kein Admin mehr ist, verliert alle selbst erzeugten Links. Wer sein Passwort ändert, macht offene Passwort-Links für sein Konto ungültig. |

### Mittel

| Nr. | Fund | Änderung |
| --- | --- | --- |
| 4 | **Fremde konnten ein Konto gezielt aussperren**, indem sie zehnmal ein falsches Passwort schickten. | Gezählt wird je Konto und Anschluss. Zusätzlich gelten höchstens 100 Versuche je Konto über alle Anschlüsse, damit verteiltes Raten begrenzt bleibt. |
| 5 | **Ungültige Einladungslinks lösten ohne Bremse teure Berechnungen aus.** | Erst wird der Link geprüft, dann gerechnet; Fehlversuche zählen. Höchstens zwei Passwortberechnungen laufen zugleich. |
| 6 | **Ein IPv6-Anschluss konnte die Bremse umgehen**, weil er unzählige Adressen hat. | Adressen eines Anschlusses (/64) zählen zusammen. |
| 7 | **Der Name eines Geschosses kam ungeprüft in die Seite.** Eine präparierte Projektdatei konnte so Inhalte einschleusen. Auf dem eigenen Server verhinderten die Schutzregeln, dass dabei Programmcode lief, in der Demo nicht. | Name maskiert. Danach durchsuchte ein Zufallstest mit rund 1.400 Bedienschritten die Oberfläche ohne weiteren Fund. |
| 8 | **Der Demo auf GitHub Pages fehlten die Schutzregeln**, die der Server mitschickt. | Die Regeln (Content-Security-Policy) stehen jetzt zusätzlich in der Seite selbst. |
| 9 | **Eine fremde Webseite konnte den Download aller Firmendaten auslösen.** Lesen konnte sie die Daten nicht, es entstand aber ein Eintrag in der Prüfsummenkette. | Der Server lehnt jeden Aufruf ab, den der Browser als fremd kennzeichnet. |
| 10 | **Präparierte Dateien ließen die App hängen oder abstürzen:** eine DXF mit unsinnigem Bogen, ein Gerät neben seiner Wand. | Bögen haben höchstens eine Runde, Geräte zählen am Ende ihrer Wand. |
| 11 | **Halbe Emojis, Nullzeichen und unmögliche Tage führten zu Serverfehlern.** Dabei konnten Eingaben im Protokoll des Servers landen. | Zeichen werden ersetzt, unmögliche Tage abgelehnt. Das Protokoll enthält keine Zusatzfelder der Datenbank mehr. |

### Niedrig

| Nr. | Fund | Änderung |
| --- | --- | --- |
| 12 | Das Windows-Programm antwortete auch unter fremden Namen, die jemand auf den eigenen Computer umleitet. | Nur noch `127.0.0.1` und `localhost`. |
| 13 | Das fertige Windows-Programm ließ sich über Umgebungsvariablen und Startschalter als Werkzeug für fremden Code benutzen. | Diese Schalter sind beim Bauen abgestellt, Gerätezugriffe gesperrt. |
| 14 | Der Container hatte mehr Rechte als nötig. | Dateisystem schreibgeschützt, keine Sonderrechte, keine neuen Rechte. |
| 15 | Auf GitHub lief fremder Code aus npm in Abläufen mit Schreibrecht. | Bauen und Veröffentlichen sind getrennt, nur das Veröffentlichen hat Schreibrecht. |
| 16 | Bei acht Bauwerkzeugen des Windows-Programms waren Lücken bekannt. Im ausgelieferten Programm stecken sie nicht. | Aktualisiert, `npm audit` meldet nichts mehr. Ein wöchentlicher Ablauf prüft das weiter. |
| 17 | Einige Schutzangaben fehlten in den Antworten des Servers. | Ergänzt, auch Kamera, Mikrofon und Standort sind für die Seite gesperrt. |
| 18 | Ein vergessenes `HINTER_PROXY=ja` oder fehlendes HTTPS fiel nicht auf. | Hinweis im Protokoll des Servers und auf der Seite „Betrieb“. |
| 19 | Ein ungewöhnlicher Fehlerbericht beschäftigte die Telemetrie unnötig lange. | Suche begrenzt. |

## Geprüft und in Ordnung

- **Trennung und Rechte:** fremde Firmen, nicht freigegebene Projekte, Aufrufe ohne Anmeldung oder mit zu kleiner Rolle
- **Kundenlink:** 163 Textfelder mit je einem Kennwort gefüllt. Sichtbar waren nur Projektname, Geschoss- und Raumnamen, Name und Anschrift des Kunden. Preise, Notizen, Hersteller und Protokolle fehlten wie vorgesehen.
- **Passwörter und Sitzungen:** Passwörter mit scrypt, Sitzungen und Einladungen nur als Prüfsumme gespeichert, Keks nicht für Skripte lesbar
- **Beschädigte Eingaben:** rund 16.000 zufällig veränderte Projekte, 250.000 DXF- und 88.000 Katalogdateien
- **Tabellen:** Zellen in den Ausgaben der App, die Excel als Formel läse, werden entschärft
- **Abhängigkeiten der App:** keine bekannten Lücken

## Bewusst hingenommen

- **Aussperren bleibt mit Aufwand möglich:** Wer zehn oder mehr Anschlüsse hat, kann ein Konto für höchstens 15 Minuten am Stück sperren. Ohne diese Grenze wäre verteiltes Raten frei.
- **Admins können jedes Konto übernehmen**, weil sie Passwort-Links ausstellen. Davor schützt der zweite Faktor.
- **Kundenlinks laufen nicht ab.** Sie gelten, bis jemand sie im Projekt zurückzieht.
- **Wer die Datenbank lesen kann, sieht alles,** auch Kundenlinks und die Geheimnisse des zweiten Faktors. Die automatische Sicherung ist verschlüsselt, die des Windows-Programms nicht.
- **Auf den Geräten liegen Projekte unverschlüsselt im Browser,** bis man sich abmeldet.
- **Ohne `SPEICHER_JE_FIRMA_MB` ist der Speicherplatz nicht begrenzt.** Projekte und Versionen zählen auch mit Grenze nicht mit.
- **Das Windows-Programm ist nicht signiert.** Ob das Setup echt ist, zeigt nur die Herkunft von der Releases-Seite.
- **Bausteine der GitHub-Abläufe** sind über ihre Hauptversion festgelegt, nicht über eine feste Prüfsumme.

## Für Betreiber

1. Auf die neueste Version aktualisieren.
2. Außerhalb des eigenen Netzes nur mit HTTPS betreiben, dann `HINTER_PROXY=ja` setzen. Läuft der Proxy auf demselben Rechner, zusätzlich `PORT=127.0.0.1:8080`.
3. Zweiten Faktor für alle Admins einschalten und mindestens zwei Admins anlegen.
4. Eigenes `DB_PASSWORT` vor dem ersten Start setzen.
5. Automatische Sicherung mit einem zweiten Ort einrichten.

Einzelheiten stehen in [Selbst hosten](selbst-hosten.md).
