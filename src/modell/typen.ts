/** Datenmodell eines Projekts. Längen in Metern, Leistungen in Watt. */

export type Punkt = [number, number];
export type Punkt3 = [number, number, number];
/** x0, y0, x1, y1 auf den Wandmitten */
export type Rechteck = [number, number, number, number];

/** Ein Geschoss. Lage und Reihenfolge ergeben sich aus der Liste im Projekt, von unten nach oben. */
export interface Geschoss {
  id: number;
  name: string;
  /** Raumhöhe */
  H: number;
  /** Stärke der Decke darüber */
  decke: number;
  bg?: Vorlage;
}

/** Hier laufen Leitungen senkrecht durch alle Geschosse, in denen eine Wand in der Nähe steht. */
export interface Steigpunkt { id: number; x: number; y: number }

export interface Wand {
  id: number;
  /** Geschoss-ID */
  g: number;
  a: Punkt;
  b: Punkt;
  /** Wanddicke, sonst gilt WANDDICKE */
  t?: number;
  /** Beim Umbau: neue Wand oder Abbruch. Ohne Angabe bleibt sie, wie sie ist. */
  bau?: 'neu' | 'abbruch';
  /** Brandwand oder Wohnungstrennwand: Durchführungen brauchen ein Brandschott */
  brand?: true;
  /** Ohne Angabe Mauerwerk, siehe `bauform.ts` */
  bauform?: Bauform;
  /** Trägt Lasten: Schlitze und Durchbrüche nur nach Rücksprache mit der Tragwerksplanung */
  tragend?: true;
}
export type Bauform = 'mauer' | 'beton' | 'hohl' | 'holz' | 'vorwand' | 'auf';
/** Baureihe eines Herstellers im Produktlager */
export interface Reihe { h: string; r: string }
/** Stelle, über die eine Leitung von Hand geführt ist: Wand, Abstand vom Wandanfang, obere oder untere Installationszone */
export interface Wegpunkt { w: number; s: number; z: 'o' | 'u' }

export interface Oeffnung {
  id: number;
  t: 'door' | 'window';
  /** Wand-ID */
  w: number;
  /** Mitte ab Wandanfang */
  s: number;
  /** Breite */
  l: number;
  /** Unter- und Oberkante über dem Fußboden, sonst gelten übliche Höhen */
  z?: [number, number];
}

export type WandGeraetTyp = 'socket' | 'switch' | 'big' | 'board' | 'sub' | 'dose';
export type GeraetTyp = WandGeraetTyp | 'lamp';

/** Elektrische Angaben; fehlt p, gilt die Annahme aus der Regeldatei. */
interface Elektrisch {
  name?: string;
  /** Leistung in W */
  p?: number;
  /** Anzahl Phasen */
  ph?: 1 | 2 | 3;
  /** Leistungsfaktor */
  cos?: number;
  /** Schutzart ohne „IP“, zum Beispiel 44 */
  ip?: string;
  /** Schutzklasse */
  sk?: 1 | 2 | 3;
}

export type FiArt = 'A' | 'F' | 'B';

/** Antrieb am Fenster: fährt auf und ab */
export interface Antrieb {
  art: 'rollladen' | 'jalousie' | 'markise';
  /** Das Fenster gehört zum Rettungsweg */
  rettung?: true;
  /** Lässt sich bei Stromausfall von Hand oder mit Akku öffnen */
  hand?: true;
}

