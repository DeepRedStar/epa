/**
 * Regeldatei: alle Grenzwerte stehen in public/regeln/regeln.json und lassen
 * sich austauschen, ohne den Code zu ändern. Hier stehen nur Aufbau und Prüfung.
 */
import type { Kreisgrenzen } from '../modell/anschliessen';
import type { Faser } from '../modell/typen';
import type { GeraetTyp, Kennlinie, Raumart, Kanal, Raumnutzung, Verlegeart } from '../modell/typen';

export const VERLEGEARTEN: Verlegeart[] = ['A2', 'B2', 'C'];

/** Zeilen [bis einschließlich, Faktor], aufsteigend */
export type Faktoren = [number, number][];

interface Belastbarkeit { name: string; zweiAdern: number[]; dreiAdern: number[] }

export interface Regeln {
  /** true, solange keine geprüften Normwerte eingetragen sind */
  platzhalter: boolean;
  /** Selbst geladene oder geänderte Werte ohne Freigabe. Nur zusammen mit `platzhalter`, Prüfprotokolle bleiben gesperrt. */
  richtwerte?: true;
  quelle: string;
  /** Ausgabestand der Datei, JJJJ-MM-TT */
  stand?: string;
  /** Wer die Werte fachlich geprüft hat und verantwortet */
  freigabe?: { name: string; datum: string };
  /** Leitfähigkeit κ in m/(Ω·mm²) */
  leitfaehigkeit: number;
  spannung: { einphasig: number; dreiphasig: number };
  querschnitte: number[];
  nennstroeme: number[];
  /** Belastbarkeit in A, je Querschnitt ein Wert */
  strombelastbarkeit: Record<Verlegeart, Belastbarkeit> & {
    /** Im Erdreich. Fehlt in Regeldateien, die älter als Version 0.19 sind. */
    D?: Belastbarkeit;
  };
  temperatur: Faktoren;
  haeufung: Faktoren;
  /** Gemeinsame Strecke in m, ab der Stromkreise als gehäuft zählen */
  haeufungAbLaenge: number;
  spannungsfall: { grenzeProzent: number; warnungAbAnteil: number };
  mindestNennstrom: { mitSteckdose: number; sonst: number };
  /** Leistung in W für Geräte ohne eigene Angabe */
  annahmeLeistung: { socket: number; lamp: number; big: number };
  verteiler: {
    /** Braucht ein Stromkreis mit dieser Geräteart einen FI-Schutzschalter? */
    fiPflicht: { socket: boolean; lamp: boolean; big: boolean };
    fiNennstroeme: number[];
    fiMindestNennstrom: number;
    maxKreiseJeFi: number;
    /** Gilt ab zwei Stromkreisen */
    mindestAnzahlFi: number;
    /** Größter Unterschied zwischen den Außenleitern in A, ab dem gewarnt wird */
    maxUnterschiedAussenleiter: number;
    teJeReihe: number;
    reserveProzent: number;
  };
  /** Was höchstens an einen Stromkreis kommt. Fehlt in Regeldateien, die älter als Version 0.38 sind. */
  aufteilung?: { maxSteckdosen: number; maxLeuchten: number; maxLeistung: number };
  /** Zuleitungen zu Unterverteilern. Fehlt in Regeldateien, die älter als Version 0.10 sind. */
  unterverteiler?: {
    /** Voreingestellter Gleichzeitigkeitsfaktor */
    gleichzeitigkeit: number;
    mindestNennstrom: number;
    mindestQuerschnitt: number;
    /** Anteil am erlaubten Spannungsfall, den die Zuleitung höchstens verbrauchen soll */
    spannungsfallProzent: number;
  };
  /** Schalter und Schaltgeräte. Fehlt in Regeldateien, die älter als Version 0.13 sind. */
  schaltungen?: {
    /** Platzbedarf der Spannungsversorgung für den Bus; fehlt vor Version 0.21 */
    teBusversorgung?: number;
    /** Strom in A, den ein Schalter in der Wand schalten darf */
    nennstromSchalter: number;
    /** Dasselbe für Stromstoßschalter und Treppenlicht-Zeitschalter */
    nennstromRelais: number;
    /** Platzbedarf im Verteiler in Teilungseinheiten */
    teRelais: number;
    /** Zeitschaltuhr, Vorrangschaltung und größte Last eines Dimmers in W; fehlen vor Version 0.25 */
    teUhr?: number;
    teVorrang?: number;
    leistungDimmer?: number;
  };
  /** Motoranlauf. Fehlt in Regeldateien, die älter als Version 0.14 sind. */
  motoren?: {
    anlaufSpannungsfallProzent: number;
    /** Vielfaches des Nennstroms, bis zu dem die Sicherung beim Anlauf hält */
    kennlinien: Record<Kennlinie, number>;
  };
  /** Beide Abschnitte fehlen in Regeldateien, die älter als Version 0.15 sind. */
  hausanschluss?: {
    /** Auswahl für die Sicherung im Hausanschlusskasten */
    nennstroeme: number[];
    gleichzeitigkeit: number;
    warnungAbAnteil: number;
    /** Zeilen [ab Anzahl Wohnungen, Gleichzeitigkeit]; fehlt in Regeldateien vor Version 0.16 */
    gleichzeitigkeitWohnungen?: [number, number][];
    /** Anteil, um den der geschätzte Bedarf den Nennstrom überschreiten darf und nur gewarnt wird; fehlt vor Version 0.16 */
    ueberlastToleranz?: number;
    /** Höchstwert für die Hauptleitung */
    spannungsfallProzent: number;
  };
  kurzschluss?: {
    /** Widerstand des warmen Leiters gegenüber dem kalten */
    erwaermungsfaktor: number;
    /** Vielfaches des Nennstroms, bei dem Leitungsschutzschalter sicher sofort auslösen */
    ausloesefaktor: Record<Kennlinie, number>;
    /** Dasselbe für die Schmelzsicherungen vor Unterverteilern */
    ausloesefaktorSicherung: number;
    schaltvermoegenKa: number;
    /** k in A·√s/mm² */
    materialbeiwert: number;
    /** Zeilen [bis Nennstrom, I²t in A²s] */
    durchlassenergie: [number, number][];
    selektivFaktor: number;
    /** Bemessungsfehlerstrom in A */
    fiFehlerstrom: number;
    /** Erlaubte Berührungsspannung in V */
    beruehrspannung: number;
  };
  /** Sollwerte für Messungen. Fehlt in Regeldateien, die älter als Version 0.18 sind. */
  pruefung?: {
    /** Höchster Widerstand des Schutzleiters in Ω */
    schutzleiterOhm: number;
    /** Mindestwert in MΩ */
    isolationMOhm: number;
    fiAusloesezeitMs: number;
    /** Vorschlag für die nächste Prüfung in Jahren */
    naechstePruefungJahre: number;
  };
  /** Räume und Außenbereich. Fehlt in Regeldateien, die älter als Version 0.19 sind. */
  umgebung?: {
    /** Mindest-Schutzart je Raumart ohne „IP“ */
    ip: Partial<Record<Raumart, string>>;
    /** Raumarten, in denen jeder Stromkreis einen FI braucht */
    fi: Raumart[];
    bad: {
      /** Höhe der Bereiche, Breite von Bereich 2 und Umkreis der Brause bei bodengleichen Duschen, in m */
      hoehe: number; breite: number; brause: number;
      ip: Record<'1' | '2', string>;
      /** Gerätearten, die nicht von vornherein ausscheiden */
      erlaubt: Record<'1' | '2', GeraetTyp[]>;
    };
    /** Schwimmbecken und Sauna. Fehlen in Regeldateien, die älter als Version 0.29 sind. */
    becken?: { hoehe: number; breite1: number; breite2: number; ip: Record<'0' | '1' | '2', string>; erlaubt: Record<'0' | '1' | '2', GeraetTyp[]> };
    sauna?: { abstand: number; hoehe: number; erlaubt: Record<'1' | '2' | '3', GeraetTyp[]> };
    /** Mindesttiefe für Erdkabel in m */
    erdtiefe: number;
  };
  /** Schutzgeräte. Dieser und der nächste Abschnitt fehlen in Regeldateien, die älter als Version 0.24 sind. */
  schutz?: { spdAbstand: number; afddNutzungen: Raumnutzung[]; teSpd1: number; teSpd2: number; teAfdd: number };
  ausstattung?: {
    stufen: [string, string, string];
    /** Anzahl je Nutzung für die drei Stufen */
    raeume: Partial<Record<Raumnutzung, Partial<Record<'socket' | 'lamp' | 'daten' | 'tv', [number, number, number]>>>>;
    /** Bedienhöhe von und bis, Abstand zur Raumecke in m */
    barrierefrei: { von: number; bis: number; ecke: number };
  };
  /** Kabel in Rohren und Kanälen. Fehlt in Regeldateien, die älter als Version 0.23 sind. */
  kabel?: {
    /** Größter Anteil der lichten Fläche, der belegt sein darf */
    fuellgrad: Record<Kanal['art'], number>;
    /** Außendurchmesser in mm, Schlüssel wie 3x1.5 oder Netz wie daten */
    durchmesser: Record<string, number>;
  };
  /** Daten, Bus und Melder. Fehlt in Regeldateien, die älter als Version 0.22 sind. */
  netz?: {
    /** Höchste Länge einer Datenleitung und der ganzen Buslinie in m */
    datenLaenge: number;
    /** Seit Version 0.34: Cat 8 und Glasfaser je Fasertyp, in m */
    cat8Laenge?: number | null;
    lwlLaenge?: Partial<Record<Faser, number | null>>;
    /** Seit Version 0.35, fürs Messprotokoll: Dämpfung in dB je km und je Steckverbindung */
    lwlDaempfung?: Partial<Record<Faser, number | null>>;
    steckerDaempfung?: number | null;
    busLaenge: number;
    /** Nutzungen, für die ein Rauchwarnmelder vorgesehen ist */
    rauchmelder: Raumnutzung[];
  };
  /** Einspeisung. Beide Abschnitte fehlen in Regeldateien, die älter als Version 0.20 sind. */
  energie?: {
    /** Höchster Spannungsanstieg im Stromkreis eines Erzeugers in % */
    spannungsanhebungProzent: number;
    /** Höchster Unterschied der Einspeisung zwischen zwei Außenleitern in VA */
    schieflastVA: number;
    /** Kälteste und wärmste Zelle in °C, höchster Spannungsfall der Gleichstromleitung in %. Fehlt in Regeldateien, die älter als Version 0.31 sind. */
    pv?: { kalt: number; warm: number; spannungsfall: number };
  };
  /** Schwellen aus Gesetzen und Verordnungen, mit Quelle und Stand */
  anmeldung?: {
    stand: string;
    quellen: Record<'laden' | 'steuerbar' | 'register', string>;
    ladenZustimmungKva: number;
    steuerbarKw: number;
    registerMonate: number;
  };
}

