/**
 * Aufbau der Eingabeseite für Grenzwerte: welche Werte es gibt, wie sie heißen, in welchem Abschnitt sie stehen.
 * Hier stehen nur Namen und Einheiten, keine Werte. Läuft im Browser und auf dem Server.
 */
import { FASERN } from '../modell/datennetz';
import { NUTZUNGEN } from '../modell/netz';
import { RAUMARTEN } from '../modell/raumarten';
import { regelnPruefen } from './regeln';
import { kanonisch } from './protokoll';

export type Feldart = 'zahl' | 'ja' | 'liste' | 'paare' | 'ip' | 'text' | 'auswahl' | 'reihe' | 'texte' | 'tag' | 'belastbarkeit';
export interface Regelfeld {
  /** Weg durch die Datei, getrennt mit „/“, weil Schlüssel wie „3x1.5“ Punkte enthalten */
  pfad: string;
  titel: string;
  art: Feldart;
  einheit?: string;
  /** Nur Paare: Überschriften der beiden Spalten */
  kopf?: [string, string];
  /** Nur Auswahl: was sich ankreuzen lässt */
  wahl?: Record<string, string>;
  /** Darf leer bleiben */
  frei?: true;
}
export interface Abschnitt { k: string; titel: string; hinweis?: string; pflicht: boolean; felder: Regelfeld[] }
export type Regeldaten = Record<string, unknown>;

const zahl = (pfad: string, titel: string, einheit = ''): Regelfeld => ({ pfad, titel, art: 'zahl', einheit });
const GERAETE = { socket: 'Steckdosen', lamp: 'Leuchten', big: 'Großgeräte' }, IM_BEREICH = { ...GERAETE, switch: 'Schalter', board: 'Verteiler' };
const erlaubt = (pfad: string, titel: string): Regelfeld => ({ pfad, titel, art: 'auswahl', wahl: IM_BEREICH });
const ip = (pfad: string, titel: string): Regelfeld => ({ pfad, titel, art: 'ip' });
const DURCHMESSER: Record<string, string> = { daten: 'Datenleitung', lwl: 'Glasfaserleitung', tv: 'Antennenleitung', sprech: 'Leitung für Sprechanlage', bus: 'Busleitung', melder: 'Melderleitung' };
const ANSCHLUESSE: Record<string, string> = { socket: 'Steckdosen', lamp: 'Leuchten', daten: 'Datendosen', tv: 'Antennendosen' };
const VERLEGUNG = { A2: 'In gedämmter Wand', B2: 'Im Rohr oder Kanal', C: 'In oder auf der Wand', D: 'Im Erdreich' };
export const BELASTUNG = (Object.keys(VERLEGUNG) as (keyof typeof VERLEGUNG)[]).flatMap((v) => (['zweiAdern', 'dreiAdern'] as const).map((a) => ({ v, a, name: VERLEGUNG[v] })));