export type EnergieArt = 'wallbox' | 'waermepumpe' | 'klima' | 'pv' | 'speicher';
export interface Energie {
  art: EnergieArt;
  /** Rang im Lastmanagement, 1 wird zuerst versorgt; fehlt er, regelt es das Gerät nicht */
  rang?: number;
  /** Steuerleitung für den Netzbetreiber in m */
  steuer?: number;
  /** Wallbox: erkennt Gleichfehlerströme selbst */
  dc?: true;
  /** Wärmepumpe: elektrischer Heizstab in W, zusätzlich zur Leistung */
  heizstab?: number;
  /** Klimaanlage: Verbindungsleitung zwischen Innen- und Außengeräten in m */
  verbindung?: number;
  /** Photovoltaik: Leistung der Module in kWp, Anzahl der Strings, Leitungsweg je String in m, Ausrichtung */
  kwp?: number; strings?: number; dcl?: number; richtung?: string;
  /** Photovoltaik, Gleichstromseite aus den Datenblättern, siehe `PV_FELDER` */
  module?: number; uoc?: number; ump?: number; isc?: number; imp?: number; tk?: number; umax?: number; umin?: number; iein?: number; dcq?: number;
  /** Speicher: höchste gleichzeitige Last bei Netzausfall in W */
  notlast?: number;
  /** Speicher: Kapazität in kWh, versorgt das Haus bei Netzausfall */
  kwh?: number; ersatz?: true;
  /** Von einer Person bestätigte Punkte, siehe `klaerpunkte` */
  geklaert?: string[];
}
export type AnmeldeStand = 'offen' | 'gestellt' | 'bestaetigt' | 'abgelehnt' | 'entfaellt';
export interface Anmeldung {
  stand: AnmeldeStand;
  /** JJJJ-MM-TT */
  datum?: string;
  text?: string;
  /** Schreiben als Foto */
  fotos?: string[];
}
export type Kennlinie = 'B' | 'C' | 'D';
/** stern: Anlasser an der Maschine, sternv: Anlasser im Verteiler */
export type Anlaufart = 'direkt' | 'stern' | 'sternv' | 'sanft' | 'fu';

/** Angaben vom Typenschild eines Motors. `p` am Gerät ist dann die abgegebene Leistung an der Welle. */
export interface Motor {
  /** Wirkungsgrad */
  eta?: number;
  /** Bemessungsstrom in A */
  I?: number;
  /** Anlaufstrom als Vielfaches des Bemessungsstroms */
  k?: number;
  /** Fehlt sie, läuft er direkt an */
  start?: Anlaufart;
  schutz?: 'schalter' | 'eingebaut';
}

/** Zusätzliche Angaben, nur für Großverbraucher */
export interface Geraetewerte extends Elektrisch {
  /** Hersteller und Typ */
  typ?: string;
  /** Webadresse des Datenblatts */
  link?: string;
  /** Soll allein an einem Stromkreis hängen */
  eigen?: true;
  /** Läuft lange mit voller Leistung und zählt ohne Abzug für Gleichzeitigkeit */
  dauer?: true;
  /** Anschluss über eine Steckdose statt fest */
  steck?: true;
  /** Vom Hersteller verlangter FI-Typ */
  fi?: FiArt;
  motor?: Motor;
  energie?: Energie;
  antrieb?: Antrieb;
}
/** Vorlage für einen Großverbraucher, aus dem Katalog oder von der Firma */
export interface GeraeteVorlage extends Geraetewerte { id: string; name: string; h?: number }

/** Fehlt der Status, ist das Element neu. „aendern“: Vorhandenes wird an derselben Stelle ersetzt. */
export type Baustatus = 'bestand' | 'aendern' | 'rueckbau' | 'vermutet';
/** Fehlt sie, ist es ein Neubau */
export type Projektart = 'erweiterung' | 'aenderung' | 'teilneubau' | 'sanierung' | 'bestand';

/** Auffälligkeit im Bestand. Ob etwas bleiben darf, entscheidet eine Person, nie die App. */
export interface Befund {
  id: number;
  stufe: 'gefahr' | 'mangel' | 'empfehlung' | 'ok';
  text: string;
  /** Gerät, Leitung oder Raum; ohne gilt der Befund der ganzen Anlage */
  an?: number;
  /** JJJJ-MM-TT */
  frist?: string;
  /** Dateien am Projekt */
  fotos?: string[];
  /** Entscheidung mit Begründung, und wer sie getroffen hat */
  entscheidung?: string;
  wer?: string;
  erledigt?: true;
}