/** Prüft den Aufbau und nennt den ersten Fehler; falsche Regeln dürfen nie still weiterrechnen. */
export function regelnPruefen(x: unknown): Regeln {
  const fehler = (text: string): never => { throw Error('Regeldatei: ' + text); };
  const objekt = (v: unknown, name: string) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : fehler(`${name} fehlt`));
  const zahl = (v: unknown, name: string) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : fehler(`${name} muss eine Zahl über 0 sein`));
  const reihe = (v: unknown, name: string) => {
    if (!Array.isArray(v) || !v.length) return fehler(`${name} fehlt`);
    v.forEach((z, i) => { zahl(z, name); if (i && z <= v[i - 1]) fehler(`${name} muss aufsteigend sein`); });
    return v as number[];
  };
  const faktoren = (v: unknown, name: string) => {
    if (!Array.isArray(v) || !v.every((z) => Array.isArray(z) && z.length === 2)) return fehler(`${name} braucht Zeilen [bis, Faktor]`);
    reihe(v.map((z) => z[0]), name);
    v.forEach((z) => { if (zahl(z[1], name) > 1.5) fehler(`${name}: Faktor ${z[1]} ist unplausibel`); });
  };
  const r = objekt(x, 'Inhalt');
  if (typeof r.platzhalter !== 'boolean') fehler('platzhalter muss true oder false sein');
  if (r.richtwerte !== undefined && (r.richtwerte !== true || !r.platzhalter)) fehler('richtwerte geht nur zusammen mit platzhalter: true');
  if (typeof r.quelle !== 'string' || !r.quelle) fehler('quelle fehlt');
  const tag = (v: unknown, name: string) => { if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(v) || Number.isNaN(Date.parse(v))) fehler(`${name} muss ein Datum JJJJ-MM-TT sein`); };
  if (r.stand !== undefined) tag(r.stand, 'stand');
  if (r.freigabe !== undefined) {
    const f = objekt(r.freigabe, 'freigabe');
    if (typeof f.name !== 'string' || !f.name.trim()) fehler('freigabe.name fehlt');
    tag(f.datum, 'freigabe.datum');
  }
  zahl(r.leitfaehigkeit, 'leitfaehigkeit');
  const u = objekt(r.spannung, 'spannung');
  zahl(u.einphasig, 'spannung.einphasig');
  zahl(u.dreiphasig, 'spannung.dreiphasig');
  const q = reihe(r.querschnitte, 'querschnitte');
  reihe(r.nennstroeme, 'nennstroeme');
  const sb = objekt(r.strombelastbarkeit, 'strombelastbarkeit');
  for (const v of sb.D === undefined ? VERLEGEARTEN : [...VERLEGEARTEN, 'D']) {
    const t = objekt(sb[v], 'strombelastbarkeit.' + v);
    if (typeof t.name !== 'string') fehler(`strombelastbarkeit.${v}.name fehlt`);
    for (const k of ['zweiAdern', 'dreiAdern']) {
      if (reihe(t[k], `strombelastbarkeit.${v}.${k}`).length !== q.length) fehler(`strombelastbarkeit.${v}.${k} braucht je Querschnitt einen Wert`);
    }
  }
  faktoren(r.temperatur, 'temperatur');
  faktoren(r.haeufung, 'haeufung');
  zahl(r.haeufungAbLaenge, 'haeufungAbLaenge');
  const du = objekt(r.spannungsfall, 'spannungsfall');
  zahl(du.grenzeProzent, 'spannungsfall.grenzeProzent');
  if (zahl(du.warnungAbAnteil, 'spannungsfall.warnungAbAnteil') > 1) fehler('spannungsfall.warnungAbAnteil darf höchstens 1 sein');
  const mn = objekt(r.mindestNennstrom, 'mindestNennstrom');
  zahl(mn.mitSteckdose, 'mindestNennstrom.mitSteckdose');
  zahl(mn.sonst, 'mindestNennstrom.sonst');
  const al = objekt(r.annahmeLeistung, 'annahmeLeistung');
  for (const k of ['socket', 'lamp', 'big']) zahl(al[k], 'annahmeLeistung.' + k);
  const vt = objekt(r.verteiler, 'verteiler'), pflicht = objekt(vt.fiPflicht, 'verteiler.fiPflicht');
  for (const k of ['socket', 'lamp', 'big']) if (typeof pflicht[k] !== 'boolean') fehler(`verteiler.fiPflicht.${k} muss true oder false sein`);
  reihe(vt.fiNennstroeme, 'verteiler.fiNennstroeme');
  for (const k of ['fiMindestNennstrom', 'maxUnterschiedAussenleiter', 'reserveProzent']) zahl(vt[k], 'verteiler.' + k);
  for (const k of ['maxKreiseJeFi', 'mindestAnzahlFi', 'teJeReihe']) if (!Number.isInteger(zahl(vt[k], 'verteiler.' + k))) fehler(`verteiler.${k} muss eine ganze Zahl sein`);
  if ((vt.teJeReihe as number) < 4) fehler('verteiler.teJeReihe muss mindestens 4 sein');
  if (r.aufteilung !== undefined) {
    const sk = objekt(r.aufteilung, 'aufteilung');
    for (const k of ['maxSteckdosen', 'maxLeuchten']) if (!Number.isInteger(zahl(sk[k], 'aufteilung.' + k)) || (sk[k] as number) < 1) fehler(`aufteilung.${k} muss eine ganze Zahl ab 1 sein`);
    if (zahl(sk.maxLeistung, 'aufteilung.maxLeistung') <= 0) fehler('aufteilung.maxLeistung muss größer als 0 sein');
  }
  if (r.unterverteiler !== undefined) {
    const uv = objekt(r.unterverteiler, 'unterverteiler');
    if (zahl(uv.gleichzeitigkeit, 'unterverteiler.gleichzeitigkeit') > 1) fehler('unterverteiler.gleichzeitigkeit darf höchstens 1 sein');
    for (const k of ['mindestNennstrom', 'mindestQuerschnitt', 'spannungsfallProzent']) zahl(uv[k], 'unterverteiler.' + k);
  }
  if (r.schaltungen !== undefined) {
    const sg = objekt(r.schaltungen, 'schaltungen');
    for (const k of ['nennstromSchalter', 'nennstromRelais']) zahl(sg[k], 'schaltungen.' + k);
    if (!Number.isInteger(zahl(sg.teRelais, 'schaltungen.teRelais')) || (sg.teRelais as number) > (vt.teJeReihe as number)) fehler('schaltungen.teRelais muss eine ganze Zahl sein und in eine Reihe passen');
  }
  if (r.motoren !== undefined) {
    const mo = objekt(r.motoren, 'motoren'), kl = objekt(mo.kennlinien, 'motoren.kennlinien');
    zahl(mo.anlaufSpannungsfallProzent, 'motoren.anlaufSpannungsfallProzent');
    reihe([kl.B, kl.C, kl.D], 'motoren.kennlinien');
  }
  if (r.hausanschluss !== undefined) {
    const h = objekt(r.hausanschluss, 'hausanschluss');
    reihe(h.nennstroeme, 'hausanschluss.nennstroeme');
    for (const k of ['gleichzeitigkeit', 'warnungAbAnteil']) if (zahl(h[k], 'hausanschluss.' + k) > 1) fehler(`hausanschluss.${k} darf höchstens 1 sein`);
    zahl(h.spannungsfallProzent, 'hausanschluss.spannungsfallProzent');
    // 0 ist erlaubt: dann gilt der Nennstrom ohne Spielraum
    if (h.ueberlastToleranz !== undefined && h.ueberlastToleranz !== 0 && zahl(h.ueberlastToleranz, 'hausanschluss.ueberlastToleranz') > 1) fehler('hausanschluss.ueberlastToleranz darf höchstens 1 sein');
    const w = h.gleichzeitigkeitWohnungen;
    if (w !== undefined) {
      if (!Array.isArray(w) || !w.every((x) => Array.isArray(x) && x.length === 2)) fehler('hausanschluss.gleichzeitigkeitWohnungen braucht Zeilen [ab Anzahl, Faktor]');
      reihe((w as number[][]).map((x) => x[0]), 'hausanschluss.gleichzeitigkeitWohnungen');
      for (const x of w as number[][]) if (zahl(x[1], 'hausanschluss.gleichzeitigkeitWohnungen') > 1) fehler('hausanschluss.gleichzeitigkeitWohnungen darf höchstens 1 sein');
    }
  }
  for (const k of ['teUhr', 'teVorrang', 'leistungDimmer']) { const v = (r.schaltungen as Record<string, unknown> | undefined)?.[k]; if (v !== undefined && !Number.isInteger(zahl(v, 'schaltungen.' + k))) fehler(`schaltungen.${k} muss eine ganze Zahl sein`); }
  const teBus = r.schaltungen === undefined ? undefined : (r.schaltungen as Record<string, unknown>).teBusversorgung;
  if (teBus !== undefined && !Number.isInteger(zahl(teBus, 'schaltungen.teBusversorgung'))) fehler('schaltungen.teBusversorgung muss eine ganze Zahl sein');
  if (r.kurzschluss !== undefined) {
    const ks = objekt(r.kurzschluss, 'kurzschluss'), af = objekt(ks.ausloesefaktor, 'kurzschluss.ausloesefaktor'), de = ks.durchlassenergie;
    for (const k of ['erwaermungsfaktor', 'ausloesefaktorSicherung', 'schaltvermoegenKa', 'materialbeiwert', 'selektivFaktor', 'fiFehlerstrom', 'beruehrspannung']) zahl(ks[k], 'kurzschluss.' + k);
    for (const k of ['erwaermungsfaktor', 'selektivFaktor']) if ((ks[k] as number) < 1) fehler(`kurzschluss.${k} muss mindestens 1 sein`);
    reihe([af.B, af.C, af.D], 'kurzschluss.ausloesefaktor');
    if (!Array.isArray(de) || !de.every((x) => Array.isArray(x) && x.length === 2)) fehler('kurzschluss.durchlassenergie braucht Zeilen [bis, Energie]');
    for (const i of [0, 1]) reihe((de as number[][]).map((x) => x[i]), 'kurzschluss.durchlassenergie');
  }
  if (r.pruefung !== undefined) {
    const p = objekt(r.pruefung, 'pruefung');
    for (const k of ['schutzleiterOhm', 'isolationMOhm', 'fiAusloesezeitMs', 'naechstePruefungJahre']) zahl(p[k], 'pruefung.' + k);
  }
  if (r.umgebung !== undefined) {
    const u = objekt(r.umgebung, 'umgebung'), bad = objekt(u.bad, 'umgebung.bad'), ip = (o: unknown, name: string) => {
      for (const [k, v] of Object.entries(objekt(o, name))) if (typeof v !== 'string' || !/^[0-6X][0-9X]$/.test(v)) fehler(`${name}.${k} muss eine Schutzart wie "44" oder "X4" sein`);
    };
    ip(u.ip, 'umgebung.ip');
    ip(bad.ip, 'umgebung.bad.ip');
    zahl(u.erdtiefe, 'umgebung.erdtiefe');
    for (const k of ['hoehe', 'breite', 'brause']) zahl(bad[k], 'umgebung.bad.' + k);
    const erlaubt = objekt(bad.erlaubt, 'umgebung.bad.erlaubt');
    if (!Array.isArray(u.fi)) fehler('umgebung.fi muss eine Liste sein');
    for (const k of ['1', '2']) {
      if (!Array.isArray(erlaubt[k])) fehler(`umgebung.bad.erlaubt.${k} muss eine Liste sein`);
      if (!(bad.ip as Record<string, unknown>)[k]) fehler(`umgebung.bad.ip.${k} fehlt`);
    }
  }
  const bereiche = (o: Record<string, unknown>, name: string, masse: string[], nummern: string[]) => {
    for (const k of masse) zahl(o[k], `${name}.${k}`);
    const e = objekt(o.erlaubt, name + '.erlaubt');
    for (const k of nummern) if (!Array.isArray(e[k])) fehler(`${name}.erlaubt.${k} muss eine Liste sein`);
  };
  const ub = r.umgebung as Record<string, unknown> | undefined;
  if (ub?.becken !== undefined) {
    const b = objekt(ub.becken, 'umgebung.becken'), ip = objekt(b.ip, 'umgebung.becken.ip');
    bereiche(b, 'umgebung.becken', ['hoehe', 'breite1', 'breite2'], ['0', '1', '2']);
    for (const k of ['0', '1', '2']) if (typeof ip[k] !== 'string' || !/^[0-6X][0-9X]$/.test(ip[k])) fehler(`umgebung.becken.ip.${k} muss eine Schutzart sein`);
  }
  if (ub?.sauna !== undefined) bereiche(objekt(ub.sauna, 'umgebung.sauna'), 'umgebung.sauna', ['abstand', 'hoehe'], ['1', '2', '3']);
  if (r.schutz !== undefined) {
    const s = objekt(r.schutz, 'schutz');
    for (const k of ['spdAbstand', 'teSpd1', 'teSpd2', 'teAfdd']) zahl(s[k], 'schutz.' + k);
    if (!Array.isArray(s.afddNutzungen)) fehler('schutz.afddNutzungen muss eine Liste sein');
  }
  if (r.ausstattung !== undefined) {
    const a = objekt(r.ausstattung, 'ausstattung'), b = objekt(a.barrierefrei, 'ausstattung.barrierefrei');
    if (!Array.isArray(a.stufen) || a.stufen.length !== 3 || a.stufen.some((x) => typeof x !== 'string')) fehler('ausstattung.stufen braucht drei Namen');
    for (const [k, v] of Object.entries(objekt(a.raeume, 'ausstattung.raeume'))) for (const [art, n] of Object.entries(objekt(v, 'ausstattung.raeume.' + k))) if (!Array.isArray(n) || n.length !== 3 || n.some((x) => !Number.isInteger(x) || x < 0)) fehler(`ausstattung.raeume.${k}.${art} braucht drei ganze Zahlen`);
    for (const k of ['von', 'bis', 'ecke']) zahl(b[k], 'ausstattung.barrierefrei.' + k);
  }
  if (r.kabel !== undefined) {
    const k = objekt(r.kabel, 'kabel'), f = objekt(k.fuellgrad, 'kabel.fuellgrad'), d = objekt(k.durchmesser, 'kabel.durchmesser');
    for (const a of ['rohr', 'kanal', 'rinne']) zahl(f[a], 'kabel.fuellgrad.' + a);
    for (const a of Object.keys(d)) zahl(d[a], 'kabel.durchmesser.' + a);
  }
  if (r.netz !== undefined) {
    const n = objekt(r.netz, 'netz');
    for (const k of ['datenLaenge', 'busLaenge']) zahl(n[k], 'netz.' + k);
    if (n.cat8Laenge != null) zahl(n.cat8Laenge, 'netz.cat8Laenge');
    if (n.lwlLaenge != null) for (const [k, v] of Object.entries(objekt(n.lwlLaenge, 'netz.lwlLaenge'))) if (v != null) zahl(v, 'netz.lwlLaenge.' + k);
    if (n.lwlDaempfung != null) for (const [k, v] of Object.entries(objekt(n.lwlDaempfung, 'netz.lwlDaempfung'))) if (v != null) zahl(v, 'netz.lwlDaempfung.' + k);
    if (n.steckerDaempfung != null) zahl(n.steckerDaempfung, 'netz.steckerDaempfung');
    if (!Array.isArray(n.rauchmelder)) fehler('netz.rauchmelder muss eine Liste sein');
  }
  if (r.energie !== undefined) for (const k of ['spannungsanhebungProzent', 'schieflastVA']) zahl(objekt(r.energie, 'energie')[k], 'energie.' + k);
  if ((r.energie as Record<string, unknown> | undefined)?.pv !== undefined) {
    const p = objekt((r.energie as Record<string, unknown>).pv, 'energie.pv');
    for (const k of ['kalt', 'warm']) if (typeof p[k] !== 'number' || !Number.isFinite(p[k])) fehler(`energie.pv.${k} muss eine Zahl sein`);
    zahl(p.spannungsfall, 'energie.pv.spannungsfall');
    if ((p.kalt as number) >= (p.warm as number)) fehler('energie.pv.kalt muss kleiner sein als energie.pv.warm');
  }
  if (r.anmeldung !== undefined) {
    const a = objekt(r.anmeldung, 'anmeldung'), q = objekt(a.quellen, 'anmeldung.quellen');
    for (const k of ['ladenZustimmungKva', 'steuerbarKw', 'registerMonate']) zahl(a[k], 'anmeldung.' + k);
    for (const [k, v] of Object.entries({ stand: a.stand, laden: q.laden, steuerbar: q.steuerbar, register: q.register })) if (typeof v !== 'string' || !v) fehler(`anmeldung: ${k} fehlt`);
  }
  return x as Regeln;
}

