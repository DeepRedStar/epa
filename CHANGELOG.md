# Änderungsprotokoll

Alle nennenswerten Änderungen an der App stehen hier, die neueste zuerst.

## 0.48.0 – 2027-01-02

KNX-Gruppenadressen für die ETS. Der Import in die ETS ist noch nicht erprobt.

### Neu

- Gruppenadressen für alle KNX-Schaltungen als XML-Datei für die ETS, mit Namen nach Raum und Gerät und mit Datenpunkttyp
- Die Adressen werden beim ersten Speichern festgeschrieben und ändern sich durch spätere Planänderungen nicht mehr.
- Blatt „KNX-Gruppenadressen“ in den Unterlagen. In der Kundenmappe ist es nicht voreingestellt.

### Geändert

- In der Smart-Home-Geräteliste steht bei KNX jetzt die festgeschriebene Adresse zum Schalten.

## 0.47.0 – 2027-01-02

Installationsplan als DXF

### Neu

- Installationsplan als DXF für CAD-Programme, je Geschoss eine Datei: maßstäblich, mit Ebenen für Wände, Geräte, Leitungen und Datennetz, Zeichen als Blöcken und einer Legende
- Wurde der Grundriss als DXF eingelesen, liegt die Ausgabe genau auf diesem Plan, in dessen Einheit. Bereits eingelesene Pläne dafür bitte noch einmal einlesen
- Rückbau und Abbruch liegen auf eigenen, zunächst ausgeblendeten Ebenen.

### Geändert

- In der Legende des gedruckten Installationsplans stehen die Farben für Umbau und Abbruch jetzt nach den Zeichen.

## 0.46.0 – 2027-01-02

Sicherheitsprüfung. Alle früheren Versionen sind betroffen, bitte aktualisieren. Einzelheiten und Restrisiken: [docs/sicherheit.md](docs/sicherheit.md)

### Sicherheit

- Die Bremse gegen Passwortraten zählt auch gleichzeitige Versuche, ebenso beim zweiten Faktor, und fasst IPv6-Adressen eines Anschlusses zusammen
- Fremde können ein Konto nicht mehr mit zehn falschen Passwörtern aussperren
- Wer kein Admin mehr ist, verliert selbst erzeugte Einladungen und Passwort-Links; ein Passwortwechsel macht offene Passwort-Links ungültig
- Freigaben und Protokolle rechnen in einem eigenen Thread mit Zeitgrenze. Ein großes Projekt hält den Server nicht mehr für alle an
- Geschossnamen aus fremden Projektdateien können keine Inhalte mehr in die Seite einschleusen
- Die Demo hat dieselben Schutzregeln wie der Server; der Server lehnt Aufrufe ab, die fremde Seiten auslösen
- Windows-Programm, Container und GitHub-Abläufe laufen mit weniger Rechten

### Behoben

- Halbe Emojis und Nullzeichen in Texten verhinderten das Speichern
- Unmögliche Tage wie der 30. Februar führten zu einem Serverfehler, auch beim Abschließen eines Protokolls
- Manche beschädigten DXF- und Projektdateien ließen die App hängen oder abstürzen.

### Neu

- Hinweise für Admins, wenn HTTPS fehlt oder `HINTER_PROXY` vergessen wurde
- `SECURITY.md` mit dem Weg, Lücken vertraulich zu melden, und eine wöchentliche Prüfung der Abhängigkeiten

### Geändert

- In `compose.yaml` läuft die App mit schreibgeschütztem Dateisystem. Bitte die neue Datei übernehmen
- Projekte, die der Server nicht in 15 Sekunden berechnen kann, lassen sich nicht freigeben oder abschließen. Das betrifft erst Pläne mit mehreren Tausend Wänden.

## 0.45.0 – 2027-01-02

Ein Server je Betrieb, automatische Sicherung, zweiter Faktor, Telemetrie mit Zustimmung

### Neu

- Automatische verschlüsselte Sicherung jede Nacht, geprüft, auf Wunsch an einen zweiten Ort über WebDAV; Zurückspielen per Befehl
- Zweiter Faktor mit Authenticator-App und Ersatzcodes
- Alle Daten des Betriebs als ZIP-Archiv mit wieder einlesbaren Projektdateien
- Seite „Betrieb“ und die Adresse `/api/gesund` für Überwachungsdienste
- Telemetrie, nur nach Zustimmung eines Admins: Version, grobe Größe, Fehler ohne deren Text. Ohne eingetragenen Empfänger bleibt sie aus, zurzeit gibt es keinen.

### Geändert

- Ein Server gehört jetzt zu einem Betrieb, neue Nutzer kommen nur über eine Einladung. Entfernt sind offene Registrierung (`REGISTRIERUNG`), Einladungen für weitere Firmen und die Firmenliste. Vorhandene Firmen bleiben nutzbar
- Den Betrieb des Servers sehen alle Admins, nicht nur das erste Konto
- `SPEICHER_JE_FIRMA_MB` zählt auch abgeschlossene Dokumente und deren Fotos
- `compose.yaml` hat ein zweites Volume `sicherung`
- Neuer Baustein qrcode-generator (MIT) für den QR-Code des zweiten Faktors.

### Behoben

- Die Startseite konnte sich beim Nachreichen von Änderungen über eine gerade geöffnete Seite wie Konto oder Produktlager legen.

## 0.44.0 – 2027-01-02

Stromlaufplan der ganzen Anlage und Prüfbogen

### Neu

- Einpoliger Stromlaufplan vom Hausanschluss bis zu den Abgängen aller Verteiler, mit Querverweisen und Schriftfeld; in der Kundenmappe enthalten
- Prüfbogen für Grenzwerte zum Drucken: erfundene Werte zuerst, mit Platz für Quelle, Haken und Unterschrift.

## 0.43.0 – 2027-01-02

Übergabe an Handwerkersoftware

### Neu

- Leistungsverzeichnis als GAEB-Datei (DA XML 3.3, X83) mit Positionen und Mengen, ohne Preise
- Excel-Datei mit Hersteller, Artikelnummer, Materialpreis und Einzelpreis
- Mengen wahlweise aus dem Plan oder aus dem Aufmaß.

### Geändert

- Die CSV-Datei der Materialliste hat dieselben Spalten wie die Excel-Datei und enthält auch weitere Leistungen
- Server und Browser nutzen denselben Baustein für ZIP-Dateien.

## 0.42.0 – 2027-01-01

Richtwerte laden, Produktlager mit Selektivitätstabellen der Hersteller

### Neu