export interface WandGeraet extends Geraetewerte {
  /** Vorrangschaltung: Dieses Gerät ist aus, solange das genannte läuft */
  vorrang?: number;
  id: number;
  status?: Baustatus;
  t: WandGeraetTyp;
  w: number;
  s: number;
  /** Wandseite */
  d: 1 | -1;
  /** Höhe über dem Boden */
  h: number;
  /** Nur Steckdosen: so viele nebeneinander in einem Rahmen, sonst eine; `s` ist die Mitte */
  fach?: number;
  /** Nur Unterverteiler: Belegung von Hand und Größe, beim Hauptverteiler stehen sie am Projekt */
  belegung?: Belegung;
  reihen?: number;
  fiAnzahl?: number;
  /** Nur Unterverteiler: Wohnung, zu der er gehört; ohne Angabe Allgemeinstrom */
  einheit?: number;
  /** Nur Unterverteiler in Nebengebäuden: Erdung, Potentialausgleich und Überspannungsschutz sind geklärt */
  erdung?: true;
}

export interface Leuchte extends Elektrisch {
  id: number;
  status?: Baustatus;
  t: 'lamp';
  /** Geschoss-ID */
  g: number;
  x: number;
  y: number;
  /** Höhe über dem Boden, zum Beispiel draußen; fehlt sie, hängt die Leuchte an der Decke */
  h?: number;
}

export type Geraet = WandGeraet | Leuchte;

export type Verlegeart = 'A2' | 'B2' | 'C';

/** Vorgaben des Nutzers für einen Stromkreis; was fehlt, bestimmt die App. */
export interface KreisVorgaben {
  /** Querschnitt in mm² */
  A?: number;
  /** Nennstrom der Sicherung in A */
  In?: number;
  verlegeart?: Verlegeart;
  /** Umgebungstemperatur in °C */
  temp?: number;
  /** Anzahl gehäufter Stromkreise, sonst aus dem Plan ermittelt */
  haeufung?: number;
  /** Gleichzeitigkeitsfaktor */
  gleich?: number;
  /** Auslösekennlinie der Sicherung */
  kennlinie?: Kennlinie;
  /** Mit Brandschutzschalter */
  afdd?: true;
}

export interface Leitung {
  id: number;
  status?: Baustatus;
  a: number;
  b: number;
  /** Festgeschriebene Kabelnummer */
  nr?: string;
  /** Nur an der ersten Leitung ab Verteiler: Vorgaben für den ganzen Stromkreis */
  kreis?: KreisVorgaben;
  /** Von Hand gezogener Weg, in der Reihenfolge von a nach b */
  via?: Wegpunkt[];
}

export type SchaltungsArt = 'aus' | 'wechsel' | 'kreuz' | 'stromstoss' | 'treppe' | 'uhr' | 'jalousie';

export type SmartSystem = 'knx' | 'loxone' | 'hmip' | 'freeathome' | 'enet' | 'eltako' | 'shelly';

/** Bedienstellen und was sie schalten, unabhängig vom Verlauf der Leitungen */
export interface Schaltgruppe {
  id: number;
  art: SchaltungsArt;
  /** Schalter oder Taster; bei Wechsel- und Kreuzschaltung zählt die Reihenfolge */
  stellen: number[];
  /** Leuchten, Steckdosen und Antriebe */
  lasten: number[];
  /** Doppelsteckdosen, bei denen eine Hälfte dauerhaft versorgt bleibt */
  halb?: number[];
  /** Nur Treppenlicht: Nachlaufzeit in Minuten */
  zeit?: number;
  /** Smart-Home: Die Bedienstelle sendet, geschaltet wird im Verteiler. Fehlt es, schaltet der Schalter selbst. */
  steuerung?: 'bus' | 'funk';
  /** Der Aktor sitzt in der Dose der ersten Bedienstelle, nie zusammen mit `steuerung` */
  dose?: true;
  /** Hersteller oder System, nur mit `steuerung` oder `dose` */
  system?: SmartSystem;
  /** Bedienstellen, die Bewegungsmelder sind */
  melder?: number[];
  /** Leuchten lassen sich dimmen */
  dimmen?: true;
  /** Nur Zeitschaltung: Uhrzeiten HH:MM, oder nach Sonnenauf- und -untergang */
  uhr?: { an?: string; aus?: string; sonne?: true };
  /** Nur Antriebe: gehört zur Zentralsteuerung, wird von einem Wind- oder Sonnenwächter geschützt */
  zentral?: true;
  waechter?: true;
  /** Letzte Stelle der KNX-Gruppenadressen, 1 bis 255; fest, sobald sie für die ETS gespeichert wurden */
  knx?: number;
}

