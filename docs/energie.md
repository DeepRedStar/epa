# Wallbox, Photovoltaik, Speicher, Wärmepumpe, Klimaanlage

Seit 0.20.0 kennt die App Energietechnik. Sie steht in der Schnellauswahl der Großverbraucher. Jedes Gerät lässt sich dort unter „Energietechnik“ einordnen.

## Wie gerechnet wird

| Gerät | Als Last | Als Einspeisung |
| --- | --- | --- |
| Wallbox, Wärmepumpe, Klimaanlage | ja, ein Heizstab kommt dazu | nein |
| Photovoltaik | nein | ja |
| Speicher | beim Laden | beim Entladen |

- **Photovoltaik macht den Bedarf am Hausanschluss nie kleiner.** Nachts und im Winter fehlt sie.
- Am Außenleiter zählt der größere Wert aus Bezug und Einspeisung.
- An der Sammelschiene kommen Netz und Einspeisung zusammen. Die App nennt den Strom, den der Verteiler aushalten muss.
- Erzeuger und Speicher brauchen einen eigenen Stromkreis.
- Geprüft werden Einspeisung gegen die Hausanschlusssicherung, Schieflast und Spannungsanhebung im Stromkreis.

## Lastmanagement

Geräte mit einem Rang gelten als geregelt. In der Bilanz zählt für sie zusammen höchstens die eingetragene Obergrenze je Außenleiter. Die Tabelle zeigt, wer bei voller Last wie viel bekommt. Die Obergrenze muss im echten Gerät eingestellt und nachgewiesen sein. Fehlt sie, rechnet die App mit der Summe.

## Bestätigen

Was die App nicht prüfen kann, fragt sie ab, zum Beispiel Freischaltstelle, Aufstellort des Speichers oder Zählerkonzept. Bis zur Bestätigung steht dort „Prüfen“.

## Anmeldungen

Unter „Verteiler“, „Hausanschluss“ steht eine Liste mit Stand, Datum, Notiz und Fotos der Schreiben.

| Punkt | Auslöser | Quelle |
| --- | --- | --- |
| Mitteilung der Ladeeinrichtung | jede neue Wallbox | [§ 19 NAV](https://www.gesetze-im-internet.de/nav/__19.html) |
| Zustimmung des Netzbetreibers | Wallboxen zusammen über 12 kVA | [§ 19 NAV](https://www.gesetze-im-internet.de/nav/__19.html) |
| Steuerbare Verbrauchseinrichtung | über 4,2 kW; Wärmepumpen und Klimaanlagen je Art zusammengezählt | [Bundesnetzagentur](https://www.bundesnetzagentur.de/steuerbare-ve) |
| Marktstammdatenregister | jede neue Photovoltaik und jeder neue Speicher, ein Monat | [MaStRV](https://www.gesetze-im-internet.de/mastrv/) |

Die Schwellen stehen in der Regeldatei unter `anmeldung`, mit Quelle und Stand. Sie stammen aus Gesetz und Verordnung und sind keine Platzhalter. Ändern sie sich, passen Sie die Regeldatei an. Zusätzlich gelten die Bedingungen des Netzbetreibers.

## Vereinfacht

- Ein Speicher am Wechselrichter der Photovoltaik wird nicht einzeln gerechnet.
- Den Ersatzbetrieb rechnet die App nicht. Sie fragt nach Umschaltung, Netzform und Abschaltung.
- Die Gleichstromseite wird nicht dimensioniert, nur die Leitungslänge zählt im Material.
- Die Zuleitung zu einem Unterverteiler rechnet ohne Lastmanagement mit der vollen Summe.

## Gleichstromseite

Code: `src/rechnen/pv.ts`, Tests: `tests/pv.test.ts`. Die Felder öffnen sich am Wechselrichter unter „Gleichstromseite prüfen“.

| Prüfung | Rechnung | Wenn es nicht passt |
| --- | --- | --- |
| Höchste Spannung | Module × Leerlaufspannung, umgerechnet auf die kälteste Zelle | nicht zulässig |
| Kleinste Spannung | Module × Betriebsspannung, umgerechnet auf die wärmste Zelle | Prüfen, es geht Ertrag verloren |
| Strom | Kurzschlussstrom des Moduls gegen den Eingang | nicht zulässig |
| Spannungsfall | Hin- und Rückweg bei Betriebsstrom | Prüfen |

Gerechnet wird mit gleich langen Strings und einem String je Eingang. Nicht enthalten: Verschattung, Wind- und Schneelast,
Strangsicherungen bei parallelen Strings.

## Ersatzbetrieb

Tragen Sie ein, welche Geräte bei Netzausfall höchstens gleichzeitig laufen. Die App vergleicht das mit der Leistung des Speichers
und nennt die Dauer bei voller Ladung, ohne Verluste und ohne Nachladen durch die Photovoltaik. Anlaufströme und die Abschaltung
im Fehlerfall rechnet sie nicht; die Abschaltung bestätigen Sie von Hand.