- „Grenzwerte“ auch ohne Server: Datei mit Richtwerten laden oder Werte selbst ändern. Die App kennzeichnet sie überall als nicht in jedem Fall VDE-konform und nennt, wie viele Angaben noch erfunden sind
- Mit Server lässt sich ein Entwurf auf dem eigenen Gerät ausprobieren, bevor er freigegeben ist
- Produktlager: Schutzgeräte und Selektivitätstabellen aus Katalogdatei, BMEcat oder CSV laden, durchsuchen und entfernen
- Baureihen je Einbauort wählen. Die App vergleicht die Grenze der Herstellertabelle mit dem Kurzschlussstrom
- Artikelnummern in der Materialliste
- Erfundene Beispieldaten zum Ausprobieren.

Echte Normwerte und Herstellertabellen sind nicht enthalten. Prüfprotokolle brauchen weiter eine freigegebene Fassung.

## 0.41.0 – 2027-01-01

Bauform der Wände, Steckdosen mit eigenem Stromkreis, Leitungen von Hand führen

### Neu

- Bauform je Wand: Mauerwerk, Beton, Hohlraum, Holzständer, Vorwand oder auf Putz, dazu „Tragende Wand“. Auf alle Außen- oder Innenwände übertragbar
- Die Bauform bestimmt Schlitze, Art der Gerätedosen und die voreingestellte Verlegeart
- Schlitze in tragenden Wänden als eigene Spalte
- Aus einer Mehrfachsteckdose die linke oder rechte abtrennen und mit eigenem Stromkreis versorgen, der Rahmen bleibt
- „Eigener Stromkreis“ auch für einzelne Steckdosen
- Leitungen im Plan an eine andere Wand ziehen, mit mehreren Punkten, oben oder unten an der Wand
- Ende einer Leitung an ein anderes Gerät umhängen.

### Geändert

- Mehrfachsteckdosen zählen im Stromkreis als ein Anschluss, weil sie gebrückt sind. Bisher zählte jeder Einsatz.

## 0.40.0 – 2027-01-01

Baustelle: was ein Elektromeister zwischen Planung und Prüfung braucht

### Neu

- Mehrfachsteckdosen bis fünffach, mit Zahl im Plan. Jeder Einsatz zählt bei Material, Ausstattung und Stromkreis
- Abdeckrahmen in der Materialliste, auch für Schalter und Datendosen direkt nebeneinander
- Wandansichten mit Maßen ab der Raumecke, Höhen, Öffnungen und Leitungen
- Liste der Schlitze, Dosen und Durchbrüche je Geschoss, per Knopf ins Angebot
- Stromkreisverzeichnis für die Verteilertür, auch in der Kundenmappe, und Beschriftungsstreifen in echter Breite
- Arbeitsstand je Raum mit Erinnerung an Fotos vor dem Verputzen
- Bautagebuch mit Stunden und Regiebericht, nicht im Kundenlink
- Zuschlag für Kleinmaterial in % im Angebot
- Übliche Höhe der Schalter je Projekt.

### Geändert

- Leitungen zu Deckenleuchten laufen geradeaus über die Decke, Leuchten eines Raums hängen direkt aneinander. Bisher ging es an den Wänden entlang. Die Längen werden dort kürzer.

## 0.39.0 – 2026-12-29

Leitungen laufen nur noch waagerecht und senkrecht, Höhen der Steckdosen einstellbar

### Neu

- Schritt „Geräte“: übliche Höhe der Steckdosen und Höhe über Arbeitsflächen je Projekt. Geplante Steckdosen auf der bisherigen Höhe gehen mit, vorhandene und von Hand gesetzte bleiben
- Auswahl, auf welcher der beiden Höhen neue Steckdosen sitzen, dazu Knöpfe an der einzelnen Steckdose
- Die Legende im Installationsplan nennt die eingestellte Höhe, Abweichungen stehen am Gerät.

### Geändert

- Leitungen zu Leuchten neben einem Wandende, zum Steigpunkt und von der Erdtrasse ins Haus knicken im rechten Winkel ab, statt schräg zu laufen. Die Längen werden dort etwas größer
- Im Plan führt auch das letzte Stück zum Symbol im rechten Winkel zur Wand.

### Behoben

- Windows-Programm: Beim Start fragte es weiterhin ein Wörterbuch bei Google an. Die Korrektur in 0.38.0 reichte nicht.

## 0.38.0 – 2026-12-29

Weniger Stromkreise und FI, Selektivität. Auslöser war der erste Test auf einem Windows-PC.

### Neu

- Auswahl „Stromkreise“ im Schritt „Leitungen“: Steckdosen je Raum und Licht je Geschoss, oder beides je Raum zusammen
- Anzahl der FI am Verteiler einstellbar, die Aufteilung übernimmt die App
- Abschnitt „Selektivität“ im Schritt „Verteiler“: die Kette vom Hausanschluss bis zu den Sicherungen, auch wenn Angaben fehlen
- FI als selektiv (Typ S) kennzeichnen. Vor einem Unterverteiler mit eigenen FI weist die App darauf hin, für Stromkreise mit FI-Pflicht lehnt sie ihn ab.
- Abschnitt `aufteilung` in der Regeldatei: höchstens Steckdosen, Leuchten und Leistung je Stromkreis (Platzhalter). Eigene Regeldateien ohne ihn gelten weiter, dann fasst die App unbegrenzt zusammen.

### Geändert

- Die App schließt Steckdosen und Leuchten nicht mehr einzeln an. Vier Räume mit je drei Steckdosen brauchen 5 statt 16 bis 28 Stromkreise und 2 statt 3 bis 5 FI. Vorhandene Projekte ändern sich erst mit „Alle Leitungen neu verlegen“.
- Gemeinsam geschaltete Leuchten hängen auch mit Abzweigdosen aneinander: ein Kabel zur ersten, dann weiter zur nächsten. Elektrisch bleiben sie parallel.
- Steckdosen kommen möglichst an einen anderen FI als das Licht ihres Raums.
- Die Vorsicherung eines Unterverteilers ist so groß vorgeschlagen, dass sie selektiv ist. Die Zuleitung kann dadurch dicker werden. Der Vergleich erscheint auch ohne erfassten Hausanschluss.

### Behoben

- In „Räume“ und „Türen und Fenster“ ließ sich eine Wand im Plan nicht antippen, wenn eine Leitung darin lag.
- Windows-Programm: Wer es schloss und sofort wieder öffnete, sah nichts. Jetzt startet es nach dem Aufräumen neu.
- Windows-Programm: Es versuchte beim Start, Wörterbücher für die Rechtschreibprüfung von Google zu laden.

## 0.37.0 – 2026-12-29

Windows-Programm

### Neu