export type Raumart = 'bad' | 'feucht' | 'keller' | 'garage' | 'werkstatt' | 'technik' | 'aussen' | 'sauna' | 'schwimmbad';

/** Wanne, Dusche, Schwimmbecken oder Saunaofen, um sie herum liegen die Schutzbereiche */
export interface Einbau {
  id: number;
  g: number;
  t: 'wanne' | 'dusche' | 'becken' | 'ofen';
  r: Rechteck;
  /** Dusche ohne Wanne */
  offen?: true;
}

/** Gerades Stück eines Erdkabelgrabens */
export interface Trasse {
  id: number;
  g: number;
  a: Punkt;
  b: Punkt;
  /** Tiefe in m, sonst TIEFE */
  tiefe?: number;
  /** Mit Schutzrohr */
  rohr?: true;
  /** Liegt mit Wasser, Gas oder Ähnlichem in einem Graben */
  mit?: true;
}

/** Rohr, Kanal oder Rinne: waagerecht an einer Wand (w, a bis b) oder senkrecht am Steigpunkt */
export interface Kanal {
  id: number;
  art: 'rohr' | 'kanal' | 'rinne';
  /** Lichtes Maß in mm: Innendurchmesser oder Breite und Höhe */
  m: number[];
  /** Anzahl nebeneinander */
  n?: number;
  w?: number; a?: number; b?: number;
  /** In der unteren statt der oberen Zone */
  unten?: true;
  steig?: number;
  trenn?: true;
  /** Freizuhaltender Anteil in % */
  reserve?: number;
}
/** Was zu einer Durchführung festgehalten ist. `an` ist Steigpunkt, Erdtrasse oder Wand, `g` das Geschoss unter der Decke. */
export interface Durchgang {
  an: number;
  g?: number;
  art: 'brandschott' | 'abdichtung' | 'luftdicht' | 'ohne';
  /** System und Zulassung oder Begründung */
  system?: string;
  /** JJJJ-MM-TT, wenn ausgeführt */
  fertig?: string;
  fotos?: string[];
}

export interface Beschriftung {
  id: number;
  /** Geschoss-ID */
  g: number;
  x: number;
  y: number;
  name: string;
  r?: Rechteck;
  /** Umriss auf den Innenseiten der Wände, für Räume aus einem Gebäudemodell */
  p?: Punkt[];
  /** Fehlt sie, ist der Raum trocken */
  art?: Raumart;
  /** Zusätzlicher Potentialausgleich im Bad */
  pa?: 'ja' | 'entfaellt';
  /** Wofür der Raum da ist; fehlt sie, schlägt die App sie aus dem Namen vor */
  nutzung?: Raumnutzung;
  /** Höchste gleichzeitige Leistung im Raum in W; fehlt sie, gilt die Summe der Geräte */
  max?: number;
}

export interface Vorlage {
  id: string;
  /** ifc: übrige Bauteile eines Gebäudemodells, schon im richtigen Maßstab */
  k: 'dxf' | 'img' | 'ifc';
  w: number;
  h: number;
  /** Meter je Zeichnungseinheit */
  s: number;
  on: boolean;
  /** Nur DXF: wo die linke obere Ecke in der eingelesenen Zeichnung lag, in deren Einheit und mit y nach oben. Damit passt die Ausgabe wieder darauf. */
  o?: Punkt;
  /** ausgeblendete Ebenen */
  off: string[];
  /** Maßstab wurde gesetzt */
  ok?: boolean;
}

export type Aussenleiter = 1 | 2 | 3;

export interface FiGruppe {
  id: number;
  /** Nennstrom in A */
  In: number;
  /** Typ S: löst verzögert aus, gehört nur vor Zuleitungen */
  selektiv?: true;
  /** Stromkreise in Einbaureihenfolge, benannt nach ihrer ersten Leitung */
  kreise: number[];
}

/** Von Hand gewählte Belegung des Verteilers */
export interface Belegung {
  fis: FiGruppe[];
  /** Außenleiter einphasiger Stromkreise */
  leiter: Record<number, Aussenleiter>;
}

export type Netzform = 'TN-C-S' | 'TN-S' | 'TT' | 'IT';