export const ABSCHNITTE: Abschnitt[] = [
  { k: 'grundlagen', titel: 'Grundlagen', pflicht: true, felder: [zahl('leitfaehigkeit', 'Leitfähigkeit Kupfer', 'm/(Ω·mm²)'), zahl('spannung/einphasig', 'Spannung einphasig', 'V'), zahl('spannung/dreiphasig', 'Spannung dreiphasig', 'V'), { pfad: 'nennstroeme', titel: 'Nennströme der Sicherungen', art: 'liste', einheit: 'A' }] },
  { k: 'belastbarkeit', titel: 'Querschnitte und Strombelastbarkeit', pflicht: true, hinweis: 'Belastbarkeit in A bei Bezugstemperatur und ohne Häufung.', felder: [
    { pfad: 'strombelastbarkeit', titel: 'Belastbarkeit je Querschnitt und Verlegeart', art: 'belastbarkeit' },
    { pfad: 'temperatur', titel: 'Umgebungstemperatur', art: 'paare', kopf: ['bis °C', 'Faktor'] }, { pfad: 'haeufung', titel: 'Häufung', art: 'paare', kopf: ['bis Stromkreise', 'Faktor'] },
    zahl('haeufungAbLaenge', 'Häufung zählt ab gemeinsamer Strecke von', 'm')] },
  { k: 'stromkreise', titel: 'Stromkreise und Spannungsfall', pflicht: true, felder: [zahl('spannungsfall/grenzeProzent', 'Höchster Spannungsfall ab Hauptverteiler', '%'), zahl('spannungsfall/warnungAbAnteil', 'Gelber Hinweis ab diesem Anteil der Grenze', '0 bis 1'),
    zahl('mindestNennstrom/mitSteckdose', 'Kleinste Sicherung mit Steckdosen', 'A'), zahl('mindestNennstrom/sonst', 'Kleinste Sicherung sonst', 'A'),
    zahl('annahmeLeistung/socket', 'Angenommene Leistung je Steckdose', 'W'), zahl('annahmeLeistung/lamp', 'Angenommene Leistung je Leuchte', 'W'), zahl('annahmeLeistung/big', 'Angenommene Leistung je Großgerät', 'W')] },
  { k: 'verteiler', titel: 'Verteiler und FI-Schutzschalter', pflicht: true, felder: [...Object.entries(GERAETE).map(([k, t]): Regelfeld => ({ pfad: 'verteiler/fiPflicht/' + k, titel: `FI nötig bei Stromkreisen mit: ${t}`, art: 'ja' })),
    { pfad: 'verteiler/fiNennstroeme', titel: 'Nennströme der FI-Schutzschalter', art: 'liste', einheit: 'A' }, zahl('verteiler/fiMindestNennstrom', 'Kleinster FI-Nennstrom', 'A'), zahl('verteiler/maxKreiseJeFi', 'Höchstens Stromkreise je FI'), zahl('verteiler/mindestAnzahlFi', 'Mindestens FI-Schutzschalter ab zwei Stromkreisen'),
    zahl('verteiler/maxUnterschiedAussenleiter', 'Hinweis ab Unterschied zwischen Außenleitern', 'A'), zahl('verteiler/teJeReihe', 'Plätze je Reihe', 'TE'), zahl('verteiler/reserveProzent', 'Freier Platz', '%')] },
  { k: 'aufteilung', titel: 'Aufteilung der Stromkreise', pflicht: false, hinweis: 'Gilt, wenn die App Geräte selbst anschließt. Ohne diesen Abschnitt fasst sie unbegrenzt zusammen.', felder: [zahl('aufteilung/maxSteckdosen', 'Höchstens Steckdosen je Stromkreis'), zahl('aufteilung/maxLeuchten', 'Höchstens Leuchten je Stromkreis'), zahl('aufteilung/maxLeistung', 'Höchstens Leistung je Stromkreis', 'W')] },
  { k: 'unterverteiler', titel: 'Zuleitung zum Unterverteiler', pflicht: false, felder: [zahl('unterverteiler/gleichzeitigkeit', 'Faktor auf die Summe der Räume', '0 bis 1'), zahl('unterverteiler/mindestNennstrom', 'Kleinste Vorsicherung', 'A'), zahl('unterverteiler/mindestQuerschnitt', 'Kleinster Querschnitt', 'mm²'), zahl('unterverteiler/spannungsfallProzent', 'Höchster Spannungsfall der Zuleitung', '%')] },
  { k: 'schaltungen', titel: 'Schalter und Schaltgeräte', pflicht: false, felder: [zahl('schaltungen/nennstromSchalter', 'Höchststrom für Schalter', 'A'), zahl('schaltungen/nennstromRelais', 'Höchststrom für Schaltgeräte im Verteiler', 'A'), zahl('schaltungen/leistungDimmer', 'Höchste Leistung je Dimmer', 'W'),
    zahl('schaltungen/teRelais', 'Platz je Schaltgerät', 'TE'), zahl('schaltungen/teUhr', 'Platz Zeitschaltuhr', 'TE'), zahl('schaltungen/teVorrang', 'Platz Vorrangschaltung', 'TE'), zahl('schaltungen/teBusversorgung', 'Platz Bus-Spannungsversorgung', 'TE')] },
  { k: 'motoren', titel: 'Motoren', pflicht: false, felder: [zahl('motoren/anlaufSpannungsfallProzent', 'Höchster Spannungsfall beim Anlauf', '%'), ...['B', 'C', 'D'].map((k) => zahl('motoren/kennlinien/' + k, `Kennlinie ${k} hält beim Anlauf bis`, '× Nennstrom'))] },
  { k: 'hausanschluss', titel: 'Hausanschluss', pflicht: false, felder: [{ pfad: 'hausanschluss/nennstroeme', titel: 'Sicherungen im Hausanschlusskasten', art: 'liste', einheit: 'A' }, zahl('hausanschluss/gleichzeitigkeit', 'Gleichzeitigkeit ohne Angabe der Wohnungen', '0 bis 1'),
    { pfad: 'hausanschluss/gleichzeitigkeitWohnungen', titel: 'Gleichzeitigkeit nach Wohnungen', art: 'paare', kopf: ['ab Wohnungen', 'Faktor'] }, zahl('hausanschluss/warnungAbAnteil', 'Gelber Hinweis ab diesem Anteil der Sicherung', '0 bis 1'),
    zahl('hausanschluss/ueberlastToleranz', 'Darüber nur gelb bis zu diesem Anteil', '0 bis 1'), zahl('hausanschluss/spannungsfallProzent', 'Höchster Spannungsfall der Hauptleitung', '%')] },
  { k: 'kurzschluss', titel: 'Kurzschluss und Abschaltung', pflicht: false, felder: [zahl('kurzschluss/erwaermungsfaktor', 'Faktor für warme Leitungen'), ...['B', 'C', 'D'].map((k) => zahl('kurzschluss/ausloesefaktor/' + k, `Kennlinie ${k} löst sicher aus ab`, '× Nennstrom')), zahl('kurzschluss/ausloesefaktorSicherung', 'Schmelzsicherung löst sicher aus ab', '× Nennstrom'),
    zahl('kurzschluss/schaltvermoegenKa', 'Schaltvermögen der Leitungsschutzschalter', 'kA'), zahl('kurzschluss/materialbeiwert', 'Materialbeiwert k', 'A·√s/mm²'), { pfad: 'kurzschluss/durchlassenergie', titel: 'Durchlassenergie', art: 'paare', kopf: ['bis Nennstrom in A', 'Energie in A²s'] },
    zahl('kurzschluss/selektivFaktor', 'Selektiv ab Verhältnis der Nennströme'), zahl('kurzschluss/fiFehlerstrom', 'Bemessungsfehlerstrom des FI', 'A'), zahl('kurzschluss/beruehrspannung', 'Höchste Berührungsspannung', 'V')] },
  { k: 'pruefung', titel: 'Sollwerte im Prüfprotokoll', pflicht: false, hinweis: 'Ohne diesen Abschnitt lassen sich Messwerte nicht bewerten.', felder: [zahl('pruefung/schutzleiterOhm', 'Schutzleiterwiderstand höchstens', 'Ω'), zahl('pruefung/isolationMOhm', 'Isolationswiderstand mindestens', 'MΩ'), zahl('pruefung/fiAusloesezeitMs', 'FI löst aus in höchstens', 'ms'), zahl('pruefung/naechstePruefungJahre', 'Vorschlag für die nächste Prüfung nach', 'Jahren')] },
  { k: 'umgebung', titel: 'Bad, Außen und besondere Räume', pflicht: false, felder: [...Object.entries(RAUMARTEN).map(([k, t]) => ip('umgebung/ip/' + k, `Schutzart mindestens: ${t}`)), { pfad: 'umgebung/fi', titel: 'Raumarten, in denen jeder Stromkreis einen FI braucht', art: 'auswahl', wahl: RAUMARTEN },
    zahl('umgebung/bad/hoehe', 'Bad: Höhe der Bereiche', 'm'), zahl('umgebung/bad/breite', 'Bad: Breite von Bereich 2', 'm'), zahl('umgebung/bad/brause', 'Bad: Umkreis der Brause ohne Wanne', 'm'),
    ...['1', '2'].flatMap((n) => [ip('umgebung/bad/ip/' + n, `Bad: Schutzart in Bereich ${n}`), erlaubt('umgebung/bad/erlaubt/' + n, `Bad: mögliche Geräte in Bereich ${n}`)]),
    zahl('umgebung/becken/hoehe', 'Schwimmbecken: Höhe der Bereiche', 'm'), zahl('umgebung/becken/breite1', 'Schwimmbecken: Breite von Bereich 1', 'm'), zahl('umgebung/becken/breite2', 'Schwimmbecken: Breite von Bereich 2', 'm'),
    ...['0', '1', '2'].flatMap((n) => [ip('umgebung/becken/ip/' + n, `Schwimmbecken: Schutzart in Bereich ${n}`), erlaubt('umgebung/becken/erlaubt/' + n, `Schwimmbecken: mögliche Geräte in Bereich ${n}`)]),
    zahl('umgebung/sauna/abstand', 'Sauna: Umkreis des Ofens', 'm'), zahl('umgebung/sauna/hoehe', 'Sauna: Grenze zwischen unten und oben', 'm'), ...['1', '2', '3'].map((n) => erlaubt('umgebung/sauna/erlaubt/' + n, `Sauna: mögliche Geräte in Bereich ${n}`)),
    zahl('umgebung/erdtiefe', 'Mindesttiefe für Erdkabel', 'm')] },
  { k: 'schutz', titel: 'Überspannungs- und Brandschutz', pflicht: false, felder: [zahl('schutz/spdAbstand', 'Weiterer Überspannungsschutz ab Leitungslänge', 'm'), { pfad: 'schutz/afddNutzungen', titel: 'Räume mit Brandschutzschalter', art: 'auswahl', wahl: NUTZUNGEN }, zahl('schutz/teSpd1', 'Platz Überspannungsschutz Typ 1', 'TE'), zahl('schutz/teSpd2', 'Platz Überspannungsschutz Typ 2', 'TE'), zahl('schutz/teAfdd', 'Platz Brandschutzschalter', 'TE')] },
  { k: 'ausstattung', titel: 'Ausstattung und Barrierefreiheit', pflicht: false, hinweis: 'Anzahl für Stufe 1, 2 und 3. Leer heißt: wird nicht verglichen.', felder: [{ pfad: 'ausstattung/stufen', titel: 'Namen der Stufen', art: 'texte' },
    ...Object.entries(NUTZUNGEN).flatMap(([k, t]) => Object.entries(ANSCHLUESSE).map(([a, n]): Regelfeld => ({ pfad: `ausstattung/raeume/${k}/${a}`, titel: `${t}: ${n}`, art: 'reihe', frei: true }))),
    zahl('ausstattung/barrierefrei/von', 'Barrierefrei: Bedienhöhe von', 'm'), zahl('ausstattung/barrierefrei/bis', 'Barrierefrei: Bedienhöhe bis', 'm'), zahl('ausstattung/barrierefrei/ecke', 'Barrierefrei: Abstand zur Ecke', 'm')] },
  { k: 'kabel', titel: 'Rohre, Kanäle und Leitungsmaße', pflicht: false, hinweis: 'Fehlt ein Außendurchmesser, prüft die App die Füllung an dieser Stelle nicht.', felder: [zahl('kabel/fuellgrad/rohr', 'Füllgrad Rohr', '0 bis 1'), zahl('kabel/fuellgrad/kanal', 'Füllgrad Kanal', '0 bis 1'), zahl('kabel/fuellgrad/rinne', 'Füllgrad Rinne', '0 bis 1')] },
  { k: 'netz', titel: 'Datennetz und Rauchwarnmelder', pflicht: false, felder: [zahl('netz/datenLaenge', 'Datenleitung aus Kupfer höchstens', 'm'), { ...zahl('netz/cat8Laenge', 'Datenleitung Cat 8 höchstens', 'm'), frei: true }, ...(Object.keys(FASERN) as (keyof typeof FASERN)[]).map((k): Regelfeld => ({ ...zahl('netz/lwlLaenge/' + k, `Glasfaser ${FASERN[k]} höchstens`, 'm'), frei: true })), ...(Object.keys(FASERN) as (keyof typeof FASERN)[]).map((k): Regelfeld => ({ ...zahl('netz/lwlDaempfung/' + k, `Dämpfung ${FASERN[k]} höchstens`, 'dB/km'), frei: true })), { ...zahl('netz/steckerDaempfung', 'Dämpfung je Steckverbindung höchstens', 'dB'), frei: true }, zahl('netz/busLaenge', 'Buslinie höchstens', 'm'), { pfad: 'netz/rauchmelder', titel: 'Räume mit Rauchwarnmelder', art: 'auswahl', wahl: NUTZUNGEN }] },
  { k: 'energie', titel: 'Photovoltaik und Einspeisung', pflicht: false, felder: [zahl('energie/spannungsanhebungProzent', 'Höchste Spannungsanhebung', '%'), zahl('energie/schieflastVA', 'Höchste Schieflast', 'VA'), zahl('energie/pv/kalt', 'Kälteste Zelle', '°C'), zahl('energie/pv/warm', 'Wärmste Zelle', '°C'), zahl('energie/pv/spannungsfall', 'Höchster Spannungsfall der Gleichstromleitung', '%')] },
  { k: 'anmeldung', titel: 'Anmeldungen nach Gesetz', pflicht: false, hinweis: 'Diese Werte sind nicht erfunden. Bitte trotzdem mit der aktuellen Fassung vergleichen.', felder: [{ pfad: 'anmeldung/stand', titel: 'Zuletzt verglichen am', art: 'tag' }, zahl('anmeldung/ladenZustimmungKva', 'Zustimmung für Ladeeinrichtungen über', 'kVA'), zahl('anmeldung/steuerbarKw', 'Steuerbare Verbrauchseinrichtung über', 'kW'), zahl('anmeldung/registerMonate', 'Frist Marktstammdatenregister', 'Monate'),
    ...[['laden', 'Ladeeinrichtungen'], ['steuerbar', 'Steuerbarkeit'], ['register', 'Register']].map(([k, t]): Regelfeld => ({ pfad: 'anmeldung/quellen/' + k, titel: `Quelle ${t}`, art: 'text' }))] },
];
/** Erfasste Werte je Abschnitt; Pflichtabschnitte verteilen sich auf mehrere Schlüssel der Datei */
const schluessel = (a: Abschnitt) => (a.pflicht ? [...new Set(a.felder.map((f) => f.pfad.split('/')[0])), ...(a.k === 'belastbarkeit' ? ['querschnitte'] : [])] : [a.k]);
export const istDabei = (d: Regeldaten, a: Abschnitt) => a.pflicht || d[a.k] != null;