- [Elektroplaner für Windows](docs/windows.md): Installer ohne Docker und ohne Administratorrechte, mit Konten, eigenen Grenzwerten und abgeschlossenen Protokollen auf einem PC
- Sicherung speichern und zurückspielen über das Menü, dazu eine automatische Sicherung vor jeder neuen Version
- GitHub baut den Installer, installiert und startet ihn zur Probe und hängt ihn an das Release

### Geändert

- Docker und Windows-Programm starten denselben Server (`server/start.ts`). Am Betrieb mit Docker ändert sich nichts.

## 0.36.0 – 2026-12-29

Ohne Installation testen

### Neu

- „Als Datei sichern“ und „Projektdatei öffnen“ auf der Startseite: ein Projekt samt Plänen und Fotos als einzelne Datei, zum Sichern und für andere Geräte
- App installierbar auf PC, Tablet und Handy, mit eigenem Symbol
- „Rückmeldung geben“ auf der Startseite und in jedem Schritt: Text zum Kopieren oder vorausgefüllte Meldung bei GitHub, ohne Projektdaten
- [Anleitung zum Mittesten](docs/testen.md) und Formulare für Meldungen

### Geändert

- Die App bittet den Browser, Projekte bei Platzmangel nicht zu löschen, und weist deutlicher auf das Sichern hin.

### Behoben

- Fotos zu Anmeldungen beim Netzbetreiber fehlten, wenn ein Projekt aus dem Browser auf den Server übernommen oder ohne Netz mitgenommen wurde.
- Auf dem Handy ragte „Neues Projekt“ rechts aus dem Bild.

## 0.35.0 – 2026-12-29

Messprotokoll für Datenleitungen

### Neu

