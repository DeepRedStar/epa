# Protokolle und Nachweise

Seit 0.18.0 gibt es den Schritt „Protokolle“, inzwischen mit sieben Dokumenten:

| Dokument | Inhalt | Abschließen dürfen |
| --- | --- | --- |
| Prüfprotokoll | Besichtigen, Erproben, Messen je Stromkreis, Messgeräte, Mängel, Ergebnis | Meister und eingetragene Prüfer |
| Wiederkehrende Prüfung | wie das Prüfprotokoll, dazu Zustand, Nutzung und Mängel der letzten Prüfung; umfasst zunächst alle Stromkreise | Meister und eingetragene Prüfer |
| Messprotokoll Datennetz | Messwerte je Kupferleitung und Faserpaar, Besichtigen, Messgeräte, Mängel | Meister und eingetragene Prüfer |
| Checkliste vor Arbeitsbeginn | fünf Sicherheitsregeln, Gefährdungen, Entscheidung | alle, die das Projekt bearbeiten |
| Abnahmeprotokoll | Annahme durch den Auftraggeber, Mängel mit Frist, Vorbehalte | Meister, Admins, Prüfer |
| Übergabebericht | übergebene Unterlagen, Einweisung | Meister, Admins, Prüfer |
| Bestandsbericht | Befunde mit Fotos, Status der Bauteile | Meister, Admins, Prüfer |

## Ablauf

1. **Entwurf** anlegen. Er gehört zum Projekt und lässt sich auch ohne Netz ausfüllen.
2. **Ausfüllen.** Bei Erweiterung und Änderung sind nur berührte Stromkreise vorgeschlagen. Wer etwas auslässt, muss angeben, was nicht geprüft wurde. Fehlende oder auffällige Messwerte brauchen eine Bemerkung.
3. **Unterschreiben** auf dem Bildschirm. Zur Unterschrift gehört eine Prüfsumme über Projekt, Protokoll und Regeldatei. Ändert sich davon etwas, gilt sie nicht mehr.
4. **Abschließen** mit Verbindung zum Server. Der Server rechnet selbst nach und vergibt die Nummer. Danach ist nichts mehr änderbar.
5. Fehler gefunden? **Berichtigen** legt ein neues Dokument mit Grund an und verweist auf das alte. Beide bleiben.