export const wertVon = (d: Regeldaten, pfad: string): unknown => pfad.split('/').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Regeldaten)[k] : undefined), d);
export function wertSetzen(d: Regeldaten, pfad: string, wert: unknown) {
  const k = pfad.split('/'), letzter = k.pop()!;
  let o = d;
  for (const x of k) o = (o[x] && typeof o[x] === 'object' ? o[x] : (o[x] = {})) as Regeldaten;
  if (wert === undefined) delete o[letzter]; else o[letzter] = wert;
}
/** Die Leitungen im Abschnitt „kabel“ hängen von den erfassten Querschnitten ab */
export function felderVon(d: Regeldaten, a: Abschnitt): Regelfeld[] {
  if (a.k !== 'kabel') return a.felder;
  const q = (Array.isArray(d.querschnitte) ? d.querschnitte : []).filter((x): x is number => typeof x === 'number'), feld = (k: string, t: string): Regelfeld => ({ pfad: 'kabel/durchmesser/' + k, titel: `Außendurchmesser ${t}`, art: 'zahl', einheit: 'mm', frei: true });
  return [...a.felder, ...[3, 4, 5, 7].flatMap((n) => q.filter((x) => n < 7 || x <= 2.5).map((x) => feld(`${n}x${x}`, `${n} × ${String(x).replace('.', ',')} mm²`))), ...Object.entries(DURCHMESSER).map(([k, t]) => feld(k, t))];
}