- „Messprotokoll Datennetz“ im Schritt „Protokolle“: ein Eintrag je Kupferleitung und je Faserpaar, mit Port, Dose und Nummer wie auf dem Etikett. [Mehr dazu](docs/protokolle.md#messprotokoll-datennetz)
- Kupfer mit Länge, Reserve, Verdrahtung und Ergebnis des Messgeräts, Glasfaser mit Länge, Dämpfung je Faser und Zuordnung
- Messwerte aus einer CSV-Datei einlesen, zugeordnet über die Kabelnummer
- Unterschrift, Abschluss, Berichtigung, Archiv und Kundenmappe wie beim Prüfprotokoll
- Grenzwerte für die Dämpfung je Fasertyp und Steckverbindung

### Beim Aktualisieren

- Die Regeldatei kennt neue, freiwillige Werte: `netz.lwlDaempfung` und `netz.steckerDaempfung`. Fehlen sie in Ihren eigenen Grenzwerten, steht die Dämpfung im Messprotokoll auf „Prüfen“ und braucht eine Bemerkung.
- Wegen der neuen Werte in der mitgelieferten Regeldatei sind Unterschriften in offenen Entwürfen neu zu leisten, wenn Sie keine eigenen Grenzwerte nutzen.

## 0.34.0 – 2026-12-29

Datennetz mit Kupfer, Glasfaser und Patchfeldern

### Neu

- Datendosen mit 1 bis 4 Anschlüssen, jeder mit eigener Leitung. Neue Dosen sind Doppeldosen. [Mehr dazu](docs/datennetz.md)
- Kupferleitungen Cat 5e bis Cat 8 mit Schirmung U/UTP, F/UTP, U/FTP oder S/FTP; Dosen und Patchfelder Cat 5e, 6, 6A oder 8
- Glasfaserdose und Glasfaserleitungen OM3, OM4, OS2 mit 2 bis 24 Fasern
- Patchfelder mit Portbelegung am Bildschirm, als Unterlage und als CSV. „Nummern festschreiben“ hält auch die Ports fest.
- Mehrere Netzwerkverteiler lassen sich mit Kupfer oder Glasfaser verbinden.
- Prüfungen: schwächstes Teil der Strecke, Schirm am Potentialausgleich, Länge je Leitungsart, verschiedene Fasern, Kupfer im Erdreich, nicht verbundene Verteiler

### Geändert

- Glasfaser braucht keine Trennung von Stromleitungen.
- Mehrere gleiche Leitungen stehen in der Kabelliste als „2 × …“ statt hintereinander.

### Beim Aktualisieren

- Vorhandene Projekte bleiben, wie sie sind, bis Sie im Schritt „Leitungen“ eine Leitungsart wählen.
- Die Regeldatei kennt neue, freiwillige Werte: `netz.cat8Laenge`, `netz.lwlLaenge` und `kabel.durchmesser.lwl`. Haben Sie eigene Grenzwerte freigegeben, fehlen sie dort. Bis zur nächsten Fassung stehen Glasfaser und Cat 8 auf „Prüfen“.

## 0.33.0 – 2026-12-29

Smart-Home-Systeme und Prüferlaubnis für Meister

### Neu

- Smart-Home-System je Schaltung oder für alle zugleich: KNX, Loxone, Homematic IP, Busch-free@home, eNet, Eltako, Shelly. Materialliste, Schaltplan-Blatt und Geräteliste nennen das System und die nötige Zentrale. [Mehr dazu](docs/schaltungen.md#systeme)
- Aktor in der Schalterdose statt im Verteiler, mit Neutralleiter am Schalter, tiefer Dose und Tastern als weiteren Bedienstellen

### Geändert

- **Meister dürfen Prüfprotokolle abschließen und Grenzwerte freigeben**, ohne als Prüfer eingetragen zu sein. Mitarbeiter und Admins brauchen weiter den Eintrag. Fehlt die Qualifikation, steht im Dokument „Meister“.
- Die Smart-Home-Geräteliste hat eine Spalte mehr: „Bauart“.

### Beim Aktualisieren

- Prüfen Sie unter „Nutzer verwalten“, wer die Rolle Meister hat: Diese Personen dürfen ab jetzt Prüfprotokolle abschließen.

## 0.32.0 – 2026-12-29

Seite für eigene Grenzwerte

### Neu

- Grenzwerte in der App eintragen, abschnittsweise bestätigen und freigeben, statt eine Datei zu bearbeiten. [Mehr dazu](docs/grenzwerte.md)
- Eigene Werte gelten je Firma. Freigegebene Fassungen lassen sich nicht mehr ändern, nur ablösen oder zurückziehen.
- Entwurf als Datei sichern und laden

### Geändert

- Ein Protokoll lässt sich nur mit den Grenzwerten abschließen, die auf dem Bildschirm galten. Haben sie sich geändert, muss die Seite neu geladen werden.

### Beim Aktualisieren

- Die Datenbank wird erweitert (Schritt 9). Vorher sichern.
- Eine selbst eingebundene Regeldatei gilt weiter, bis eine Firma eigene Werte freigibt.

## 0.31.0 – 2026-12-29

Gleichstromseite der Photovoltaik und Betrieb bei Netzausfall

### Neu

- Strings prüfen: Spannung bei Kälte und Hitze, Kurzschlussstrom und Spannungsfall mit Werten aus den Datenblättern. [Mehr dazu](docs/energie.md#gleichstromseite)
- Speicher mit Ersatzbetrieb: Reicht die Leistung, wie lange hält er voll geladen? [Mehr dazu](docs/energie.md#ersatzbetrieb)

### Geändert

- Ein Speicher mit Ersatzbetrieb steht auf „Prüfen“, bis die Last bei Netzausfall eingetragen ist.

## 0.30.0 – 2026-12-29

Nachträge mit Zustimmung des Kunden

### Neu

- Beim Freigeben einer Version den Kunden um Zustimmung bitten. Er sieht im Kundenlink die Unterschiede im Material ohne Preise und stimmt zu oder lehnt ab. [Mehr dazu](docs/unterlagen.md#nachtrag-mit-zustimmung-des-kunden)
- Die Antwort steht mit Name und Zeit unter „Versionen“ und lässt sich nicht mehr ändern. Mit eingerichtetem E-Mail-Versand bekommt der Besitzer des Projekts eine Nachricht.

### Beim Aktualisieren

- Die Datenbank wird erweitert (Schritt 8). Vorher sichern; ein Weg zurück auf 0.29.0 ist nicht vorgesehen.

## 0.29.0 – 2026-12-29

Messwerte einlesen, Lageplan, Schwimmbecken und Sauna

### Neu

- Messwerte aus der CSV-Datei eines Prüfgeräts ins Prüfprotokoll übernehmen, mit Vorschau. [Mehr dazu](docs/protokolle.md#messwerte-einlesen)
- Lageplan mit Außenbereichen, Gräben, Geräten draußen und Nordpfeil. [Mehr dazu](docs/unterlagen.md#lageplan)
- Schwimmbecken und Saunaofen einzeichnen, Schutzbereiche im Plan und in der Prüfung. [Mehr dazu](docs/raeume.md#schwimmbecken-und-sauna)
- Smart-Home-Geräteliste als CSV, mit Spalte für Adresse oder Kanal

## 0.28.0 – 2026-12-29

Angebot und Aufmaß. [Mehr dazu](docs/unterlagen.md#angebot-und-aufmaß)

### Neu

- Angebot aus der Materialliste mit Stundensatz, Montagezeit je Position, Materialzuschlag, weiteren Leistungen und Umsatzsteuer
- Aufmaß: eingebaute Mengen neben den geplanten, auch für Teile, die nicht mehr im Plan stehen
- Positionen ohne Preis stehen als „offen“ im Angebot, dazu eine Warnung

## 0.27.0 – 2026-12-29

Umbau, wiederkehrende Prüfung, Kundenmappe und freigegebene Regeldatei. [Mehr dazu](docs/protokolle.md)

### Neu

- Protokoll „Wiederkehrende Prüfung“ mit eigenen Prüfpunkten, umfasst zunächst alle Stromkreise
- „Checkliste vor Arbeitsbeginn“ mit den fünf Sicherheitsregeln und Gefährdungen
- Kundenmappe: Deckblatt mit Inhalt und Hinweisen, Unterlagen ohne Preise, abgeschlossene Protokolle
- Wände beim Umbau als neu oder Abbruch kennzeichnen, im Plan, in 3D und im Rückbauplan
- Regeldatei mit Ausgabestand und Freigabe durch eine benannte Person
- Das Projekt merkt sich die freigegebene Regeldatei und meldet, wenn sie gewechselt hat

### Geändert

- Prüfprotokolle lassen sich nur noch abschließen, wenn die Regeldatei `stand` und `freigabe` enthält. **Wer selbst hostet und eigene Werte nutzt, muss beides ergänzen.**
- Eine Wand in einem Umbauprojekt zu löschen vermerkt sie zuerst als Abbruch, wie bei Geräten

## 0.26.0 – 2026-12-29

Mehrere Wohnungen und der Hausanschluss im Plan. [Mehr dazu](docs/hausanschluss.md)

### Neu

- Wohnungen mit eigenem Zähler: Bedarf, Stromkreise und Vorsicherung je Wohnung, dazu Allgemeinstrom
- Hinweis, wenn ein Raum an den Zählern zweier Wohnungen hängt
- Hausanschlusskasten und Zählerschrank als Bauteile im Plan und in 3D, mit Hauptleitung
- Länge der Hauptleitung lässt sich aus dem Plan übernehmen

### Geändert

- Anzahl der Wohnungen und Zähler beim Hausanschluss ergibt sich aus den angelegten Wohnungen, solange nichts anderes eingetragen ist

## 0.25.0 – 2026-12-29

Weitere Schaltungen und Stromlaufpläne. [Mehr dazu](docs/schaltungen.md)

### Neu

- Dimmer, Bewegungsmelder und Zeitschaltung mit Prüfung, Adern, Platz im Verteiler und Material
- Stromlaufplan je Schaltung, am Bildschirm und in den Unterlagen
- Zweiphasige Geräte, zum Beispiel Kochfelder
- Vorrangschaltung: Ein großes Gerät ist aus, solange ein anderes läuft. In der Leistungsbilanz zählt dann nur das größere
- Hauptleitung, Zählerplatz und Schutzgerät vor dem Zähler in der Materialliste

### Geändert

- Im Bestand steht ein Hinweis, dass Hauptleitung und Zählerplatz nicht enthalten sind

## 0.24.0 – 2026-12-29

Erdung, Schutzgeräte und Ausstattung. [Mehr dazu](docs/schutz.md)

### Neu

- Erder, Potentialausgleich, Überspannungsschutz und Brandschutzschalter mit Prüfung, Platz im Verteiler und Material
- Vergleich der Ausstattung je Raum mit drei Stufen
- Prüfung von Höhen und Abständen für barrierefreies Planen
- Ebenen und Filter nach Stromkreis in Plan und 3D-Ansicht

## 0.23.0 – 2026-12-29

Kabelmanagement (Paket I). [Mehr dazu](docs/kabel.md)

### Neu

- Kabelnummern, Kabelliste, Etiketten und Export als CSV, auch für die Materialliste
- Rohre, Kanäle und Schächte mit Füllgrad, Reserve und Trennsteg
- Durchführungen durch Decken, Brandwände und ins Erdreich mit System, Datum und Fotos
- Klemmenplan je Dose, Bestellung in Ringen mit Rest

### Geändert

- Die Materialliste enthält jetzt Verbindungsklemmen, Rohre und Kanäle

## 0.22.0 – 2026-12-29

Daten, Fernsehen, Sprechanlage, Bus und Melder (Paket H, Teil 2). [Mehr dazu](docs/datennetz.md)

### Neu

- Eigenes Leitungsnetz mit 18 Arten von Teilen, automatische Verbindung als Stern oder Buslinie
- Prüfung von Längen, Ringen, Trennung von Stromleitungen, Kameras und Rauchwarnmeldern
- Vorschlag für Rauchwarnmelder nach der Nutzung der Räume
- Plan für Daten, Bus und Melder in den Unterlagen und in der Kundenansicht, Material mit eigener Gruppe
- Bestand, Rückbau und Befunde gelten auch für diese Teile

## 0.21.0 – 2026-12-29

Rollladen, Sonnenschutz und Smart-Home (Paket H, Teil 1). [Mehr dazu](docs/schaltungen.md)

### Neu

- Antriebe für Rollladen, Jalousie und Markise, geschaltet mit „Auf und Ab, verriegelt“
- Prüfung von Windschutz, Rettungsweg, Zentralsteuerung und mehreren Antrieben an einem Schalter
- Schaltungen über Bus oder Funk: Taster ohne Stromkreis, Aktoren und Bus-Spannungsversorgung im Verteiler
- Vergleich von Schaltern und Bus nach Leitung, Stromkreisen, Platz und Preis

### Geändert

- Schalter mehrerer Antriebe teilen sich beim automatischen Anschließen je Geschoss einen Stromkreis

## 0.20.0 – 2026-12-29

Energietechnik (Paket G aus dem Erweiterungskonzept). [Mehr dazu](docs/energie.md)

### Neu

- Photovoltaik und Speicher als Quellen, mit eigenen Zeichen im Plan
- Wallbox, Wärmepumpe und Klimaanlage mit eigenen Angaben und Punkten zum Bestätigen
- Lastmanagement mit Rangfolge und Obergrenze in der Leistungsbilanz
- Prüfung von Einspeisung, Schieflast, Spannungsanhebung und Sammelschiene
- Anmeldungen mit Stand, Datum, Notiz und Fotos der Schreiben
- Unterlage „Energie und Anmeldungen“, Steuer- und Gleichstromleitungen in der Materialliste

### Geändert

- Regeldatei: Abschnitt `energie` mit erfundenen Platzhaltern, Abschnitt `anmeldung` mit Schwellen aus Gesetz und Verordnung samt Quelle

## 0.19.0 – 2026-12-29

Räume, Bäder und Außenbereich (Paket F aus dem Erweiterungskonzept). [Mehr dazu](docs/raeume.md)

### Neu

- Raumarten mit verlangter Schutzart und FI-Prüfung
- Wanne und Dusche mit Schutzbereichen in Plan und 3D, Prüfung der Geräte darin
- Schutzart (IP) und Schutzklasse je Gerät, im Plan und in der Materialliste
- Außenbereich, Außenleuchten mit Höhe, Nebengebäude mit Unterverteiler
- Erdtrassen mit Tiefe, Schutzrohr und Mitverlegung; Erdkabel und Warnband in der Materialliste

### Geändert

- Regeldatei: Abschnitt `umgebung` und Verlegeart `D`, beide mit erfundenen Platzhaltern
- Prüfprotokoll: Punkte für Außenbereich und Erdkabel

## 0.18.0 – 2026-12-29

Protokolle und Nachweise (Paket E aus dem Erweiterungskonzept).

### Neu

- Schritt „Protokolle“ mit Prüfprotokoll, Abnahmeprotokoll, Übergabebericht und Bestandsbericht
- Messwerte je Stromkreis mit Bewertung, Messgeräte mit Kalibrierung, Mängel mit Frist
- Unterschrift auf dem Bildschirm. Jede spätere Änderung macht sie ungültig
- Abschließen auf dem Server: Das Dokument ist danach unveränderlich, Fehler werden mit Grund berichtigt
- Prüfsummenkette je Firma, Sperre in der Datenbank, Prüfseite für ausgedruckte Dokumente, Archiv zum Herunterladen
- Rolle „Prüfer“ mit Qualifikation, Aufbewahrungsfristen je Dokumentart, Hinweis auf fällige Prüfungen
- Projekte archivieren und zurückholen
- `ZEITSTEMPEL_URL` für einen externen Zeitstempel, voreingestellt aus
- [Vorlage für eine Verfahrensbeschreibung](docs/verfahren.md)

### Geändert

- Projekte mit abgeschlossenen Dokumenten lassen sich nicht mehr löschen, nur archivieren
- Regeldatei: Abschnitt `pruefung` mit erfundenen Platzhaltern
- Datenbankschritt 7. Vor dem Aktualisieren sichern, der Weg zurück auf eine ältere Version geht nicht

## 0.17.0 – 2026-12-29

Bestandsaufnahme, zweiter Teil: Fotos, Rundgang und Arbeiten ohne Netz.

### Neu

- Fotos an Befunden, Geräten, Leitungen und Räumen, am Handy direkt mit der Kamera. Sie werden verkleinert, Angaben der
  Kamera wie der Standort fallen dabei weg
- Rundgang: Liste vom Hausanschluss über die Verteiler durch jeden Raum, zum Abhaken
- Arbeiten ohne Netz auf dem Server: Geöffnete Projekte liegen auch auf dem Gerät. Änderungen, Fotos und neue Projekte werden
  übertragen, sobald die Verbindung wieder da ist
- Hat inzwischen jemand anderes geändert, wird der eigene Stand als Kopie gesichert, nichts wird überschrieben
- Mit HTTPS startet die App auch ohne Verbindung, im Browser-Modus und in der Demo ebenso
- `SPEICHER_JE_FIRMA_MB` begrenzt auf dem Server den Platz für Pläne und Fotos je Firma

### Geändert

- Pläne und Fotos liegen im Browser-Modus in einem größeren Speicher (IndexedDB), ältere bleiben lesbar
- Datenbankschritt 6. Vor dem Aktualisieren sichern, der Weg zurück auf eine ältere Version geht nicht

## 0.16.0 – 2026-12-29

Bestandsaufnahme, erster Teil (Paket D aus dem Erweiterungskonzept), und Rückmeldungen zum Hausanschluss.

### Neu

- Projektart: Neubau, Erweiterung, Änderung, Teilneubau, Sanierung, nur Bestandsaufnahme
- Status je Gerät und Leitung: neu, Bestand bleibt, Bestand wird ersetzt, Rückbau, vermutet
- Umschalter „Ich erfasse“ (Bestand oder Planung) und „Der Plan zeigt“ (Alles, Bestand, Rückbau, Planung, Ergebnis)
- Gerechnet wird die Anlage nach den Arbeiten; die Materialliste enthält nur, was neu ist oder ersetzt wird
- Im Bestand nicht aufgenommene Sicherungen, Querschnitte und FI-Belegungen meldet die App als „Prüfen“
- Befunde mit Einstufung, Ort, Frist, Entscheidung und Person, dazu eine Liste der vor Ort zu klärenden Punkte
- Neue Unterlagen: Rückbauplan je Geschoss, „Bestand und Befunde“ mit Rückbauliste zum Freischalten
- Hausanschluss: Bedarf vor und nach den Arbeiten nebeneinander
- Hausanschluss: Vorschlag für die Gleichzeitigkeit nach Anzahl der Wohnungen
- Großverbraucher: „Läuft lange mit voller Leistung“ zählt ohne Abzug, bei Wallbox und Wärmepumpe voreingestellt

### Geändert

- Liegt der geschätzte Bedarf nur knapp über der Sicherung im Hausanschluss, meldet die App „Prüfen“ statt „Nicht zulässig“.
  Die Schwelle steht in der Regeldatei
- Löschen eines vorhandenen Teils vermerkt es als Rückbau, erst ein zweites Mal entfernt es

## 0.15.0 – 2026-12-28

Hausanschluss und Prüfungen bis zur Einspeisung (Paket C aus dem Erweiterungskonzept).

### Neu

- Hausanschluss im Schritt „Verteiler“: Phasen, Sicherung und Größe des Kastens, Netzform mit Aufteilung des PEN-Leiters,
  Schleifenimpedanz, Kurzschlussstrom, Hauptleitung, Zähler, Schutz davor, Netzbetreiber
- Leistungsbilanz je Außenleiter mit Reserve, aus den Höchstlasten der Räume
- Abschaltung im Fehlerfall je Stromkreis, über Hauptleitung und Zuleitung gerechnet
- Kurzschlussschutz: Schaltvermögen am Hauptverteiler und Erwärmung der Leitung
- Selektivität, vereinfacht über die Nennströme
- TT-Netz: FI-Pflicht und Berührungsspannung mit dem Erdungswiderstand
- Einphasiger Anschluss: alle Stromkreise auf einem Außenleiter, Hinweis bei dreiphasigen Geräten
- Neue Unterlage „Hausanschluss“ mit den berechneten Werten je Stromkreis
- Regeldatei: neue Abschnitte `hausanschluss` und `kurzschluss`, dazu 25 und 35 mm², alles erfundene Platzhalter

Ohne erfassten Hausanschluss rechnet die App wie bisher und nennt ihn im Schritt „Prüfen“ als nicht erfasst.

## 0.14.0 – 2026-12-28

Großverbraucher und Motoren (Paket B aus dem Erweiterungskonzept).

### Neu

- Schnellauswahl nach Kategorien: einphasig, dreiphasig, ein- oder dreiphasig, Motor
- Eigene Vorlagen mit Hersteller, Typ, Anschlusswerten und Datenblatt. Auf dem Server gelten sie für die ganze Firma,
  ändern dürfen sie Meister und Admins. Ohne Server liegen sie im Browser.
- Motoren mit Werten vom Typenschild: Leistung an der Welle, cos φ, Wirkungsgrad, Bemessungsstrom, Anlaufstrom,
  Anlaufart, Motorschutz. Fehlende Angaben meldet die App als „Prüfen“, sie erfindet keine.
- Prüfung des Anlaufs: Kennlinie der Sicherung und Spannungsfall, auch über die Zuleitung eines Unterverteilers
- Kennlinie B, C oder D je Stromkreis wählbar, bei Motoren automatisch
- FI-Typ A, F oder B je Gerät; der FI im Verteiler richtet sich nach dem höchsten
- Hinweis, wenn ein Gerät mit eigenem Stromkreis nicht allein ist
- Anschluss über Steckdose oder fest, mit CEE-Steckdosen und Motorschutzschaltern in der Materialliste
- Neue Unterlage „Großverbraucher“
- Regeldatei: neuer Abschnitt `motoren`, erfundene Platzhalter. Ohne ihn bleibt der Anlauf ungeprüft, mit Hinweis.

Die Datenbank wird beim ersten Start erweitert. Danach startet eine ältere Version nicht mehr mit ihr, vorher sichern.

## 0.13.0 – 2026-12-28

Schaltungen (Paket A aus dem Erweiterungskonzept).

### Neu

- Werkzeug „Schaltung“: Schalter, Leuchten und Steckdosen antippen, die zusammengehören. Aus-, Wechsel-, Kreuz-,
  Stromstoßschaltung und Treppenlicht; Serienschaltung entsteht, wenn ein Schalter zu zwei Schaltungen gehört.
- Vorschlag je Raum, und je nach Anzahl der Bedienstellen die passende Schaltungsart
- Schaltbare Steckdosen, auf Wunsch bleibt bei Doppeldosen eine Hälfte immer an
- Adernzahl je Leitungsabschnitt aus der Schaltung, mit Liste der Leiter an jeder Leitung
- Klemmstelle je Projekt wählbar: tiefe Gerätedosen oder Abzweigdosen. „Alle Leitungen neu verlegen“ stellt um.
- Neutralleiter auf Wunsch in jeder Schalterdose
- Prüfung: fehlende oder unpassende Bedienstellen, Schaltung auf zwei Stromkreisen, Belastung der Schalter
- Stromstoßschalter und Treppenlicht-Zeitschalter belegen Platz im Verteiler
- Neue Unterlage „Schaltungen“, Kennbuchstaben und eigene Schaltzeichen im Installationsplan
- Regeldatei: neuer Abschnitt `schaltungen`, erfundene Platzhalter. Ohne ihn weist die App auf die fehlenden Werte hin.

### Geändert

- „Offene Geräte zum Verteiler führen“ legt jede Schaltung an einen gemeinsamen Stromkreis
- Leitungen hinter einem dreiphasigen Gerät haben nur so viele Adern wie nötig, bisher immer fünf
- Materialliste unterscheidet Schalterarten und nennt tiefe Gerätedosen, wo weitergeklemmt wird. Preise für
  „Schalter“ und „Gerätedose“ bleiben erhalten, die neuen Positionen brauchen eigene.
- Spannungsfall berücksichtigt den Umweg über den Schalter

In vorhandenen Projekten sind Schalter noch niemandem zugeordnet, die App weist darauf hin. Projekte mit
Schaltungen lassen sich mit älteren Versionen nicht zuverlässig öffnen.

## 0.12.0 – 2026-12-28

IFC-Import (Etappe 6, Teilschritte 3 und 4). Damit ist Etappe 6 fertig.

### Neu

- IFC-Gebäudemodelle einlesen (IFC2X3 und IFC4, IFC4X3 ungeprüft): Geschosse mit Raumhöhe und Decke, Wände mit Dicke,
  Türen und Fenster mit Lage und Höhe, Räume mit Namen und Fläche
- Runde Wände werden zu kurzen geraden Stücken, gedrehte Gebäude liegen im Plan gerade
- Steckdosen, Schalter, Leuchten, Verteiler und Elektrogeräte aus dem Modell
- Treppen, Stützen, Möbel, Sanitär und Fassaden erscheinen blass im Plan
- Bericht nach dem Import: was übernommen wurde, was fehlt und was zu prüfen ist
- Räume mit beliebigem Umriss, zum Beispiel L-förmig. Höchstlast je Raum funktioniert auch dort.

### Geändert

- Bodentiefe Fenster versperren Leitungen den unteren Weg, wie bisher schon Türen
- Geräte an dicken Wänden werden dem richtigen Raum zugeordnet
- Sicherheitsrichtlinie des Servers erlaubt WebAssembly, das der IFC-Import braucht. `eval` bleibt gesperrt.
- Neue Abhängigkeit: `web-ifc` (MPL-2.0), wird erst beim ersten IFC-Import geladen

Die IFC-Datei wird nur im Browser gelesen und nicht gespeichert. Projekte aus einem IFC-Modell
lassen sich mit älteren Versionen nicht zuverlässig öffnen.

### Dokumentation

- Entscheidungen zum Erweiterungskonzept festgehalten: Unterschrift auf dem Bildschirm, Bestandsaufnahme ohne Netz,
  Ein- und Mehrfamilienhäuser, Kabelmanagement mit Rohren, Kanälen und Dosen
- Erweiterungskonzept in `docs/erweiterungskonzept.md`: Schaltungen, Großverbraucher und Motoren, Hausanschluss, Bestand,
  Prüf- und Abnahmeprotokoll, Revisionssicherheit, Nassräume und Außenanlagen, Energie, Gebäudetechnik, Kabelmanagement

## 0.11.0 – 2026-12-28

Höchstlast je Raum als Grundlage für Sicherungen und Zuleitungen.

### Neu

- Je Raum die höchste gleichzeitige Leistung eintragen, im Schritt „Räume“ am Raum oder im Schritt „Leitungen“ für alle Räume.
  Ohne Eintrag schlägt die App die Summe aller Geräte im Raum vor.
- Stromkreise rechnen je Raum mit höchstens dieser Leistung. Ist sie höher als die Summe der Geräte, rechnet die App mit Reserve.
- Zuleitung zum Unterverteiler: Höchstlasten der Räume addiert, danach mit dem Gleichzeitigkeitsfaktor verringert
- Hinweis, wenn die Höchstlast kleiner ist als das größte Gerät im Raum

Ohne Eintrag bleiben alle Ergebnisse wie bisher. Kunden sehen die Höchstlasten nicht.

## 0.10.0 – 2026-12-28

Unterverteiler (Etappe 6, Teilschritt 2).

### Neu

- Unterverteiler setzen, beliebig viele, jeder mit eigener Zuleitung vom Hauptverteiler
- Zuleitung und Vorsicherung werden aus der Last des Unterverteilers berechnet, mit einstellbarer Gleichzeitigkeit
- Spannungsfall über Zuleitung und Stromkreis zusammen
- Schritt „Verteiler“ und Verteilerplan je Verteiler, mit eigener Belegung und Größe
- „Offene Geräte zum Verteiler führen“ nimmt den nächsten Verteiler im selben Geschoss
- Materialliste mit Vorsicherungen und allen Gehäusen
- Regeldatei: neuer Abschnitt `unterverteiler`, erfundene Platzhalter. Eigene Regeldateien ohne diesen Abschnitt
  funktionieren weiter; bei Unterverteilern weist die App dann auf die fehlenden Werte hin.

Projekte mit Unterverteilern lassen sich mit älteren Versionen nicht öffnen.

## 0.9.0 – 2026-12-28

Mehrere Geschosse (Etappe 6, Teilschritt 1).

### Neu

- Projekte mit mehreren Geschossen: anlegen, benennen, umschalten, löschen; Raumhöhe und Deckenstärke je Geschoss
- Neues Geschoss leer, mit den Außenwänden oder mit allen Wänden und Räumen des gewählten Geschosses
- Beim Anlegen der Räume scheint das Nachbargeschoss blass durch, neue Wände rasten an seinen Ecken ein
- Leitungen laufen über Steigpunkte in andere Geschosse; ohne eigenen schlägt die App einen am Verteiler vor
- 3D-Ansicht für ein Geschoss oder das ganze Haus, auch in der Kundenansicht
- Installationsplan mit einem Blatt je Geschoss
- Eine Vorlage je Geschoss

### Geändert

- Datenmodell: Wände, Räume und Leuchten gehören zu einem Geschoss, Raumhöhe und Vorlage liegen am Geschoss.
  Vorhandene Projekte, Versionen und Kundenlinks werden beim Lesen umgewandelt. Ein Projekt, das mit 0.9.0
  gespeichert wurde, lässt sich mit älteren Versionen nicht mehr öffnen.
- Entscheidungen und Teilschritte für Etappe 6 dokumentiert

## 0.8.0 – 2026-12-28

Offene Registrierung (Etappe 5, Teilschritt 4). Etappe 5 ist damit fertig.

### Neu

- E-Mail-Versand über einen SMTP-Server des Betreibers
- Offene Registrierung, vom Betreiber einschaltbar: Konto und Firma entstehen erst über den Link in der E-Mail
- „Passwort vergessen“ per E-Mail
- Betreiber sieht alle Firmen des Servers und kann sie sperren, ohne Einblick in deren Projekte
- Links zu Impressum und Datenschutz einstellbar
- `HINTER_PROXY`, damit Begrenzungen hinter einem Reverse-Proxy je Besucher gelten

Ohne neue Einstellungen ändert sich nichts: Konten gibt es weiter nur auf Einladung.

## 0.7.0 – 2026-12-28

Versionen und Kundenlink (Etappe 5, Teilschritt 3).

### Neu

- Meister und Admins geben den Stand eines Projekts als nummerierte, unveränderliche Version frei, mit Datum, Bearbeiter und interner Notiz
- Bei offenen Prüfhinweisen erst nach Bestätigung; die Hinweise werden intern vermerkt
- Frühere Versionen ansehen und als Arbeitsstand wiederherstellen
- Kundenlink ohne Anmeldung: 3D-Ansicht, Installationsplan und Materialliste ohne Preise, auch als PDF; zeigt immer die zuletzt freigegebene Version und ist jederzeit widerrufbar
- Telefon und E-Mail der Firma für die Kundenansicht

## 0.6.0 – 2026-12-28

Teilen und Bearbeitungssperre (Etappe 5, Teilschritt 2).

### Neu

- Projekte teilen: Zugriff für die ganze Firma und für einzelne Personen, jeweils ansehen oder bearbeiten
- Immer nur einer bearbeitet; die anderen sehen Änderungen nach wenigen Sekunden
- Nach 10 Minuten ohne Eingabe wird ein Projekt frei; Meister und Admins können sofort übernehmen
- Projektliste zeigt, wer ein Projekt angelegt hat und wer es gerade bearbeitet
- Nur-Ansehen-Modus: Auswahl, Prüfung und Drucken gehen, Änderungen nicht

### Geändert

- Löschen können ein Projekt nur der Ersteller und Admins
- Die Datenbank wird beim ersten Start automatisch erweitert. Vorhandene Projekte bleiben privat

### Behoben und dokumentiert

- Behoben: Demo und Docker-Image ließen sich auf GitHub nicht bauen, weil `actions/checkout` mit dem SHA-256-Format des Repos nicht zurechtkommt
- Weitere Entscheidungen zu Teilen, Sperre, Freigabe und Kundenseite dokumentiert

## 0.5.0 – 2026-12-28

Demo und Server mit Anmeldung (Etappe 5, Teilschritt 1).

### Neu

- Demo auf GitHub Pages, Direkteinstieg in ein fertiges Beispiel über `?demo`
- Server mit Node.js und PostgreSQL: Projekte liegen zentral statt im Browser
- Mehrere Firmen je Server mit getrennten Daten; Rollen Admin, Meister, Mitarbeiter
- Einrichtung mit Code aus dem Protokoll, Einladungslinks, Passwort-Links, Nutzer sperren
- Speichern im Hintergrund mit Anzeige; bei gleichzeitigen Änderungen bleibt der eigene Stand als Kopie erhalten
- Vorhandene Browser-Projekte lassen sich auf den Server übernehmen
- Ohne Anmeldung und ohne Server läuft die App weiter wie bisher
- Entscheidungen und Teilschritte für Etappe 5 dokumentiert

### Geändert

- Das Docker-Image liefert die App über Node.js statt nginx aus. **Eigene Regeldateien** gehören jetzt nach `/app/dist/regeln/regeln.json`
- `compose.yaml` startet zusätzlich PostgreSQL

## 0.4.0 – 2026-12-28

Unterlagen (Etappe 4).

### Neu

- Schritt „Unterlagen“ mit Vorschau und Ausgabe als Druck oder PDF
- Installationsplan im festen Maßstab mit Außenmaßen, Stromkreisnummern und Legende, hoch oder quer
- Verteilerplan mit Ansicht der Reihen und Stromkreisliste
- Materialliste mit Mengen; Einzelpreise lassen sich eintragen und werden nur auf Wunsch gedruckt
- Kunde und Adresse je Projekt
- Jedes Blatt weist auf Platzhalterwerte und offene Prüfhinweise hin

## 0.3.0 – 2026-12-28

Selbst hosten mit Docker und Verteiler (Etappe 3).

### Neu

- Docker-Image und `compose.yaml`: Start mit einem Befehl, für amd64 und ARM
- GitHub baut und veröffentlicht das Image bei jeder markierten Version
- Lizenz AGPL-3.0, Link zum Quellcode und fremde Lizenzen auf der Startseite
- Schritt „Verteiler“: Stromkreise werden automatisch auf FI-Schutzschalter und Außenleiter verteilt
- Belegung von Hand: Stromkreise ziehen oder über die Seitenleiste zuordnen, FI hinzufügen, entfernen und einstellen
- Prüfung des Verteilers: FI-Pflicht, Strom und Anzahl je FI, Außenleiter, Platz und Reserve

### Geändert

- Die Regeldatei braucht den neuen Abschnitt `verteiler`; eigene Dateien bitte ergänzen

## 0.2.0 – 2026-12-28

Rechenkern (Etappe 2) und Umstellung auf TypeScript.

### Neu

- Rechenkern: Betriebsstrom, Sicherung, Querschnitt und Spannungsfall je Stromkreis, mit automatischer Wahl
- Prüfzeichen direkt an jeder Leitung im Plan: in Ordnung, prüfen oder nicht zulässig, jeweils mit Begründung
- Vorgaben je Stromkreis: Querschnitt, Sicherung, Verlegeart, Temperatur, Häufung, Gleichzeitigkeit
- Häufung wird aus gemeinsamen Leitungswegen im Plan ermittelt
- Leistung, Phasen und cos φ je Gerät, Schnellauswahl für übliche Großgeräte
- Austauschbare Regeldatei mit gekennzeichneten Platzhalterwerten
- Automatische Tests für Rechenkern, Leitungswege, Stromkreise und DXF

### Geändert

- Die einzelne HTML-Datei ist jetzt ein TypeScript-Projekt mit Vite; Bedienung und Längen bleiben gleich
- Three.js, PDF-Leser und Schrift kommen aus dem Projekt statt von fremden Servern

### Behoben

- Beim Ändern von Werten springt die Tabulatortaste jetzt ins nächste Feld, und ein direkt folgender Klick auf eine Schaltfläche geht nicht verloren
- Leitungen ohne gefundenen Weg erscheinen gestrichelt im Plan statt gar nicht

### Bekannte Grenzen

- Abschaltbedingung und FI-Schutz werden noch nicht geprüft
- Enden zwei Leitungen fast an derselben Stelle, können sich ihre Prüfzeichen im Plan überdecken

## 0.1.0 – 2026-12-28

Ausgangsstand: Browser-Prototyp als einzelne HTML-Datei (Etappe 1 des Konzepts).

- Geführter Ablauf: Räume, Türen und Fenster, Geräte, Leitungen, Prüfen
- Plan in 2D und 3D-Ansicht nebeneinander
- Import von DXF, PDF und Bildern als Vorlage, Wanderkennung aus DXF
- Leitungswege in vereinfachten Installationszonen mit Längenberechnung

Gegenüber dem ursprünglichen Prototyp entfernt:

- DWG-Import. Der verwendete Leser LibreDWG steht unter GPL-3.0; solange die Lizenz
  der App offen ist, gehört er nicht ins Repo. DWG-Pläne bitte als DXF speichern.