/** Übergabepunkt vom Netz bis zum Hauptverteiler. Was fehlt, ist nicht bekannt. */
export interface Hausanschluss {
  ph: 1 | 3;
  /** Sicherung im Hausanschlusskasten in A */
  In?: number;
  /** Größe des Kastens, zum Beispiel KH00 */
  kasten?: string;
  /** Schutzgerät vor dem Zähler in A */
  sls?: number;
  netz?: Netzform;
  /** Wo der PEN-Leiter aufgeteilt wird, nur TN-C-S */
  pen?: 'hak' | 'zaehler' | 'verteiler';
  /** Schleifenimpedanz in Ω und höchster Kurzschlussstrom in kA am Übergabepunkt */
  Zs?: number;
  Ik?: number;
  /** Woher diese beiden Werte stammen */
  herkunft?: 'netzbetreiber' | 'messung';
  /** Erdungswiderstand der Anlage in Ω, nur TT */
  RA?: number;
  /** Hauptleitung bis zum Hauptverteiler: Länge in m, Querschnitt in mm² */
  l?: number;
  A?: number;
  verlegeart?: Verlegeart;
  /** Wohnungen am Anschluss, daraus schlägt die App die Gleichzeitigkeit vor; fehlt es, gilt eine */
  wohnungen?: number;
  /** Gleichzeitigkeit über die ganze Anlage, sonst aus der Regeldatei */
  gleich?: number;
  zaehler?: number;
  zaehlerplatz?: string;
  netzbetreiber?: string;
}

export type ProtokollArt = 'pruefung' | 'wiederholung' | 'arbeit' | 'abnahme' | 'uebergabe' | 'bestand' | 'daten';
export interface Unterschrift {
  /** Rolle, siehe `UNTERSCHRIFTEN` */
  k: string;
  name: string;
  /** Qualifikation der prüfenden Person */
  quali?: string;
  /** ISO-Zeitpunkt */
  zeit: string;
  /** Linienzüge auf einer Fläche von 1000 × 400, je Zug x und y abwechselnd */
  striche: number[][];
  /** Prüfsumme des unterschriebenen Inhalts; passt sie nicht mehr, gilt die Unterschrift nicht */
  summe: string;
}
/** Messwerte eines Stromkreises. Felder ohne Wert brauchen eine Begründung in `grund`. */
export interface Messwerte { werte: Record<string, number>; drehfeld?: 'rechts' | 'links'; grund?: string;
  /** Nur Datenleitungen: Verdrahtung oder Faserzuordnung und das Urteil des Messgeräts; „ohne“ heißt nur Verdrahtung geprüft */
  verdrahtung?: 'ok' | 'fehler'; geraet?: 'ok' | 'mangel' | 'ohne';
}
/** Entwurf eines Protokolls */
export interface Protokoll {
  id: number;
  art: ProtokollArt;
  datum: string;
  angaben: Record<string, string>;
  /** Besichtigen, Erproben, Übergabe: Ergebnis je Punkt */
  punkte: Record<string, { e: 'ok' | 'mangel' | 'entfaellt'; text?: string }>;
  /** Geprüfte Stromkreise über ihre erste Leitung */
  kreise?: number[];
  /** Gemessene Datenleitungen als „Leitung_Anschluss“ */
  strecken?: string[];
  messung?: Record<string, Messwerte>;
  messgeraete?: { name: string; nr: string; bis: string }[];
  maengel?: { text: string; frist?: string }[];
  /** Ersetzt ein abgeschlossenes Dokument */
  korrektur?: { id: string; nr: number; grund: string };
  unterschriften?: Unterschrift[];
}