const alsZahl = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e9 ? v : null);
const alsText = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/[<>\u0000-\u001f]/g, ' ').trim().slice(0, n) : '');
const aufsteigend = (a: number | null, b: number | null) => (a ?? Infinity) - (b ?? Infinity) || 0;
function lesen(f: Regelfeld, v: unknown): unknown {
  const l = Array.isArray(v) ? v.slice(0, 60) : [];
  switch (f.art) {
    case 'zahl': return alsZahl(v);
    case 'ja': return v === true;
    case 'liste': return l.map(alsZahl).filter((x) => x != null).sort(aufsteigend);
    case 'paare': return l.map((x) => (Array.isArray(x) ? [alsZahl(x[0]), alsZahl(x[1])] : [null, null])).filter((x) => x[0] != null || x[1] != null).sort((a, b) => aufsteigend(a[0], b[0]));
    case 'ip': { const t = alsText(v, 2).toUpperCase(); return /^[0-6X][0-9X]$/.test(t) ? t : null; }
    case 'text': return alsText(v, 300) || null;
    case 'tag': return typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null;
    case 'auswahl': return Object.keys(f.wahl!).filter((k) => l.includes(k));
    case 'reihe': { const x = [0, 1, 2].map((i) => alsZahl(l[i])); return x.every((y) => y == null) ? null : x; }
    case 'texte': return [0, 1, 2].map((i) => alsText(l[i], 60));
    default: return null;
  }
}
/** Übernimmt nur bekannte Felder im richtigen Format. Was fehlt oder unlesbar ist, wird leer; geraten wird nichts. */
export function regelnBereinigen(x: unknown): Regeldaten {
  const roh = (x && typeof x === 'object' ? x : {}) as Regeldaten, d: Regeldaten = { platzhalter: false, quelle: alsText(roh.quelle, 500) };
  // Querschnitte und Belastbarkeit gehören zeilenweise zusammen, sonst rutschen Werte beim Sortieren
  const q = Array.isArray(roh.querschnitte) ? roh.querschnitte.slice(0, 30) : [];
  const zeilen = q.map((v, i) => [alsZahl(v), ...BELASTUNG.map(({ v: art, a }) => { const l = wertVon(roh, `strombelastbarkeit/${art}/${a}`); return Array.isArray(l) ? alsZahl(l[i]) : null; })]).filter((z) => z.some((y) => y != null)).sort((a, b) => aufsteigend(a[0], b[0]));
  d.querschnitte = zeilen.map((z) => z[0]);
  BELASTUNG.forEach(({ v, a, name }, i) => { wertSetzen(d, `strombelastbarkeit/${v}/name`, name); wertSetzen(d, `strombelastbarkeit/${v}/${a}`, zeilen.map((z) => z[i + 1])); });
  for (const a of ABSCHNITTE) {
    if (!istDabei(roh, a)) continue;
    if (!a.pflicht) d[a.k] = {};
    if (a.k === 'kabel') wertSetzen(d, 'kabel/durchmesser', {});
    if (a.k === 'ausstattung') wertSetzen(d, 'ausstattung/raeume', {});
    for (const f of felderVon(d, a)) {
      if (f.art === 'belastbarkeit') continue;
      const w = lesen(f, wertVon(roh, f.pfad));
      if (w != null || !f.frei) wertSetzen(d, f.pfad, w);
    }
  }
  return d;
}