/** Faktor der ersten Zeile, die den Wert abdeckt; null außerhalb der Tabelle */
export const faktor = (t: Faktoren, wert: number) => t.find((z) => wert <= z[0])?.[1] ?? null;

/** Warum sich mit dieser Regeldatei kein Prüfprotokoll abschließen lässt, sonst null */
export const regelSperre = (r: Regeln): string | null => (r.richtwerte ? 'Es gelten Richtwerte ohne Freigabe. Damit lässt sich kein Prüfprotokoll abschließen.' : r.platzhalter ? 'Die Regeldatei enthält erfundene Platzhalterwerte. Damit lässt sich kein Prüfprotokoll abschließen.'
  : !r.stand || !r.freigabe ? 'In der Regeldatei fehlen Ausgabestand oder Freigabe. Damit lässt sich kein Prüfprotokoll abschließen.' : null);
const deutsch = (d: string) => d.split('-').reverse().join('.');
export const regelText = (r: Regeln) => r.quelle + (r.stand ? ` Stand ${deutsch(r.stand)}.` : '') + (r.freigabe ? ` Freigegeben von ${r.freigabe.name} am ${deutsch(r.freigabe.datum)}.` : '');

/** Grenzen für das automatische Anschließen */
export const kreisgrenzen = (r?: Regeln | null): Kreisgrenzen | undefined => r?.aufteilung && { steckdosen: r.aufteilung.maxSteckdosen, leuchten: r.aufteilung.maxLeuchten, leistung: r.aufteilung.maxLeistung, annahme: r.annahmeLeistung };
