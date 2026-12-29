/**
 * Dimensionierung eines Stromkreises: Überlastschutz (Ib ≤ In ≤ Iz) und
 * Spannungsfall. Reine Funktionen ohne Bezug zur Oberfläche.
 */
import type { Verlegeart } from '../modell/typen';
import { faktor, type Regeln } from './regeln';

export type Stufe = 'ok' | 'pruefen' | 'unzulaessig';
export interface Meldung { stufe: Stufe; text: string }

export interface Verbraucher {
  name: string;
  art: 'socket' | 'lamp' | 'big' | 'switch';
  /** Leistung in W; fehlt sie, gilt die Annahme der Regeldatei */
  p?: number;
  ph?: 1 | 2 | 3;
  cos?: number;
  /** Faktor aus der Höchstlast des Raums, sonst 1 */
  f?: number;
  /** Hängt an einer Steckdose */
  steck?: boolean;
}

export interface Teilstueck {
  id: number;
  /** Index des speisenden Teilstücks, null direkt am Verteiler. Speisende stehen immer davor. */
  vor: number | null;
  /** Länge in m, null wenn kein Weg gefunden wurde */
  l: number | null;
  /** Gerät am Ende */
  last: Verbraucher;
  /** Der Strom dieses Geräts läuft erst über einen Schalter abseits des direkten Wegs */
  umweg?: { l: number; ueber: number[] };
}

export interface Bedingungen {
  verlegeart: Verlegeart;
  temp: number;
  haeufung: number;
  gleich: number;
  /** Ein Stück liegt im Erdreich */
  erde?: boolean;
  /** Feste Vorgaben, sonst wählt die App */
  A?: number;
  In?: number;
}

export interface TeilErgebnis {
  id: number;
  stufe: Stufe;
  meldungen: Meldung[];
  /** Betriebsstrom in diesem Teilstück in A */
  strom: number;
  /** Spannungsfall ab Verteiler bis zum Ende in %, null bei unbekannter Länge */
  du: number | null;
}

export interface KreisErgebnis {
  stufe: Stufe;
  meldungen: Meldung[];
  Ib: number;
  In: number;
  Iz: number;
  A: number;
  duMax: number;
  dreiphasig: boolean;
  /** Liegt auf zwei Außenleitern, zum Beispiel ein Herd */
  zweiphasig?: true;
  teile: TeilErgebnis[];
}

const RANG: Record<Stufe, number> = { ok: 0, pruefen: 1, unzulaessig: 2 };
export const schlimmste = (s: Stufe[]): Stufe => s.reduce((a, b) => (RANG[b] > RANG[a] ? b : a), 'ok');
/** Rundungsfehler sollen keinen Grenzfall kippen */
export const passt = (a: number, b: number) => a <= b + 1e-9;
export const zahlText = (v: number, n = 1) => v.toFixed(n).replace('.', ',');
const z = zahlText;
type Melden = (stufe: Stufe, text: string) => void;

export function leistung(v: Verbraucher, r: Regeln) {
  return v.art === 'switch' ? 0 : (v.p ?? r.annahmeLeistung[v.art]) * (v.f ?? 1);
}

/** Betriebsstrom eines Verbrauchers in A */
export function strom(v: Verbraucher, r: Regeln) {
  const p = leistung(v, r), cos = v.cos ?? 1;
  // Zweiphasig: je Außenleiter die halbe Leistung gegen den Neutralleiter
  return v.ph === 3 ? p / (Math.sqrt(3) * r.spannung.dreiphasig * cos) : v.ph === 2 ? p / (2 * r.spannung.einphasig * cos) : p / (r.spannung.einphasig * cos);
}

/**
 * Spannungsfall in % für einen Querschnitt von 1 mm².
 * Einphasig und vorsichtig auch zweiphasig ΔU = 2·I·l·cosφ/(κ·A), dreiphasig ΔU = √3·I·l·cosφ/(κ·A).
 */
export function spannungsfall(v: Verbraucher, l: number, r: Regeln) {
  const [k, u] = v.ph === 3 ? [Math.sqrt(3), r.spannung.dreiphasig] : [2, r.spannung.einphasig];
  return ((k * strom(v, r) * l * (v.cos ?? 1)) / (r.leitfaehigkeit * u)) * 100;
}