Mit den mitgelieferten Platzhalterwerten lässt sich kein Protokoll mit Messwerten abschließen, ebenso ohne Ausgabestand und Freigabe in der [Regeldatei](rechenkern.md#regeldatei).

Mit einem Mangel in der Checkliste lässt sich „Arbeit darf beginnen“ nicht abschließen. Die Liste ersetzt keine Gefährdungsbeurteilung des Betriebs. Im Browser-Modus und in der Demo gibt es nur Entwürfe.

## Messprotokoll Datennetz

Code: `src/rechnen/datenmessung.ts`, Tests: `tests/datenmessung.test.ts`.

Die Strecken kommen aus dem [Datennetz](datennetz.md) im Plan: jede Kupferleitung und jedes Faserpaar einzeln, mit Port und Dose.
Bei Umbauten sind nur neue und ersetzte Leitungen vorgeschlagen. Gemessen wird zwischen Patchfeld und Dose, ohne Patchkabel.

| Strecke | Einzutragen | Die App vergleicht |
| --- | --- | --- |
| Kupfer | Länge, Verdrahtung, Ergebnis des Messgeräts, freiwillig die kleinste Reserve | Länge mit der Regeldatei, Reserve unter 0 dB, „nicht bestanden“ |
| Glasfaser | Länge, Dämpfung beider Fasern, Zuordnung der Fasern | Länge und Dämpfung mit der Regeldatei |

- **Kupfer:** Ob Cat 6A eingehalten ist, entscheidet das Messgerät. Die App rechnet Übersprechen und Rückflussdämpfung nicht nach.
- **Nur ein Verdrahtungstester?** „Nur Verdrahtung geprüft“ wählen. Das steht im Dokument und braucht eine Bemerkung, weil die Kategorie nicht nachgewiesen ist.
- **Glasfaser:** Erlaubt ist die Dämpfung der Faser für die gemessene Länge plus zwei Steckverbindungen. Bei mehreren Wellenlängen den ungünstigsten Wert eintragen; die Wellenlängen stehen im Kopf.
- **Vorher Nummern festschreiben.** Dann passen Etikett, Messgerät und Protokoll zusammen, auch nach Änderungen am Plan.

**CSV-Datei:** Nötig ist eine Spalte mit der Kabelnummer, zum Beispiel „Cable ID“ oder „Kabelnummer“, mit Einträgen wie `D1/2` oder `D1-2`.
Bei mehreren Messungen je Strecke zählt der ungünstigste Wert, bei mehreren Reserven die kleinste. Mit Dateien echter Messgeräte ist das noch nicht getestet.

## Messwerte einlesen

Dieser Abschnitt gilt für Stromkreise.

Code: `src/rechnen/messwerte.ts`, Tests: `tests/messwerte.test.ts`.

- Gelesen wird CSV mit Semikolon, Komma oder Tabulator. Nötig sind eine Spalte „Stromkreis“, „Kreis“ oder „Circuit“ und Überschriften mit den Messgrößen.
- Die Nummer in der Kreisspalte muss der Nummer im Plan entsprechen.
- Einheiten aus Überschrift oder Zelle rechnet die App um, zum Beispiel mΩ, GΩ und kA. Fehlt eine Einheit, steht die Annahme in der Vorschau.
- Bei mehreren Messungen je Stromkreis zählt der ungünstigste Wert. Bei „>500“ übernimmt sie 500.
- Nenn-, Soll- und Grenzwerte übergeht sie. Drehfeld und Bemerkungen tragen Sie selbst ein.

Mit Dateien echter Prüfgeräte ist das noch nicht getestet.

## Kundenmappe

„Kundenmappe zusammenstellen“ im Schritt „Unterlagen“ wählt Pläne und Tabellen ohne Preise aus und setzt ein Deckblatt mit
Inhalt und Hinweisen davor. Abgeschlossene Prüf-, Abnahme- und Übergabeprotokolle kommen dahinter; berichtigte Fassungen,
Bestandsberichte und Checklisten bleiben draußen. Jeder Ausdruck steht in der Prüfsummenkette. Bedienungsanleitungen legen Sie selbst bei.

## Wie Änderungen auffallen

- Gespeichert werden Plan, Messwerte, Regeldatei, Programmversion, fertiges Blatt und Fotos zusammen.
- Jeder Vorgang steht in einer **Prüfsummenkette** je Firma: abgeschlossen, berichtigt, ausgegeben, archiviert, gelöscht. Jeder Eintrag enthält die Prüfsumme des vorigen.
- Die **Datenbank** verweigert Ändern und Löschen über Auslöser, auch der App selbst.
- Unter „Nutzer verwalten“ rechnet **Jetzt nachrechnen** alles nach.
- Auf jedem Dokument steht eine Adresse zur **Prüfseite**. Sie zeigt ohne Anmeldung Art, Nummer, Firma und Zeitpunkt, aber nicht den Inhalt.
- **Archiv herunterladen** liefert ein ZIP, das sich ohne die App lesen und nachrechnen lässt.

**Grenze:** Wer die Datenbank verwaltet, kann die Auslöser abschalten und die ganze Kette neu berechnen. Das fällt nur gegen einen Nachweis außerhalb des Servers auf: die letzte Prüfsumme, die Sie aufschreiben oder verschicken, ein heruntergeladenes Archiv oder ein externer Zeitstempel (`ZEITSTEMPEL_URL`, siehe [Selbst hosten](selbst-hosten.md)). An den Zeitstempeldienst geht nur die Prüfsumme.

## Aufbewahrung

Admins tragen je Dokumentart Jahre ein. Ohne Angabe bleiben Dokumente dauerhaft. Nach Ablauf darf ein Admin den Inhalt löschen; Nummer und Prüfsumme bleiben, damit die Kette vollständig ist. Projekte mit abgeschlossenen Dokumenten lassen sich nur archivieren.
Ausnahme: Wird die ganze Firma gelöscht, sind nach der Wartezeit auch ihre Dokumente weg, siehe [Hosting](hosting.md#firma-löschen).

Ob das in Ihrem Betrieb als revisionssicher gilt, hängt auch von Abläufen ab. Dafür gibt es die [Vorlage für eine Verfahrensbeschreibung](verfahren.md). Die App ersetzt keine Rechts- oder Steuerberatung.

## Offene Fragen an die fachliche Abnahme

- Sind Prüfpunkte und Messwerte vollständig, und fehlen Punkte für bestimmte Anlagen?
- Welche Grenzwerte gelten je Messung (Abschnitt `pruefung` der Regeldatei)?
- Reicht ein Isolationswert je Stromkreis, oder werden Werte je Leiter gebraucht?