export type Raumnutzung = 'wohnen' | 'schlafen' | 'kind' | 'kueche' | 'bad' | 'wc' | 'flur' | 'buero' | 'hausarbeit' | 'keller' | 'garage' | 'aussen';
export type Netzfamilie = 'daten' | 'tv' | 'sprech' | 'bus' | 'melder' | 'haupt';
export type NetzArt = 'hak' | 'zaehler' | 'patch' | 'daten' | 'telefon' | 'glas' | 'lwl' | 'ap' | 'kamera' | 'tv' | 'sprechnetz' | 'aussenstelle' | 'innenstelle' | 'tueroeffner' | 'sensor' | 'wetter' | 'rauch' | 'waerme' | 'alarm' | 'kontakt' | 'bewegung';
/** Teil des Netzes für Daten, Sprechanlage, Bus und Melder: an der Wand (w, s, d, h) oder an der Decke (g, x, y) */
export interface Netzgeraet {
  id: number;
  status?: Baustatus;
  k: NetzArt;
  name?: string;
  w?: number; s?: number; d?: 1 | -1; h?: number;
  g?: number; x?: number; y?: number;
  /** Türstation mit Kamera */
  kamera?: true;
  /** Bildbereich der Kamera ist mit dem Kunden geklärt */
  geklaert?: true;
  /** Datendose: Anschlüsse, ohne Angabe einer */
  ports?: number;
  /** Netzwerkverteiler: Ports je Patchfeld für Kupfer und Glasfaser, Mindestzahl der Kupfer-Patchfelder, Schirm am Potentialausgleich */
  panel?: number; panelLwl?: number; felder?: number; geerdet?: true;
}
/** Verbindet Netzgeräte, Bustaster und beim Bus den Hauptverteiler */
export interface Netzleitung {
  id: number; a: number; b: number; nr?: string; status?: Baustatus;
  /** Nur Datenleitungen: Glasfaser statt Kupfer, dazu Abweichungen von `netzkabel` */
  m?: 'lwl'; kat?: Kategorie; schirm?: Schirm; faser?: Faser; fasern?: number;
  /** Zwischen zwei Netzwerkverteilern: Zahl der Kupferleitungen */
  n?: number;
  /** Festgeschriebener erster Port am Patchfeld bei a und b */
  port?: { a?: number; b?: number };
}
export type Kategorie = '5e' | '6' | '6a' | '7' | '7a' | '8';
export type Schirm = 'utp' | 'futp' | 'uftp' | 'sftp';
export type Faser = 'om3' | 'om4' | 'os2';
/** Leitungsarten im Datennetz; `dose` gilt für Dosen und Patchfelder */
export interface Netzkabel { kat: Kategorie; schirm: Schirm; dose: Kategorie; faser: Faser; fasern: number }

/** Erdung, Potentialausgleich und Schutzgeräte der Anlage; was fehlt, ist offen */
export interface Schutz {
  erder?: 'fundament' | 'ring' | 'tiefe' | 'alt';
  /** Hauptpotentialausgleich je Teil: verbunden oder nicht vorhanden */
  pa?: Record<string, 'ja' | 'nein'>;
  spd?: 'typ1' | 'typ2' | 'ohne';
  spdGrund?: string;
  /** Unterverteiler mit eigenem Überspannungsschutz */
  spdUv?: number[];
  /** Risikobewertung für Brandschutzschalter */
  risiko?: 'afdd' | 'ohne';
  risikoGrund?: string;
}

export interface Einheit { id: number; name: string; zaehler?: string }

