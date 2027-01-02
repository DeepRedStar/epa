# Konzept, technischer Teil

## Arbeitsablauf

1. **Projekt anlegen:** Kunde, Adresse und Netzdaten erfassen.
2. **Gebäude erstellen:** Grundriss in 2D zeichnen, die App zieht die Wände in 3D hoch, oder einen Plan importieren.
3. **Geräte setzen:** Steckdosen, Schalter, Leuchten und Großverbraucher.
4. **Leitungen ziehen:** entlang der Wände in den Installationszonen nach DIN 18015-3, mit Längenmessung.
5. **Verteiler aufbauen:** automatisch oder per Drag-and-drop.
6. **Prüfen und ausgeben:** Hinweise abarbeiten, dann Unterlagen drucken.

## Funktionen

| Bereich | Umfang |
| --- | --- |
| Projekte und Nutzer | mehrere Projekte pro Nutzer, gemeinsamer Zugriff im Betrieb, Rollen |
| Gebäudemodell | Wände, Türen, Fenster, Geschosse, 3D-Ansicht, Import |
| Installation | Gerätebibliothek, Leitungsführung, Zuordnung zu Stromkreisen |
| Dimensionierung | Querschnitt und Absicherung nach Verbraucher, Länge und Verlegeart |
| Normprüfung | Hinweis an der Leitung: in Ordnung, prüfen oder nicht zulässig, mit Begründung |
| Verteiler | Automatik für Sicherungen und FI-Schalter, manueller Modus mit Prüfung |
| Kataloge | neutraler Grundkatalog, Einkaufskatalog je Firma, Preisabruf |
| Ausgabe | Materialliste, Verteilerplan und Installationsplan als PDF |

**Erweiterung:** Schaltungen, Großverbraucher und Motoren, Hausanschluss, Bestandsaufnahme, Prüf- und Abnahmeprotokoll,
Nassräume und Außenanlagen, Energie, Gebäudetechnik und Kabelmanagement beschreibt das
[Erweiterungskonzept](erweiterungskonzept.md).

**Teilen:** Nutzer laden andere zum Lesen oder Bearbeiten ein. Kunden sehen über einen Link
die zuletzt freigegebene, unveränderliche Version, ohne Einkaufspreise.

## Technik

| Baustein | Vorgesehen | Heute |
| --- | --- | --- |
| Oberfläche | TypeScript, React | TypeScript; React folgt schrittweise |
| 3D | Three.js | Three.js |
| Rechenkern | eigenes TypeScript-Modul mit Tests | vorhanden |
| IFC-Import | web-ifc | eingebaut, siehe [Etappe 6](etappe-6.md) |
| Server | Node.js mit Hono | vorhanden |
| Datenbank | PostgreSQL, Daten je Firma getrennt | vorhanden |
| Auslieferung | Docker Compose | vorhanden |

## Baureihenfolge