/** Belastbarkeit Iz je Querschnitt unter den gegebenen Bedingungen */
export function belastbarkeit(b: Bedingungen, dreiphasig: boolean, r: Regeln, melde: Melden) {
  const fT = faktor(r.temperatur, b.temp), fH = faktor(r.haeufung, b.haeufung);
  if (fT == null) melde('unzulaessig', `Für ${z(b.temp, 0)} °C enthält die Regeldatei keinen Wert.`);
  if (fH == null) melde('unzulaessig', `Für ${b.haeufung} gehäufte Stromkreise enthält die Regeldatei keinen Wert.`);
  const adern = dreiphasig ? 'dreiAdern' : 'zweiAdern', erde = r.strombelastbarkeit.D, spalten = [r.strombelastbarkeit[b.verlegeart][adern], ...(b.erde && erde ? [erde[adern]] : [])];
  if (b.erde && !erde) melde('pruefen', 'Ein Stück liegt im Erdreich, dafür enthält die Regeldatei keine Belastbarkeit.');
  // Der ungünstigste Abschnitt bestimmt die ganze Leitung
  return (A: number) => Math.min(...spalten.map((s) => s[r.querschnitte.indexOf(A)] ?? 0)) * (fT ?? 0) * (fH ?? 0);
}

/** Überlastschutz Ib ≤ In ≤ Iz */
export function schutzMeldungen({ Ib, In, Iz, A }: { Ib: number; In: number; Iz: number; A: number }, r: Regeln, melde: Melden) {
  if (!r.nennstroeme.includes(In)) melde('unzulaessig', `Eine Sicherung mit ${z(In, 0)} A steht nicht in der Regeldatei.`);
  if (!r.querschnitte.includes(A)) melde('unzulaessig', `Der Querschnitt ${z(A)} mm² steht nicht in der Regeldatei.`);
  if (!passt(Ib, In)) melde('unzulaessig', `Betriebsstrom ${z(Ib)} A ist größer als die Sicherung mit ${z(In, 0)} A.`);
  if (!passt(In, Iz)) melde('unzulaessig', `Die Leitung verträgt nur ${z(Iz)} A, die Sicherung lässt ${z(In, 0)} A zu.`);
  if (passt(Ib, In) && passt(In, Iz)) melde('ok', `Überlastschutz: ${z(Ib)} A ≤ ${z(In, 0)} A ≤ ${z(Iz)} A`);
}