export interface Projekt {
  name: string;
  /** Von unten nach oben, mindestens eines */
  geschosse: Geschoss[];
  /** Eigene Steigpunkte; ohne schlägt die App einen vor */
  steig: Steigpunkt[];
  /** Zuschlag auf Leitungen in % */
  waste: number;
  /** zuletzt vergebene ID */
  n: number;
  walls: Wand[];
  opens: Oeffnung[];
  devs: Geraet[];
  cables: Leitung[];
  labels: Beschriftung[];
  gruppen: Schaltgruppe[];
  /** Höchste je vergebene KNX-Nummer, auch von gelöschten Schaltungen */
  knxNr?: number;
  einbauten?: Einbau[];
  schutz?: Schutz;
  /** Wohnungen mit eigenem Zähler */
  einheiten?: Einheit[];
  /** Ausstattungsstufe zum Vergleich */
  ausstattung?: 1 | 2 | 3;
  barrierefrei?: true;
  kanaele?: Kanal[];
  durchgaenge?: Durchgang[];
  /** Eigene Einbauhöhen in m, siehe `hoehen.ts` */
  hoehen?: { normal?: number; arbeit?: number; schalter?: number };
  /** Bautagebuch, nach Datum sortiert beim Anzeigen */
  tagebuch?: Tageseintrag[];
  /** Erledigte Arbeitsschritte je Raum (ID der Beschriftung), siehe `baustelle.ts` */
  arbeiten?: Record<string, Arbeitsschritt[]>;
  /** Ringlänge für die Bestellung in m, sonst 100 */
  gebinde?: number;
  /** Gewählte Baureihen je Einbauort, die Daten dazu stehen im Produktlager */
  produkte?: { hak?: Reihe; sls?: Reihe; vor?: Reihe; ls?: Reihe };
  netz?: Netzgeraet[];
  netzleitungen?: Netzleitung[];
  netzkabel?: Netzkabel;
  /** Starkstrom und Netz werden getrennt verlegt */
  netzGetrennt?: true;
  trassen?: Trasse[];
  art?: Projektart;
  /** Es wird gerade der Bestand erfasst: Was dazukommt, gilt als vorhanden */
  aufnahme?: true;
  befunde?: Befund[];
  /** Abgehakte Punkte der Bestandsaufnahme, siehe `rundgang.ts` */
  rundgang?: string[];
  /** Entwürfe; Abgeschlossenes liegt auf dem Server */
  protokolle?: Protokoll[];
  /** Fassung der freigegebenen Regeldatei, mit der zuletzt bewusst gerechnet wurde */
  regelstand?: { summe: string; stand: string; seit: string };
  /** Fehlt, solange der Hausanschluss nicht erfasst ist */
  anschluss?: Hausanschluss;
  /** Zugesicherte Obergrenze des Lastmanagements je Außenleiter in A */
  lastmanagement?: number;
  /** Stand der Anmeldungen, siehe `anmeldungen` in `rechnen/energie.ts` */
  anmeldungen?: Record<string, Anmeldung>;
  /** Klemmstellen in Abzweigdosen; fehlt es, wird in tiefen Gerätedosen geklemmt */
  klemmen?: 'abzweig';
  /** Steckdosen und Licht eines Raums an einem Stromkreis; ohne Angabe Licht getrennt und je Geschoss gemeinsam */
  kreisart?: 'raum';
  /** Neutralleiter in jede Schalterdose führen */
  nSchalter?: true;
  /** Gewünschte Zahl der FI bei automatischer Verteilung; ohne Angabe schlägt die App vor */
  fiAnzahl?: number;
  /** Fehlt sie, verteilt die App automatisch */
  belegung?: Belegung;
  /** Reihen im Verteiler, sonst so viele wie nötig */
  reihen?: number;
  kunde?: string;
  adresse?: string;
  angebot?: Angebot;
  /** Tatsächlich eingebaute Mengen; Name und Einheit bleiben lesbar, wenn die Position aus dem Plan verschwindet */
  aufmass?: { key: string; name: string; einheit: string; menge: number }[];
  /** Lageplan: Norden in Grad im Uhrzeigersinn, 0 ist oben */
  nord?: number;
  /** Einzelpreise netto in € je Materialposition */
  preise?: Record<string, number>;
}

export interface Zusatzposition { text: string; menge: number; einheit: string; /** Einzelpreis netto in € */ preis?: number }
/** Ein Tag einer Person oder Kolonne */
export interface Tageseintrag {
  datum: string;
  wer: string;
  /** Arbeitsstunden zusammen */
  stunden: number;
  text: string;
  material?: string;
  /** Nicht im Angebot enthalten, wird nach Aufwand abgerechnet */
  regie?: true;
}
export type Arbeitsschritt = 'anzeichnen' | 'dosen' | 'leitungen' | 'fotos' | 'einbau' | 'geprueft';
export interface Angebot {
  nr?: string;
  datum?: string;
  gueltig?: string;
  /** € je Stunde, netto */
  satz?: number;
  /** Zuschlag auf den Materialpreis in % */
  aufschlag?: number;
  /** Kleinmaterial und Befestigung, pauschal in % des Materialwerts */
  klein?: number;
  /** Umsatzsteuer in % */
  ust?: number;
  /** Montagezeit in Minuten je Einheit, nach Materialposition */
  zeiten?: Record<string, number>;
  zusatz?: Zusatzposition[];
  text?: string;
}