Der Stand der Etappen steht im [README](../README.md#stand). Vor dem Einsatz an echten Anlagen
müssen die Normwerte eingetragen und mit bekannten Beispielrechnungen abgeglichen sein.

## Entscheidungen

| Datum | Entscheidung | Grund |
| --- | --- | --- |
| 2026-12-28 | DWG-Leser LibreDWG kommt nicht ins Repo | GPL-3.0 war mit der damals offenen Lizenz nicht vereinbar; nach der Entscheidung für AGPL-3.0 neu zu prüfen |
| 2026-12-28 | Umstellung auf TypeScript jetzt, React schrittweise | neue Funktionen nicht durch einen Neubau aufhalten |
| 2026-12-28 | Lizenz AGPL-3.0 | jeder darf selbst hosten, Änderungen bleiben offen |
| 2026-12-28 | Fertiges Docker-Image über ghcr.io, gebaut bei jeder markierten Version | Start mit einem Befehl |
| 2026-12-28 | Alte Projekte werden beim Lesen umgewandelt, nicht in der Datenbank | ein Weg für Browser, Server, Versionen und Kundenlinks |
| 2026-12-28 | Projekte mit mehreren Geschossen und Unterverteilern vor dem IFC-Import | IFC-Modelle enthalten ganze Gebäude, Leitungen laufen zwischen den Geschossen |
| 2026-12-29 | Bestand, Rückbau und Planung stehen in einem Projekt, mit Status je Bauteil; gerechnet wird der Zustand nach den Arbeiten | keine zwei Pläne, die auseinanderlaufen |
| 2026-12-29 | Gleichzeitigkeit ist eine Schätzung: Vorschlag nach Wohnungen, Dauerläufer voll, knapp überschritten nur Warnung | Wunsch des Nutzers; Sicherungen lösen bei leichter Überlast verzögert aus |
| 2026-12-29 | Reicht der Kurzschlussstrom nicht zur sofortigen Abschaltung und ist ein FI vorhanden: „Prüfen“ | Entscheidung des Nutzers |
| 2026-12-28 | Hausanschluss gehört zum Projekt und ist freiwillig; Prüfungen bis zur Einspeisung nur mit erfassten Werten | vorhandene Projekte rechnen weiter wie bisher, und die App erfindet keine Netzdaten |
| 2026-12-28 | Eigene Gerätevorlagen je Firma, Pflege durch Meister und Admins | wie bei Freigaben; alle in der Firma planen mit denselben Werten |
| 2026-12-28 | Klemmstelle je Projekt wählbar, tiefe Gerätedosen voreingestellt; Abzweigdosen sind Geräte im Plan | beides ist üblich; Wege, Längen und Spannungsfall rechnen damit ohne Sonderfall |
| 2026-12-28 | Aus IFC-Modellen werden Bauteile übernommen, die Datei selbst bleibt beim Nutzer | kleine Projekte, keine fremden Modelldaten auf dem Server |
| 2026-12-29 | Angebot und Aufmaß ja, Rechnungen nein | Rechnungen unterliegen eigenen gesetzlichen Vorgaben |
| 2026-12-29 | Prüfprotokolle verlangen eine Regeldatei mit Stand und benannter Freigabe | wer die Werte verantwortet, muss nachvollziehbar sein |
| 2026-12-29 | Wände haben keinen Baustatus wie Geräte, nur „neu“ oder „Abbruch“; ohne Angabe bleiben sie | sonst wären in vorhandenen Projekten alle Wände neu |
| 2026-12-29 | Die Checkliste vor Arbeitsbeginn darf jeder abschließen, der das Projekt bearbeitet | sie muss vor Ort ausgefüllt werden, nicht im Büro |
| 2026-12-29 | Jede Wohnung hat eigene Unterverteiler, alles am Hauptverteiler ist Allgemeinstrom | passt zum Aufbau Hauptverteiler und Unterverteiler, Mieterstrom bleibt außen vor |
| 2026-12-29 | Bei der Vorrangschaltung zählt je Außenleiter der ungünstigste erlaubte Fall | Abzug nur, wenn beide Geräte allein am selben Verteiler hängen |
| 2026-12-29 | Zweiphasige Geräte rechnen beim Spannungsfall wie einphasige | auf der sicheren Seite |
| 2026-12-29 | Erdung und Schutzgeräte werden erst geprüft, wenn sie erfasst sind | wie beim Hausanschluss: ohne Angaben keine erfundenen Aussagen |
| 2026-12-29 | Kabelnummern folgen dem Plan, bis sie festgeschrieben werden | vorher wären Lücken und Sprünge die Regel |
| 2026-12-29 | Daten, Bus und Melder bekommen ein eigenes Leitungsnetz | Stromkreise sind Bäume ab Verteiler und werden berechnet, dieses Netz nicht |
| 2026-12-29 | Bus und Funk sind eine Eigenschaft der Schaltung, nicht eine eigene Planung | dieselbe Bedienung, andere Verdrahtung; dadurch vergleichbar |
| 2026-12-29 | Einspeisung verringert den Bedarf am Hausanschluss nie; gesetzliche Schwellen stehen mit Quelle in der Regeldatei | sichere Seite; Gesetze sind frei zugänglich, Normen nicht |
| 2026-12-29 | Erdtrassen sind Teil derselben Wegesuche wie die Wände | eine Rechnung für Länge, Häufung und Material |
| 2026-12-29 | Prüfprotokolle schließen Meister und eingetragene Prüfer ab, nie mit Platzhalterwerten | Entscheidung des Auftraggebers; vorher nur eingetragene Prüfer |
| 2026-12-29 | Tester nutzen die Browser-App, Projekte wandern als Datei; ein Windows-Programm gibt es für einzelne PCs, Docker bleibt für Betriebe mit Server | Entscheidung des Auftraggebers: Docker ist für viele Elektriker zu umständlich |
| 2026-12-29 | Stromkreise: Steckdosen je Raum und Licht je Geschoss, oder alles je Raum, wählbar je Projekt; Zahl der FI einstellbar | Entscheidung des Auftraggebers nach dem ersten Praxistest |
| 2026-12-29 | Selektivität: Vorsicherung mit Abstand vorschlagen, selektiver FI vor Unterverteilern, Kette immer anzeigen | Entscheidung des Auftraggebers; Kennlinien der Hersteller liegen nicht vor |
| 2026-12-29 | Windows-Programm mit Electron und PGlite statt eigener Datenbankschicht | derselbe Server und dasselbe Schema wie mit Docker, die Tests gelten für beide |
| 2026-12-29 | Rückmeldungen sendet die App nie selbst und nennt keine Projektdaten | Kundendaten gehören nicht in öffentliche Meldungen |
| 2026-12-29 | Messprotokoll Datennetz: Kategorie bewertet das Messgerät, die App vergleicht Länge und Dämpfung; Abschluss wie beim Prüfprotokoll | die Grenzkurven gehören ins Messgerät, und auch diese Werte braucht jemand, der sie verantwortet |
| 2026-12-29 | Datennetz: Vorschlag Cat 7 S/FTP mit Dosen Cat 6A und Glasfaser OS2, Doppeldosen | verbreitete Ausführung im Wohnbau, je Projekt und Leitung änderbar |
| 2026-12-29 | Gängige Smart-Home-Systeme zur Auswahl, ohne Bestellnummern und Höchstlasten | Produktdaten veralten und gehören ins Datenblatt |
| 2026-12-29 | Isolationswert je Stromkreis, Dokumente ohne Fristangabe dauerhaft | Entscheidung des Auftraggebers |
| 2026-12-29 | Aufbewahrungsfristen stellt der Betrieb ein, ohne Angabe dauerhaft; externer Zeitstempel freiwillig | Fristen hängen vom Betrieb ab; ohne Dienst fließen keine Daten ab |
| 2026-12-28 | Zunächst nur Ein- und Mehrfamilienhäuser; Protokolle mit Unterschrift auf dem Bildschirm; Bestandsaufnahme auch ohne Netz | siehe [Erweiterungskonzept](erweiterungskonzept.md#entschieden-2026-12-28) |
| 2026-12-28 | Sicherungen und Zuleitungen richten sich nach der höchsten gleichzeitigen Last je Raum | übliches Vorgehen in der Praxis; die App schlägt die Summe der Geräte vor, der Wert ist änderbar |
| 2026-12-28 | Die App soll auch Bestand, Änderungen und Teilneubauten abdecken, mit Protokollen und revisionssicherer Ablage | im Alltag überwiegen oft Arbeiten an bestehenden Anlagen, siehe [Erweiterungskonzept](erweiterungskonzept.md) |
| 2026-12-29 | Ohne Netz geändert wird auf dem Gerät, beim Abgleich gewinnt nie jemand still: Bei Konflikt entsteht eine Kopie | verträgt sich mit „einer bearbeitet“, kein Zusammenführen mit ungewissem Ergebnis |
| 2026-12-28 | Unterverteiler hängen immer direkt am Hauptverteiler | deckt Wohngebäude ab, Zuleitung und Spannungsfall bleiben nachvollziehbar |
| 2026-12-28 | Server mit Hono und PostgreSQL, ein Image für Betrieb mit und ohne Datenbank | wenige Bausteine; ohne `DATABASE_URL` bleibt der Browser-Modus |
| 2026-12-28 | Demo auf GitHub Pages | der Browser-Modus braucht keinen Server |
| 2026-12-28 | PDF über die Druckfunktion des Browsers | scharfe Vektorgrafik, kein Server und kein weiterer Baustein nötig |
| 2026-12-29 | Eigene Grenzwerte je Firma in der App, Freigabe nur durch Meister und eingetragene Prüfer | wer Prüfprotokolle verantwortet, verantwortet auch die Sollwerte; die Werte bleiben auf dem eigenen Server |
| 2026-12-28 | Grenzwerte im Repo sind erfunden | Norminhalte sind urheberrechtlich geschützt |
| 2026-12-29 | Leitungen nur waagerecht und senkrecht, an der Decke im rechten Winkel zur Wand | so wird verlegt, und Längen und Plan stimmen mit der Baustelle überein |
| 2027-01-01 | Leuchten über die Decke verbinden, nicht an den Außenwänden entlang | kürzer und so, wie verlegt wird |
| 2027-01-01 | Bautagebuch ist änderbar und nicht im Kundenlink | es ist ein Arbeitsmittel, verbindlich ist der unterschriebene Regiebericht |
| 2027-01-01 | Mehrfachsteckdosen zählen im Stromkreis als ein Anschluss | die Einsätze sind gebrückt; Großverbraucher bekommen eine eigene Leitung |
| 2027-01-01 | Die Bauform der Wand bestimmt die voreingestellte Verlegeart, das ungünstigste Stück gilt für den ganzen Stromkreis | lieber zu vorsichtig als eine überlastete Leitung in der Dämmung |
| 2027-01-01 | Richtwerte und Selektivitätstabellen kommen als private Datei, nicht ins Repo | Entscheidung des Auftraggebers; Normen und Druckschriften sind urheberrechtlich geschützt |
| 2027-01-01 | Geladene Richtwerte gelten weiter als Platzhalter und sperren Prüfprotokolle | ohne Freigabe einer Elektrofachkraft ist nicht gesichert, dass sie der Norm entsprechen |
| 2027-01-01 | Herstellerdaten über Dateien (JSON, BMEcat, CSV) statt über Schnittstellen | keine frei nutzbare Schnittstelle mit Selektivitätswerten bekannt |
| 2027-01-02 | Selbst hosten bleibt kostenlos und quelloffen, bezahlt wird später nur das fertige Hosting | die Einnahmen sollen die Server tragen; die AGPL erlaubt beides |
| 2027-01-02 | Übergabe an Handwerkersoftware als GAEB X83 ohne Preise, dazu Excel und CSV | GAEB ist verbreitet; kalkuliert wird im Programm des Betriebs |
| 2027-01-02 | Stromlaufplan der Anlage nur einpolig und immer aus der Planung erzeugt | Plan und Berechnung können so nicht auseinanderlaufen; allpolige Pläne sind Sache von Fachprogrammen |
| 2027-01-02 | Das Repo enthält die eigenständige Software für einen Betrieb je Server; Verwaltung und Abrechnung von Hosting-Kunden entstehen getrennt davon | Entscheidung des Auftraggebers; je Kunde eine eigene Installation trennt die Daten sauber. Ersetzt „mehrere Firmen je Server“ und die offene Registrierung von 2026-12-28 |
| 2027-01-02 | Telemetrie nur nach Zustimmung eines Admins, ohne Fehlertexte und ohne Nutzung einzelner Funktionen; Empfänger außerhalb des Repos | Entscheidung des Auftraggebers; Fehlertexte können Eingaben enthalten |
| 2027-01-02 | Eigenes Sicherungsformat mit AES-256-GCM statt `pg_dump` im Image, zweiter Ort über WebDAV | kein weiteres Programm nötig, jede Datei wird beim Schreiben geprüft; WebDAV können Nextcloud, Netzwerkspeicher und viele Anbieter |
| 2027-01-02 | Zweiter Faktor freiwillig, mit Einmalcodes aus einer App | ohne SMS-Dienst und ohne weitere Anbieter |
| 2027-01-02 | Der Server rechnet Freigaben und Protokolle in einem eigenen Thread mit Zeitgrenze | ein einzelnes großes Projekt darf nicht alle anderen aufhalten |
| 2027-01-02 | Anmeldeversuche zählen je Konto und Anschluss, dazu eine Gesamtgrenze je Konto | sonst könnte jeder fremde Konten aussperren; die Gesamtgrenze bremst verteiltes Raten |
| 2027-01-02 | Der Server beantwortet nur Aufrufe der eigenen Seite | andere Seiten sollen nichts auslösen können; eine Schnittstelle für fremde Programme ist nicht vorgesehen |
| 2027-01-02 | CAD-Ausgabe als DXF im Format AutoCAD 2000, DWG gar nicht | fast jedes CAD-Programm liest es; für DWG fehlt ein frei nutzbarer Weg |
| 2027-01-02 | Die DXF-Ausgabe liegt in Lage und Einheit auf dem eingelesenen Plan | nur so kann das Planungsbüro sie ohne Verschieben übernehmen |
| 2027-01-02 | KNX-Gruppenadressen dreistufig: Gewerk, Funktion, Nummer der Schaltung | gleiche Endnummer für alle Funktionen einer Schaltung; die Aufteilung ist ein Vorschlag und noch nicht von einem Betrieb bestätigt |
| 2027-01-02 | KNX-Nummern sind ab der ersten Ausgabe fest und werden nicht wiederverwendet | eine programmierte Anlage darf durch eine Planänderung keine falschen Adressen bekommen |
