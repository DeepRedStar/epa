# Erweiterungskonzept

Dieses Dokument erweitert das [Konzept](konzept.md): von der Planung eines Neubaus zur Begleitung einer Anlage über
Bestandsaufnahme, Planung, Prüfung und Übergabe.

Stand: Entwurf vom 28.12.2026, umgesetzt bis Version 0.27.0 vom 29.12.2026. Der Text beschreibt weiter das ursprüngliche Ziel.
Was davon fehlt, steht unter [Noch nicht gebaut](#noch-nicht-gebaut), offene Entscheidungen [am Ende](#offene-entscheidungen).

Normen sind nur mit Nummer und Thema genannt. Vor der Umsetzung ist jeweils die geltende Ausgabe zu prüfen. Grenzwerte
gehören in die Regeldatei, nie in den Code und nie als echte Normwerte in dieses Repo.

**Inhalt:** [Überblick](#überblick) · [Schaltungen](#1-schaltungen) · [Großverbraucher](#2-großverbraucher-und-motoren) ·
[Hausanschluss](#3-hausanschluss-und-leistungsbilanz) · [Bestand](#4-bestandsaufnahme-und-änderungen) ·
[Prüfung und Abnahme](#5-prüfung-abnahme-und-übergabe) · [Revisionssicherheit](#6-revisionssicherheit) ·
[Besondere Bereiche](#7-nassräume-feuchträume-und-außenanlagen) · [Energie](#8-wallbox-pv-speicher-wärmepumpe-klimaanlage) ·
[Gebäudetechnik](#9-rollladen-sprechanlage-smart-home-und-datennetz) · [Kabelmanagement](#10-kabelmanagement) ·
[Weitere Aspekte](#11-weitere-aspekte) · [Datenmodell](#datenmodell) · [Reihenfolge](#vorgeschlagene-reihenfolge) ·
[Noch nicht gebaut](#noch-nicht-gebaut)

## Überblick

| Wunsch | Heute vorhanden | Es fehlt |
| --- | --- | --- |
| Verschiedene Schaltungen | **vorhanden** seit 0.13.0, Dimmer, Melder, Zeitschaltung und Stromlaufplan seit 0.25.0, siehe [Schaltungen](schaltungen.md) | – |
| Schaltbare Steckdosen | **vorhanden** seit 0.13.0 | – |
| Großverbraucher nach Kategorie | **vorhanden** seit 0.14.0, siehe [Großverbraucher](grossverbraucher.md) | – |
| Motoren | **vorhanden** seit 0.14.0 | Betriebsart, Anlasser im Verteiler |
| Mehrere Etagen | **vorhanden** seit 0.9.0, Unterverteiler seit 0.10.0, Nebengebäude seit 0.19.0 | – |
| Hausanschluss (HAK) | **vorhanden** seit 0.15.0, siehe [Hausanschluss](hausanschluss.md) | Mieterstrom |
| Nassräume und Außenanlagen | **vorhanden** seit 0.19.0, siehe [Räume](raeume.md) | Sauna, Schwimmbad, eigener Lageplan |
| Wallbox, PV, Speicher, Wärmepumpe, Klima | **vorhanden** seit 0.20.0, siehe [Energie](energie.md) | Gleichstromseite, Rechnung im Ersatzbetrieb |
| Sprechanlage, Rollladen, Smart-Home | **vorhanden** seit 0.21.0 und 0.22.0, siehe [Schaltungen](schaltungen.md) und [Datennetz](datennetz.md) | Programmierung, Stromversorgung über die Datenleitung |
| Kabelmanagement | **vorhanden** seit 0.23.0, siehe [Kabelmanagement](kabel.md) | senkrechte Kanäle zu Geräten |
| Bestandsaufnahme | **vorhanden** seit 0.16.0, Fotos und Arbeiten ohne Netz seit 0.17.0, siehe [Bestandsaufnahme](bestand.md) | – |
| Prüf- und Abnahmeprotokoll | **vorhanden** seit 0.18.0, siehe [Protokolle](protokolle.md) | Import aus Messgeräten |
| Revisionssicherheit | **vorhanden** seit 0.18.0 | fachliche und rechtliche Bestätigung |

## 1. Schaltungen

Eine **Schaltgruppe** verbindet Bedienstellen mit dem, was sie schalten. Sie ist unabhängig davon, wie die Leitung verläuft.

| Schaltung | Bedienstellen | Besonderheit |
| --- | --- | --- |
| Ausschaltung | 1 | eine Leuchte oder Gruppe |
| Serienschaltung | 1 mit zwei Wippen | zwei Gruppen getrennt |
| Wechselschaltung | genau 2 Wechselschalter | zusätzliche Adern zwischen den Schaltern |
| Kreuzschaltung | 2 Wechselschalter und mindestens 1 Kreuzschalter | Reihenfolge der Schalter zählt |
| Stromstoßschaltung | beliebig viele Taster | Stromstoßschalter im Verteiler oder in der Dose |
| Treppenlicht | beliebig viele Taster | Zeitschalter mit Nachlaufzeit, Ausschaltvorwarnung, Dauerlicht |
| Dimmer | 1 oder mehr | Lastart und Mindestlast der Leuchten |
| Bewegungs- oder Präsenzmelder | 1 oder mehr | Nachlaufzeit, Übersteuerung von Hand |
| Dämmerungs- oder Zeitschaltung | keine | vor allem außen |

**Schaltbare Steckdosen** sind Mitglied einer Schaltgruppe. Wählbar: ganz geschaltet, oder bei Doppelsteckdosen eine Hälfte
dauerhaft versorgt. Im Plan sind sie gekennzeichnet. Die App prüft, ob der Schalter den Strom der Steckdose tragen kann.

**Ablauf:** Leuchten oder Steckdosen wählen, Bedienstellen antippen. Die App schlägt die Schaltung nach der Anzahl vor:
eine Stelle Ausschaltung, zwei Wechselschaltung, ab drei Kreuz- oder Stromstoßschaltung.

**Folgen für die Berechnung**
- Die Adernzahl je Leitungsabschnitt ergibt sich aus der Schaltung: Außenleiter, Neutralleiter, Schutzleiter, geschalteter
  Leiter und korrespondierende Leiter. Heute rechnet die App pauschal mit drei oder fünf Adern.
- Stromstoß- und Treppenlichtschalter belegen Platz im Verteiler und stehen in der Materialliste.
- Neue Hinweise: Bedienstelle ohne Last, Last ohne Bedienstelle, Kreuzschalter ohne zwei Wechselschalter, Schaltgruppe über
  zwei Stromkreise, fehlender Neutralleiter in der Schalterdose.
- Neue Unterlage: Übersicht der Schaltgruppen, auf Wunsch mit Stromlaufplan.

## 2. Großverbraucher und Motoren

### Kategorien

| Anschluss | Beispiele | Besonders zu beachten |
| --- | --- | --- |
| Einphasig | Spülmaschine, Waschmaschine, Trockner, Backofen, Mikrowelle, Kühl- und Gefriergerät | eigener Stromkreis; Kühlgeräte getrennt vom übrigen FI möglich |
| Dreiphasig | Herd, Herd-Ofen-Kombination, Durchlauferhitzer, Sauna, CEE-Steckdose | Herd auch zwei- oder einphasig anschließbar, Vorrangschaltung beim Durchlauferhitzer |
| Ein- oder dreiphasig | Wallbox, Wärmepumpe, Klimaanlage, Kochfeld | Angaben des Herstellers, siehe [Abschnitt 8](#8-wallbox-pv-speicher-wärmepumpe-klimaanlage) |
| Motor | Pumpe, Lüftung, Torantrieb, Werkstattmaschine, Aufzug | Motorwerte, Anlauf und Motorschutz |

- Jede Kategorie bringt Vorschläge mit: Leistung, Phasen, eigener Stromkreis, FI-Art, Einbauhöhe, fester Anschluss oder
  Steckdose. Alles ist änderbar.
- **Eigene Vorlagen** je Firma: Hersteller, Typ, Anschlusswerte, Datenblatt.
- Datenbasis ist ein neutraler Grundkatalog, später gemeinsam mit den Firmenkatalogen aus Etappe 7.

### Motoren mit eigenen Werten

| Angabe vom Typenschild | Zweck |
| --- | --- |
| Abgegebene Leistung (Welle), Spannung, Phasen | Grundlage |
| cos φ und Wirkungsgrad η | aufgenommene Leistung und Strom |
| Bemessungsstrom | ersetzt die Rechnung, wenn bekannt |
| Anlaufstrom als Vielfaches | Sicherung und Spannungsfall beim Anlauf |
| Anlaufart: direkt, Stern-Dreieck, Sanftanlauf, Frequenzumrichter | Anlaufstrom, Adernzahl, FI-Art |
| Betriebsart und Schalthäufigkeit | Erwärmung und Motorschutz |

- Dreiphasig: `I = P / (√3 · U · cos φ · η)`, einphasig: `I = P / (U · cos φ · η)`, mit P als abgegebener Leistung.
- Anlauf: `I_an = k · I`. Damit prüft die App Spannungsfall und Auslösekennlinie zusätzlich zum Dauerbetrieb.
- Dazu kommen Motorschutzschalter mit Einstellbereich, Wiederanlauf nach Netzausfall und Not-Halt als Prüfpunkt.
- Fehlt eine Angabe, steht „Prüfen“ am Gerät. Die App erfindet keine Werte.

## 3. Hausanschluss und Leistungsbilanz

Der Hausanschlusskasten (HAK) wird der Anfang der Anlage: **Netz → HAK → Zähler → Hauptverteiler → Unterverteiler.**

**Auswählbar**
- Phasen: ein- oder dreiphasig
- Absicherung in Ampere: Auswahl aus der Regeldatei oder freier Wert, dazu Größe des HAK und der Sicherungseinsätze
- Netzform: TN-C-S, TN-S, TT oder IT, mit der Stelle, an der PEN aufgeteilt wird
- Schleifenimpedanz und Kurzschlussstrom am Übergabepunkt: Angabe des Netzbetreibers oder Messwert
- Hauptleitung, Schutzeinrichtung vor dem Zähler, Anzahl und Art der Zähler, Zählerplatz, Netzbetreiber

**Leistungsbilanz**
- Die Last läuft von den Räumen über die Verteiler bis zum HAK. Höchstlast je Raum und Gleichzeitigkeit gibt es schon.
- Sie zeigt je Außenleiter Bedarf, Reserve und Schieflast, und zwar für Bestand und Planung nebeneinander.
- Reicht der Anschluss nicht, nennt die App die Möglichkeiten: Lastmanagement, Lasten umverteilen, Anschluss erhöhen lassen.
  Die Entscheidung trifft die Elektrofachkraft mit dem Netzbetreiber.

**Neue Prüfungen, die erst damit möglich sind:** Abschaltbedingung, Kurzschlussschutz und Selektivität. Sie sind
Voraussetzung für einen Einsatz an echten Anlagen und für das Prüfprotokoll.

## 4. Bestandsaufnahme und Änderungen

Ein Projekt bekommt eine Art: **Neubau, Erweiterung, Änderung, Teilneubau, Sanierung** oder reine **Bestandsaufnahme**.

### Status je Bauteil

| Status | Plan | Material | Prüfung |
| --- | --- | --- | --- |
| Bestand | grau | nein | nach Bedarf |
| Bestand, wird ersetzt | grau mit Markierung | das neue Teil | ja |
| Neu | farbig | ja | ja |
| Rückbau | gestrichelt mit Kreuz | Liste für Rückbau | Nachweis der Freischaltung |
| Vermutet | gepunktet mit Fragezeichen | nein | vor Ort klären |

Der Plan lässt sich umschalten: Bestand, Rückbau, Planung, Ergebnis. Den Bestand friert die App als Stand mit Datum ein,
bevor die Planung beginnt.

### Aufnahme vor Ort

- Geführter Ablauf am Handy oder Tablet: Hausanschluss, Zähler, Verteiler, dann Raum für Raum.
- Verteiler aus der Beschriftung übernehmen: vorhandene Sicherungen und FI mit Bemessungsstrom, Kennlinie und Zuordnung.
- Fotos und Notizen direkt am Raum, Verteiler oder Gerät, auch ohne Netz. Abgeglichen wird später.
- „Unbekannt“ ist überall erlaubt. Daraus entsteht eine Liste offener Punkte.
- Messwerte des Bestands werden mit Datum erfasst.

### Befund mit Einstufung

Typische Punkte bei Bestand: PEN im Endstromkreis (klassische Nullung), fehlender Schutzleiter, fehlender FI, alte
Aderfarben, Aluminiumleitungen, Stoffummantelung, überlastete oder vermischte Stromkreise, kein freier Platz im Verteiler,
fehlender Potentialausgleich, beschädigte Teile, Verdacht auf Asbest.

- Einstufung: Gefahr, sofort handeln · Mangel · Empfehlung · unauffällig. Mit Foto, Ort und Frist.
- **Bestandsschutz entscheidet nie die App.** Sie fragt ab, was geändert wird, und hält Entscheidung, Begründung und Person fest.
- Jeder geänderte Stromkreis wird bis zum HAK betrachtet: Schutzmaßnahme, Vorsicherung, Leistungsbilanz, Platz im Verteiler.

## 5. Prüfung, Abnahme und Übergabe

Das sind drei Vorgänge, die oft vermischt werden. Die App führt sie als getrennte Dokumente:

| Dokument | Zweck | Wer unterschreibt |
| --- | --- | --- |
| **Prüfprotokoll** nach DIN VDE 0100-600 | technische Erstprüfung: Besichtigen, Erproben, Messen | prüfende Elektrofachkraft |
| **Abnahmeprotokoll** | Auftraggeber nimmt die Leistung an, mit Mängeln, Vorbehalten und Fristen | Auftraggeber und Betrieb |
| **Übergabebericht** | Unterlagen und Einweisung | beide |

DIN VDE 0100-600 gilt für neue Anlagen sowie für Erweiterungen und Änderungen bestehender Anlagen. Für wiederkehrende Prüfungen ist
DIN VDE 0105-100 der Bezug; sie sind seit 0.27.0 eine eigene Protokollart mit demselben Aufbau.

### Aufbau des Prüfprotokolls

1. **Kopf:** Auftraggeber, Betrieb, Ort, Netzbetreiber, Netzform, Hausanschluss, Anlass und Prüfgrundlage mit Ausgabe
2. **Umfang:** Neubau oder Änderung, geprüfte Teile und ausdrücklich, was **nicht** geprüft wurde
3. **Besichtigen:** Checkliste passend zum Projekt, zum Beispiel nur mit Bad, PV oder Wallbox, wenn vorhanden
4. **Erproben:** Funktion von Schutzeinrichtungen, Schaltungen, Drehfeld, Not-Halt
5. **Messen je Stromkreis:** Durchgängigkeit der Schutzleiter, Isolationswiderstand, Schleifenimpedanz und Kurzschlussstrom,
   Auslösezeit und Auslösestrom der FI, Drehfeld, Polarität, Spannungsfall, Erdungswiderstand wo nötig
6. **Messgeräte:** Hersteller, Typ, Seriennummer, nächste Kalibrierung
7. **Ergebnis:** Mängel, Empfehlungen, Gesamturteil, nächste Prüfung
8. **Unterschrift:** Name, Qualifikation, Ort und Zeit

### Verhalten

- Stromkreise, Sicherungen und Leitungen kommen aus dem Projekt. Weicht die Ausführung ab, wird der Plan zum Bestandsplan berichtigt.
- Sollwerte kommen aus der Regeldatei. Die App markiert Abweichungen, **das Urteil fällt immer die prüfende Person.**
- Leere Messfelder brauchen eine Begründung. „Alles in Ordnung“ auf einen Klick gibt es nicht.
- Bei Änderungen schlägt die App die betroffenen Stromkreise als Prüfumfang vor.
- Solange die Regeldatei Platzhalter enthält, lässt sich kein Prüfprotokoll abschließen, nur ein Entwurf mit Wasserzeichen.
- Messwerte zunächst von Hand, später Import aus Messgeräten als CSV.
- Das Layout wird selbst gestaltet. Formulare von Verbänden und Verlagen sind geschützt und werden nicht nachgebaut.

## 6. Revisionssicherheit

Ziel: Ein abgeschlossenes Dokument lässt sich nicht unbemerkt ändern oder löschen, und das ist nachweisbar. Das gilt für
Prüf-, Abnahme- und Übergabeprotokoll, Bestandsaufnahme, Befund und freigegebene Pläne.

| Baustein | Umsetzung |
| --- | --- |
| Feste Zustände | Entwurf → abgeschlossen. Danach nur ein neues Dokument als Korrektur, mit Grund und Verweis |
| Vollständiger Stand | Plan, Messwerte, Fotos, Regeldatei, Programmversion und fertiges PDF werden zusammen gespeichert |
| Prüfsummenkette | Jeder Eintrag enthält die Prüfsumme des vorigen. Eine Lücke oder Änderung fällt auf |
| Sperre in der Datenbank | Ändern und Löschen ist für die App gesperrt, nicht nur in der Oberfläche |
| Protokoll der Zugriffe | wer hat wann angelegt, abgeschlossen, korrigiert, ausgegeben |
| Unterschrift | auf dem Bildschirm mit Name, Zeit und Konto; entschieden, keine qualifizierte Signatur |
| Nachweis nach außen | Prüfsumme auf dem PDF, Prüfseite in der App, optional Zeitstempel eines externen Dienstes |
| Aufbewahrung | Frist je Dokumentart, von der Firma eingestellt; vorher kein Löschen |
| Export | vollständiges Archiv mit PDF, Daten und Prüfsummen, lesbar ohne die App |

**Was sich heute ändern muss:** Beim Löschen eines Projekts verschwinden auch dessen freigegebene Versionen. Projekte mit
abgeschlossenen Dokumenten dürfen nur noch archiviert werden.

**Grenzen, die offen benannt werden**
- Wer selbst hostet, hat vollen Zugriff auf Server und Datenbank und könnte die ganze Kette neu schreiben. Dagegen helfen nur
  Nachweise außerhalb: PDF beim Kunden, externer Zeitstempel, getrennte Sicherung.
- Software allein macht nicht revisionssicher. Dazu gehören Sicherungen, Zuständigkeiten und eine Verfahrensbeschreibung im
  Betrieb. Die App liefert dafür eine Vorlage, aber keine Zusage der Rechtssicherheit.
- Im Browser-Modus und in der Demo gibt es nur Entwürfe.
- **Datenschutz:** Protokolle enthalten Namen, Adressen, Unterschriften und Fotos. Aufbewahrung und Löschanspruch müssen
  zusammenpassen: Frist je Dokumentart, danach nachvollziehbares Löschen, das die Kette nicht bricht.

## 7. Nassräume, Feuchträume und Außenanlagen

Räume bekommen eine **Raumart**: trocken, Bad und Dusche, feucht oder nass, Keller, Garage, Werkstatt, Außenbereich, Technikraum, Sauna, Schwimmbad.
Aus ihr ergeben sich Prüfungen und Vorschläge.

| Bereich | Normbezug | Umsetzung |
| --- | --- | --- |
| Bad und Dusche | DIN VDE 0100-701 | Wanne und Dusche einzeichnen, Schutzbereiche im Plan und in 3D, erlaubte Geräte je Bereich |
| Feuchte und nasse Räume, im Freien | DIN VDE 0100-737 | Schutzart der Geräte, Leitungsart, FI-Pflicht |
| Außenbeleuchtung | DIN VDE 0100-714 | Schutzart, Schaltung über Dämmerung oder Bewegung |
| Schwimmbad, Sauna | DIN VDE 0100-702 und -703 | zuerst nur Hinweis und Checkliste |
| Garten und Nebengebäude | mehrere Teile | Erdkabel mit Tiefe, Schutzrohr und Trasse im Lageplan, Unterverteiler, Erdung am Nebengebäude |

- Neu im Modell: Schutzart (IP) und Schutzklasse am Gerät, Außenwände als Montageort, ein **Lageplan** um das Haus.
- Außenbereich: Mitverlegung mit Wasser oder Gas, UV-Beständigkeit, von innen abschaltbare Außensteckdosen, Schutz vor Überspannung.

## 8. Wallbox, PV, Speicher, Wärmepumpe, Klimaanlage

Die App kennt bisher nur Verbraucher. Neu sind **Erzeuger und Speicher**: Strom kann in beide Richtungen fließen, und eine
Leitung kann von zwei Seiten gespeist werden.

| Anlage | Angaben | Prüfungen und Folgen |
| --- | --- | --- |
| Wallbox | Leistung, Phasen, Anzahl, eingebaute Fehlerstromerkennung, Lastmanagement | eigener Stromkreis, FI-Art, Dauerlast ohne Verringerung, Schieflast (DIN VDE 0100-722) |
| PV | Module, Strings, Ausrichtung, Wechselrichter, Einspeisephasen | DC-Leitungen, Trennstelle, Überspannungsschutz, Rückspeisung in den Verteiler (DIN VDE 0100-712) |
| Speicher | Kapazität, Leistung, Phasen, AC- oder DC-Kopplung, Ersatzstrom | Aufstellort, Umschaltung, Netzform im Ersatzbetrieb |
| Wärmepumpe | Verdichter, Heizstab, Steuerleitung, Anlaufstrom | getrennte Kreise für Last und Steuerung, Zählerkonzept |
| Klimaanlage | Außen- und Innengeräte, Anlaufstrom | Verbindungsleitung, Kondensatpumpe, Außenaufstellung |

**Energiemanagement:** Lasten bekommen eine Rangfolge. Mit Lastmanagement zählt in der Leistungsbilanz die zugesicherte
Obergrenze, nicht die Summe. PV-Leistung verringert die Auslegung des Hausanschlusses nicht.

**Anmeldung und Steuerbarkeit** als Checkliste mit Stand, Datum und Ablage der Schreiben:
- Ladeeinrichtungen sind dem Netzbetreiber vor der Inbetriebnahme mitzuteilen, über 12 kVA je Anlage ist seine Zustimmung nötig
  ([§ 19 NAV](https://www.gesetze-im-internet.de/nav/__19.html)).
- Wallbox, Wärmepumpe, Klimaanlage und Speicher mit mehr als 4,2 kW Anschlussleistung fallen in der Regel unter die steuerbaren
  Verbrauchseinrichtungen nach § 14a EnWG ([Bundesnetzagentur](https://www.bundesnetzagentur.de/steuerbare-ve)). Die Steuerleitung wird mitgeplant.
- PV und Speicher: Anmeldung beim Netzbetreiber und Eintrag im Marktstammdatenregister.
- Es gelten zusätzlich die Bedingungen des örtlichen Netzbetreibers. Schwellen stehen in der Regeldatei mit Quelle und Stand.

## 9. Rollladen, Sprechanlage, Smart-Home und Datennetz

| Bereich | Umfang |
| --- | --- |
| Rollladen, Jalousie, Markise | Antrieb am Fenster, Taster oder Schalter mit gegenseitiger Verriegelung, Gruppen- und Zentralsteuerung, Wind- und Sonnenwächter; Rettungsweg beachten |
| Gegensprechanlage | Außen- und Innenstellen, Türöffner, Netzteil, Zweidraht-Bus oder Netzwerk, Kamera mit Hinweis zum Datenschutz |
| Smart-Home | herkömmlich, Bus (zum Beispiel KNX), Funk oder gemischt; Aktoren im Verteiler, Buslinie, Szenen als Liste |
| Datennetz, TV, Telefon | Datendosen, Patchfeld, Sternverkabelung, Access-Points, PoE, Glasfaserübergabe |
| Gefahrenmelder | Rauch- und Wärmemelder je Raumart, Einbruchmeldung |

- Leitungen bekommen eine **Art**: Starkstrom, Kleinspannung, Bus, Daten. Die App achtet auf Trennung und Abstand.
- Mit Smart-Home wird aus der Schaltgruppe eine logische Zuordnung: Taster am Bus, Last am Aktor. Dieselbe Bedienung,
  andere Verdrahtung. Beide Varianten lassen sich in Material und Preis vergleichen.
- Die App plant und dokumentiert. Eine Programmierung der Geräte ist nicht vorgesehen, ein Export der Gerätelisten schon.

## 10. Kabelmanagement

- **Kabelliste:** Nummer, Typ, Adern, Querschnitt, Länge, von, nach, Verlegeart, Status
- **Kennzeichnung:** einheitliche Nummern in Plan, Verteiler und Protokoll, Etiketten zum Drucken
- **Trassen:** Rohre, Kanäle, Kabelrinnen und Schächte mit Füllgrad und Reserve; mehrere Leitungen teilen sich eine Trasse
- **Dosen und Klemmen:** Abzweig- und Verbindungsdosen mit Klemmenplan; sie fehlen heute in der Materialliste
- **Verlegung:** Häufung wird schon aus dem Plan ermittelt, künftig je Trasse; dazu Leerrohre als Reserve
- **Durchführungen:** Brandschott, Luftdichtheit und Abdichtung im Erdreich, mit Foto und Nachweis
- **Bestellung:** Ringe und Trommeln statt nur Meter, Verschnitt je Ring

## 11. Weitere Aspekte

Diese Punkte waren nicht genannt, gehören aber zu einer vollständigen Planung.

**Sicherheit und Schutz**
- Erdung, Fundamenterder, Haupt- und zusätzlicher Potentialausgleich (DIN VDE 0100-540, DIN 18014)
- Überspannungsschutz (DIN VDE 0100-443 und -534), Schnittstelle zum äußeren Blitzschutz
- FI-Arten passend zum Verbraucher, etwa bei Umrichtern und Wallboxen; Brandschutzschalter (DIN VDE 0100-420)
- Leitungen in Rettungswegen, Brandabschnitte, Installation in Hohlwänden und Dämmung
- Ersatz- und Notstrom, Sicherheitsbeleuchtung

**Planung und Nutzung**
- Ausstattungsgrad: Vorschlag je Raum nach DIN 18015-2, Abgleich von Wunsch und Plan
- Barrierefreiheit: Höhen, Abstände, größere Bedienflächen
- Mehrfamilienhaus: Wohnungen, mehrere Zähler, Allgemeinstrom, Mieterstrom
- Gewerbe, Landwirtschaft, medizinische Räume und explosionsgefährdete Bereiche bleiben zunächst **ausgeschlossen**.
  Die App weist darauf hin.
- Baustrom und Bauabschnitte: was wird wann verlegt, geprüft und in Betrieb genommen

**Arbeit im Betrieb**
- Arbeitssicherheit: fünf Sicherheitsregeln und Gefährdungsbeurteilung als Checkliste vor Arbeiten am Bestand
- Rolle „Prüfer“ mit hinterlegter Qualifikation; nur sie schließt Prüfprotokolle ab
- Verwaltung der Messgeräte mit Erinnerung an die Kalibrierung, Wiedervorlage für die nächste Prüfung
- Nachträge und Änderungen während der Bauzeit mit Freigabe durch den Kunden
- Angebot und Aufmaß auf Basis der Materialliste, Export für die Kalkulation
- Kundenmappe zur Übergabe: Pläne, Protokolle, Datenblätter, Bedienhinweise

**Technik der App**
- Baustelle ohne Netz: örtlicher Speicher mit geregeltem Abgleich. Das verträgt sich nicht einfach mit „einer bearbeitet“.
- Fotos und Archive brauchen viel Platz: Verkleinern, Höchstmengen je Firma, Sicherung. Heute gibt es keine Grenze.
- **Regeldatei mit Ausgabestand:** Quelle, Gültigkeit und Freigabe durch eine verantwortliche Person. Ein Projekt merkt sich seine Fassung.
- Haftung: Hinweis in App und Unterlagen, dass sie die Prüfung durch eine Elektrofachkraft nicht ersetzt.
- Lesbarkeit: Mit so vielen Gewerken braucht der Plan Ebenen und Filter, sonst wird er unübersichtlich.

## Datenmodell

| Neu oder geändert | Inhalt |
| --- | --- |
| `Schaltgruppe` | Art, Bedienstellen in Reihenfolge, geschaltete Geräte, Zeit, Einbauort |
| `Geraet` | Kategorie, Vorlage, Motorwerte, Schutzart, Status, Fotos; Montage auch an Außenwänden, Decke und im Gelände |
| `Leitung` | Art, Adern aus der Schaltung statt fest, Nummer, Trasse, Status |
| `Netzanschluss` | Phasen, Absicherung, Netzform, Kurzschlusswerte, Zähler |
| `Quelle` | PV, Speicher, Ersatzstrom |
| `Raum` | Raumart, Schutzbereiche |
| `Trasse` | Verlauf, Art, Füllgrad |
| `Befund` | Ort, Einstufung, Text, Fotos, Frist, Erledigung |
| `Dokument` | Art, Zustand, Inhalt, Prüfsumme, Vorgänger, Unterschriften |

- `Dokument` und Fotos liegen als eigene Tabellen auf dem Server, nicht in den Projektdaten.
- Alte Projekte bleiben lesbar: Was fehlt, bekommt beim Lesen einen Standard, etwa Status „neu“.
- Die Stromkreise folgen heute einem Baum ab dem Hauptverteiler. Erzeuger, Speicher und Ersatzstrom brauchen mehrere
  Quellen. Dieser Umbau ist der größte Eingriff und gehört vor den Bereich Energie.

## Vorgeschlagene Reihenfolge

Jedes Paket ist für sich nutzbar. Aufwand ist eine grobe relative Einschätzung.

| Paket | Inhalt | Braucht | Aufwand |
| --- | --- | --- | --- |
| A | Schaltungen, schaltbare Steckdosen, Adernzahl (fertig) | – | mittel |
| B | Kategorien, eigene Großverbraucher, Motoren (fertig) | – | mittel |
| C | Hausanschluss, Leistungsbilanz, Abschaltbedingung, Kurzschluss, Selektivität (fertig, mit Platzhalterwerten) | echte Regelwerte zur Abnahme | groß |
| D | Bestandsaufnahme, Status, Fotos, Befund (fertig) | Server für Fotos | groß |
| E | Prüf-, Abnahme- und Übergabeprotokoll, Revisionssicherheit (fertig) | C, für Änderungen auch D | groß |
| F | Raumarten, Bad, Feuchträume, Außenanlagen, Lageplan (fertig bis auf Lageplan) | – | groß |
| G | Wallbox, PV, Speicher, Wärmepumpe, Klima, Anmeldung (fertig) | B, C, Umbau auf mehrere Quellen | groß |
| H | Rollladen, Sprechanlage, Smart-Home, Datennetz (fertig) | A | groß |
| I | Kabelliste, Kennzeichnung, Trassen, Dosen (fertig) | A | mittel |

**Empfehlung:** A und B zuerst, weil fast alles andere darauf aufbaut. Danach C, D und E als zusammenhängender Weg von der
Bestandsaufnahme bis zum Protokoll. Die Grundlagen der Revisionssicherheit entstehen mit E, das Löschverbot kann früher kommen.
F bis I folgen nach Bedarf. Die Kataloge lassen sich dazwischen einordnen.

**Voraussetzung für den echten Einsatz** ab Paket C: Eine Elektrofachkraft trägt die Werte der Regeldatei aus eigenen,
lizenzierten Normen ein und gleicht Beispielrechnungen ab.

## Noch nicht gebaut

| Bereich | Es fehlt |
| --- | --- |
| Außenanlagen | eigener Lageplan mit Grundstück; Außenbereiche, Trassen und Nebengebäude gibt es im Grundriss |
| Besondere Räume | Sauna und Schwimmbad als Raumart mit Schutzbereichen |
| Energie | Gleichstromseite der Photovoltaik, Rechnung im Ersatzbetrieb, Mieterstrom |
| Schutz | Selektivität nach Kennlinien, äußerer Blitzschutz, Sicherheitsbeleuchtung, Rettungswege |
| Smart-Home und Netz | Szenen, Programmierung, Export der Geräteliste, Stromversorgung über die Datenleitung |
| Bauablauf | Baustrom, Bauabschnitte, Nachträge mit Freigabe durch den Kunden |
| Kaufmännisches | Angebot, Aufmaß, Firmenkataloge |
| Prüfen | Import von Messwerten aus Messgeräten, Erinnerung an Kalibrierung und nächste Prüfung per E-Mail |
| Regeln | echte Werte und ihre fachliche Abnahme |

## Entschieden (2026-12-28)

| Thema | Entscheidung |
| --- | --- |
| Klemmstelle | je Projekt wählbar: tiefe Gerätedosen oder Abzweigdosen |
| Reihenfolge | erst IFC-Import, dann Schaltungen und Großverbraucher |
| Unterschrift | auf dem Bildschirm reicht, keine qualifizierte Signatur |
| Baustelle ohne Netz | Bestandsaufnahme läuft ohne Verbindung weiter, auch bei kurzen Unterbrechungen |
| Gebäudearten | zunächst nur Ein- und Mehrfamilienhäuser |
| Kabelmanagement | umfasst auch Rohre, Kanäle und Dosen |

## Offene Entscheidungen

Bis zur Antwort gilt die Voreinstellung in Klammern.

1. **Externer Zeitstempel:** Soll der Server Prüfsummen an einen Zeitstempeldienst senden dürfen? (aus, einschaltbar)
2. **Aufbewahrung:** Welche Fristen gelten im Betrieb je Dokumentart? Bitte mit Steuer- oder Rechtsberatung klären. (dauerhaft)
3. **Smart-Home:** Welche Systeme setzen Sie ein? (Bus oder Funk ohne Hersteller)
4. **Prüfer:** Wer darf Prüfprotokolle abschließen: jeder Meister oder nur benannte Personen? (nur benannte)

## Quellen

Geprüft am 28.12.2026, vor der Umsetzung erneut zu prüfen: [DIN VDE 0100-600, Eintrag bei DIN Media](https://www.dinmedia.de/de/norm/din-vde-0100-600/106483163),
[DIN VDE 0100-737, Leseprobe des VDE-Verlags](https://www.vde-verlag.de/previewpdf/70100140.pdf),
[§ 19 NAV](https://www.gesetze-im-internet.de/nav/__19.html),
[Bundesnetzagentur zu § 14a EnWG](https://www.bundesnetzagentur.de/steuerbare-ve).
Die übrigen Normnummern stammen aus Fachwissen und sind nicht einzeln nachgeschlagen.
