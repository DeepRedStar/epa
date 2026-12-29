/** Dimensionierung der Zuleitung zu einem Unterverteiler samt Vorsicherung. Immer dreiphasig, fünfadrig. */
import type { Regeln } from './regeln';
import { belastbarkeit, passt, schlimmste, schutzMeldungen, zahlText as z, type Bedingungen, type KreisErgebnis, type Meldung, type Stufe } from './stromkreis';

type Leiterstroeme = [number, number, number];

/** Strom im Neutralleiter bei ungleich belasteten Außenleitern, cos φ vereinfacht überall gleich */
export const neutralleiter = ([a, b, c]: Leiterstroeme) => Math.sqrt(Math.max(0, a * a + b * b + c * c - a * b - b * c - c * a));

export interface ZuleitungEingabe {
  id: number;
  /** Länge in m, null ohne Weg */
  l: number | null;
  /** Summe der Raum-Höchstlasten je Außenleiter als Strom, ohne Gleichzeitigkeit */
  strom: Leiterstroeme;
  /** Größte Sicherung im Unterverteiler, 0 ohne Stromkreis */
  groessteSicherung: number;
}

export function zuleitungBerechnen(e: ZuleitungEingabe, b: Bedingungen, r: Regeln): KreisErgebnis {
  const meldungen: Meldung[] = [], melde = (stufe: Stufe, text: string) => void meldungen.push({ stufe, text });
  const u = r.unterverteiler, strom = e.strom.map((i) => i * b.gleich) as Leiterstroeme, Ib = Math.max(...strom);
  const izVon = belastbarkeit(b, true, r, melde);
  /**
   * Spannungsfall in % für 1 mm²: Außenleiter und Neutralleiter tragen dazu bei. Bei gleicher Last ist der
   * Neutralleiter stromlos (√3·I·l/(κ·A·400 V)), bei Last auf nur einem Außenleiter gilt Hin- und Rückweg.
   */
  const du1 = (((Ib + neutralleiter(strom)) * (e.l ?? 0)) / (r.leitfaehigkeit * r.spannung.einphasig)) * 100;
  const grenze = r.spannungsfall.grenzeProzent, anteil = Math.min(u?.spannungsfallProzent ?? grenze, grenze);

  const taugt = (n: number) => passt(Math.max(Ib, u?.mindestNennstrom ?? 0), n) && n > e.groessteSicherung;
  // Möglichst gleich so groß, dass bei einem Fehler nur die Sicherung am Stromkreis auslöst
  const selektiv = (n: number) => taugt(n) && passt(e.groessteSicherung * (r.kurzschluss?.selektivFaktor ?? 1), n);
  let In = b.In ?? r.nennstroeme.find(selektiv) ?? r.nennstroeme.find(taugt) ?? r.nennstroeme[r.nennstroeme.length - 1];
  if (b.In == null && b.A != null && !passt(In, izVon(b.A))) In = r.nennstroeme.filter((n) => passt(Ib, n) && passt(n, izVon(b.A!))).pop() ?? In;
  const A = b.A ?? r.querschnitte.find((q) => q >= (u?.mindestQuerschnitt ?? 0) && passt(In, izVon(q)) && passt(du1 / q, anteil)) ?? r.querschnitte[r.querschnitte.length - 1];
  const Iz = izVon(A), du = du1 / A;

  if (!u) melde('pruefen', 'Die Regeldatei enthält keine Werte für Unterverteiler. Gerechnet ohne Mindestwerte und ohne Abzug für Gleichzeitigkeit.');
  if (!e.groessteSicherung) melde('pruefen', 'Am Unterverteiler hängt noch kein Stromkreis.');
  schutzMeldungen({ Ib, In, Iz, A }, r, melde);
  if (u && A < u.mindestQuerschnitt) melde('unzulaessig', `Für Zuleitungen sind mindestens ${z(u.mindestQuerschnitt)} mm² vorgesehen.`);
  if (u && In < u.mindestNennstrom) melde('pruefen', `Für Vorsicherungen sind mindestens ${z(u.mindestNennstrom, 0)} A vorgesehen.`);
  if (e.groessteSicherung && In <= e.groessteSicherung) {
    melde('pruefen', `Die Vorsicherung mit ${z(In, 0)} A ist nicht größer als die größte Sicherung im Unterverteiler mit ${z(e.groessteSicherung, 0)} A.`);
  }
  if (e.l == null) melde('pruefen', 'Die Zuleitung hat keinen Weg, ihr Spannungsfall fehlt in der Rechnung.');
  else if (!passt(du, grenze)) melde('unzulaessig', `Spannungsfall der Zuleitung ${z(du, 2)} % von höchstens ${z(grenze)} %: zu hoch`);
  else melde(passt(du, anteil) ? 'ok' : 'pruefen', `Spannungsfall der Zuleitung ${z(du, 2)} %, vorgesehen sind höchstens ${z(anteil)} %`);

  const stufe = schlimmste(meldungen.map((m) => m.stufe));
  return { stufe, meldungen, Ib, In, Iz, A, duMax: du, dreiphasig: true, teile: [{ id: e.id, stufe, meldungen, strom: Ib, du: e.l == null ? null : du }] };
}