/** `vor`: Spannungsfall in %, der bis zum Verteiler schon entstanden ist; null, wenn unbekannt */
export function kreisBerechnen(teile: Teilstueck[], b: Bedingungen, r: Regeln, vor: number | null = 0): KreisErgebnis {
  const meldungen: Meldung[] = [], melde = (stufe: Stufe, text: string) => void meldungen.push({ stufe, text });
  const lasten = teile.map((t) => t.last), dreiphasig = lasten.some((v) => v.ph === 3 && leistung(v, r) > 0), zweiphasig = !dreiphasig && lasten.some((v) => v.ph === 2 && leistung(v, r) > 0);

  // Ströme und Spannungsfall je Teilstück: jedes trägt alles, was dahinter hängt
  const I = teile.map(() => 0), du1 = teile.map(() => 0);
  let laengeFehlt = false;
  teile.forEach((t, i) => {
    for (let j: number | null = i; j != null; j = teile[j].vor) {
      I[j] += strom(t.last, r) * b.gleich;
      du1[j] += spannungsfall(t.last, teile[j].l ?? 0, r) * b.gleich;
    }
    if (t.umweg) {
      du1[i] += spannungsfall(t.last, t.umweg.l, r) * b.gleich;
      for (const j of t.umweg.ueber) I[j] += strom(t.last, r) * b.gleich;
    }
  });
  const unbekannt = teile.map(() => false);
  teile.forEach((t, i) => {
    if (t.l == null) laengeFehlt = true;
    unbekannt[i] = vor == null || t.l == null || (t.vor != null && unbekannt[t.vor]);
    if (t.vor != null) du1[i] += du1[t.vor];
  });
  const duMax1 = Math.max(0, ...du1);
  /** Einphasige Verbraucher rechnen vorsichtig alle auf demselben Außenleiter */
  const Ib = lasten.reduce((s, v) => s + strom(v, r), 0) * b.gleich;

  // Belastbarkeit
  const izVon = belastbarkeit(b, dreiphasig || zweiphasig, r, melde), grenze = r.spannungsfall.grenzeProzent, duVor = vor ?? 0;

  // Sicherung und Querschnitt: Vorgabe des Nutzers oder kleinster passender Wert
  const mindest = r.mindestNennstrom[lasten.some((v) => v.art === 'socket' || v.steck) ? 'mitSteckdose' : 'sonst'];
  const groesste = r.nennstroeme[r.nennstroeme.length - 1];
  let In = b.In ?? r.nennstroeme.find((n) => passt(Math.max(Ib, mindest), n)) ?? groesste;
  if (b.In == null && b.A != null && !passt(In, izVon(b.A))) {
    // Fester Querschnitt: lieber eine kleinere Sicherung als eine unzulässige
    In = r.nennstroeme.filter((n) => passt(Ib, n) && passt(n, izVon(b.A!))).pop() ?? In;
  }
  const A = b.A ?? r.querschnitte.find((q) => passt(In, izVon(q)) && passt(duVor + duMax1 / q, grenze)) ?? r.querschnitte[r.querschnitte.length - 1];
  const Iz = izVon(A), duMax = duVor + duMax1 / A;

  // Meldungen zum ganzen Stromkreis
  if (!lasten.some((v) => leistung(v, r) > 0)) melde('pruefen', 'An diesem Stromkreis hängt noch kein Verbraucher.');
  for (const v of lasten) {
    if (v.art === 'big' && v.p == null) melde('pruefen', `Leistung von „${v.name}“ fehlt, gerechnet mit ${z(leistung(v, r), 0)} W.`);
  }
  if (new Set(lasten.filter((v) => leistung(v, r) > 0).map((v) => v.ph ?? 1)).size > 1) {
    melde('pruefen', 'Ein- und mehrphasige Verbraucher gemischt: gerechnet, als lägen alle auf demselben Außenleiter.');
  }
  schutzMeldungen({ Ib, In, Iz, A }, r, melde);
  if (vor == null) melde('pruefen', 'Die Zuleitung zum Unterverteiler hat keinen Weg, ihr Spannungsfall fehlt in der Rechnung.');
  if (laengeFehlt) melde('pruefen', 'Mindestens eine Leitung hat keinen Weg, ihr Spannungsfall fehlt in der Rechnung.');

  const duMeldung = (du: number): Meldung => {
    const text = `Spannungsfall ${z(du, 2)} % von höchstens ${z(grenze)} %${duVor ? `, davon ${z(duVor, 2)} % in der Zuleitung` : ''}`;
    if (!passt(du, grenze)) return { stufe: 'unzulaessig', text: text + ': zu hoch' };
    if (du > grenze * r.spannungsfall.warnungAbAnteil) return { stufe: 'pruefen', text: text + ': nahe an der Grenze' };
    return { stufe: 'ok', text };
  };

  const kreisweit = [...meldungen];
  meldungen.push(duMeldung(duMax));
  return {
    stufe: schlimmste(meldungen.map((m) => m.stufe)), meldungen, Ib, In, Iz, A, duMax, dreiphasig, ...(zweiphasig ? { zweiphasig } : {}),
    teile: teile.map((t, i) => {
      const eigene: Meldung = unbekannt[i]
        ? { stufe: 'pruefen', text: 'Länge unbekannt, Spannungsfall nicht berechenbar.' }
        : duMeldung(duVor + du1[i] / A);
      const alle = [...kreisweit, eigene];
      return { id: t.id, stufe: schlimmste(alle.map((m) => m.stufe)), meldungen: alle, strom: I[i], du: unbekannt[i] ? null : duVor + du1[i] / A };
    }),
  };
}