const inhalt = (d: Regeldaten, a: Abschnitt) => JSON.stringify(kanonisch(schluessel(a).map((k) => d[k] ?? null)));
export const gleicherAbschnitt = (x: Regeldaten, y: Regeldaten, a: Abschnitt) => inhalt(x, a) === inhalt(y, a);
/** Bestätigungen gelten nur für das, was die Prüfperson gesehen hat: Änderungen heben sie auf */
export const bestaetigtBleibt = (alt: Regeldaten, neu: Regeldaten, geprueft: string[]) => ABSCHNITTE.filter((a) => geprueft.includes(a.k) && istDabei(neu, a) && gleicherAbschnitt(alt, neu, a)).map((a) => a.k);
/** Felder, die noch genauso dastehen wie in der mitgelieferten Datei */
export const wieVorlage = (d: Regeldaten, vorlage: Regeldaten, a: Abschnitt) => felderVon(d, a).filter((f) => {
  const w = wertVon(d, f.pfad);
  return w != null && JSON.stringify(kanonisch(w)) === JSON.stringify(kanonisch(wertVon(vorlage, f.pfad))) && (f.art !== 'belastbarkeit' || JSON.stringify(d.querschnitte) === JSON.stringify(vorlage.querschnitte));
});

const hatLuecke = (v: unknown): boolean => v == null || v === '' || (Array.isArray(v) && v.some(hatLuecke));
export const feldFehlt = (d: Regeldaten, f: Regelfeld) => {
  const w = wertVon(d, f.pfad);
  if (f.frei && w == null) return false;
  if (f.art === 'belastbarkeit') return !(d.querschnitte as unknown[]).length || hatLuecke(d.querschnitte) || BELASTUNG.some(({ v, a }) => hatLuecke(wertVon(d, `strombelastbarkeit/${v}/${a}`)));
  return hatLuecke(w) || ((f.art === 'liste' || f.art === 'paare') && !(w as unknown[]).length);
};
/** Was vor der Freigabe noch zu tun ist. Leer heißt: Die Fassung lässt sich freigeben. */
export function regelLuecken(d: Regeldaten, geprueft: string[]): string[] {
  const l: string[] = [];
  if (!d.quelle) l.push('Herkunft der Werte eintragen');
  for (const a of ABSCHNITTE) {
    if (!istDabei(d, a)) continue;
    const leer = felderVon(d, a).filter((f) => feldFehlt(d, f));
    if (leer.length) l.push(`${a.titel}: Es fehlt ${leer.slice(0, 3).map((f) => f.titel).join('; ')}${leer.length > 3 ? ` und ${leer.length - 3} weitere` : ''}`);
    else if (!geprueft.includes(a.k)) l.push(`${a.titel}: noch nicht bestätigt`);
  }
  // Erst wenn alles ausgefüllt ist, sagt die Prüfung etwas Brauchbares
  if (d.quelle && !l.some((x) => x.includes('Es fehlt'))) try { regelnPruefen(d); } catch (e) { l.push((e as Error).message.replace(/^Regeldatei: /, '').replace(/^([a-zA-Z0-9.]+)/, (p) => ABSCHNITTE.flatMap((a) => felderVon(d, a)).find((f) => f.pfad.replaceAll('/', '.') === p)?.titel ?? p)); }
  return l;
}
