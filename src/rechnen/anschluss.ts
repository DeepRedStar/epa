/**
 * Hausanschluss: Leistungsbilanz je Außenleiter und die Prüfungen, die eine bekannte Einspeisung brauchen:
 * Abschaltung im Fehlerfall, Kurzschlussfestigkeit und Selektivität. Reine Funktionen ohne Oberfläche.
 */
import type { Hausanschluss, Kennlinie } from '../modell/typen';
import type { Regeln } from './regeln';
import { belastbarkeit, passt, schlimmste, zahlText as z, type Meldung, type Stufe } from './stromkreis';
import { neutralleiter } from './zuleitung';

export type Leiterstroeme = [number, number, number];

export interface AnschlussPruefung {
  /** Bedarf je Außenleiter in A, die Gleichzeitigkeit eingerechnet; einphasig steht alles in L1 */
  bedarf: Leiterstroeme;
  gleich: number;
  /** Darin enthaltene Dauerläufer je Außenleiter in A */
  dauer: Leiterstroeme;
  /** Kleinste Absicherung vor dem Hauptverteiler in A */
  grenze?: number;
  /** Freie Reserve auf dem am stärksten belasteten Außenleiter in A */
  reserve?: number;
  /** Belastbarkeit der Hauptleitung in A und ihr Spannungsfall in % */
  Iz?: number;
  du?: number;
  /** Schleifenimpedanz in Ω und höchster Kurzschlussstrom in kA am Hauptverteiler */
  Zs?: number;
  Ik?: number;
  stufe: Stufe;
  meldungen: Meldung[];
}

/** Hin- und Rückleiter in Ω, mit warmem Leiter gerechnet */
export const schleife = (l: number, A: number, r: Regeln) => ((2 * l) / (r.leitfaehigkeit * A)) * (r.kurzschluss?.erwaermungsfaktor ?? 1);
const A0 = (v: number) => z(v).replace(',0', '');

/** Vorschlag für die Gleichzeitigkeit der ganzen Anlage nach Anzahl der Wohnungen */
export function gleichVorschlag(wohnungen: number | undefined, r: Regeln) {
  const h = r.hausanschluss;
  return h?.gleichzeitigkeitWohnungen?.filter(([ab]) => ab <= (wohnungen ?? 1)).at(-1)?.[1] ?? h?.gleichzeitigkeit ?? 1;
}

export interface AnschlussEingabe {
  /** Strom je Außenleiter ohne Gleichzeitigkeit */
  strom: Leiterstroeme;
  /** Davon Geräte, die lange mit voller Leistung laufen: zählen ohne Abzug */
  dauer?: Leiterstroeme;
  /** Dreiphasige Geräte oder Unterverteiler vorhanden */
  dreiphasig: boolean;
  /** Größte Sicherung im Hauptverteiler in A */
  groessteSicherung: number;
}

export function anschlussPruefen(a: Hausanschluss, e: AnschlussEingabe, r: Regeln): AnschlussPruefung {
  const meldungen: Meldung[] = [], melde = (stufe: Stufe, text: string) => void meldungen.push({ stufe, text });
  const h = r.hausanschluss, ks = r.kurzschluss, einphasig = a.ph === 1, gleich = a.gleich ?? gleichVorschlag(a.wohnungen, r), dauer = e.dauer ?? [0, 0, 0];
  const voll = e.strom.map((i, L) => (i - dauer[L]) * gleich + dauer[L]) as Leiterstroeme, bedarf: Leiterstroeme = einphasig ? [voll[0] + voll[1] + voll[2], 0, 0] : voll, max = Math.max(...bedarf);
  if (!h) melde('pruefen', 'Die Regeldatei enthält keine Werte für den Hausanschluss. Gerechnet ohne Abzug für Gleichzeitigkeit.');
  if (einphasig && e.dreiphasig) melde('unzulaessig', 'Der Anschluss ist einphasig, geplant sind aber mehrphasige Geräte oder Unterverteiler.');

  // Leistungsbilanz
  const sicherungen = [a.In, a.sls].filter((x): x is number => x != null), grenze = sicherungen.length ? Math.min(...sicherungen) : undefined;
  if (a.In == null) melde('pruefen', 'Absicherung im Hausanschlusskasten fehlt.');
  if (grenze != null) {
    const text = `Bedarf ${z(max)} A von ${A0(grenze)} A`;
    const spielraum = h?.ueberlastToleranz ?? 0;
    if (!passt(max, grenze) && passt(max, grenze * (1 + spielraum))) melde('pruefen', `${text}: knapp darüber. Die Sicherung löst bei leichter Überlast erst nach längerer Zeit aus, auf Dauer reicht der Anschluss aber nicht. Bitte die Schätzung prüfen.`);
    else if (!passt(max, grenze)) melde('unzulaessig', `${text}: Der Anschluss reicht nicht. Möglich sind Lastmanagement, Lasten umverteilen oder den Anschluss erhöhen lassen. Das entscheidet die Elektrofachkraft mit dem Netzbetreiber.`);
    else melde(h && max > grenze * h.warnungAbAnteil ? 'pruefen' : 'ok', `${text}, frei bleiben ${z(grenze - max)} A`);
  }

  // Hauptleitung
  let Iz: number | undefined, du: number | undefined;
  if (a.l == null || a.A == null) melde('pruefen', 'Länge oder Querschnitt der Hauptleitung fehlt.');
  else {
    Iz = belastbarkeit({ verlegeart: a.verlegeart ?? 'C', temp: 30, haeufung: 1, gleich: 1 }, !einphasig, r, melde)(a.A);
    // Bei einem dreiphasigen Anschluss tragen Außenleiter und Neutralleiter zum Spannungsfall bei
    du = (((max + (einphasig ? max : neutralleiter(bedarf))) * a.l) / (r.leitfaehigkeit * a.A * r.spannung.einphasig)) * 100;
    if (!Iz) melde('unzulaessig', `Der Querschnitt ${A0(a.A)} mm² steht nicht in der Regeldatei.`);
    else if (a.In != null) melde(passt(a.In, Iz) ? 'ok' : 'unzulaessig', `Hauptleitung verträgt ${z(Iz)} A, die Sicherung im Hausanschlusskasten lässt ${A0(a.In)} A zu`);
    if (h) melde(passt(du, h.spannungsfallProzent) ? 'ok' : 'unzulaessig', `Spannungsfall der Hauptleitung ${z(du, 2)} % von höchstens ${z(h.spannungsfallProzent)} %`);
  }

  // Fehlerfall
  let Zs: number | undefined, Ik: number | undefined;
  if (!ks) melde('pruefen', 'Die Regeldatei enthält keine Werte für den Kurzschluss. Abschaltung, Kurzschlussschutz und Selektivität sind nicht geprüft.');
  if (!a.netz) melde('pruefen', 'Netzform fehlt.');
  if (a.netz === 'IT') melde('pruefen', 'Für IT-Netze prüft die App die Abschaltung nicht.');
  if (a.netz === 'TN-C-S' && !a.pen) melde('pruefen', 'Es fehlt, wo der PEN-Leiter aufgeteilt wird.');
  if (a.Zs == null) melde('pruefen', 'Schleifenimpedanz am Hausanschluss fehlt. Die Abschaltung der Stromkreise ist nicht geprüft.');
  else if (a.l != null && a.A != null) Zs = a.Zs + schleife(a.l, a.A, r);
  if (a.netz === 'TT' && ks) {
    const U = a.RA == null ? null : a.RA * ks.fiFehlerstrom;
    if (U == null) melde('pruefen', 'Erdungswiderstand der Anlage fehlt.');
    else melde(passt(U, ks.beruehrspannung) ? 'ok' : 'unzulaessig', `Berührungsspannung im Fehlerfall ${z(U)} V von höchstens ${A0(ks.beruehrspannung)} V, mit FI ${A0(ks.fiFehlerstrom * 1000)} mA`);
  }
  if (a.Ik == null) melde('pruefen', 'Höchster Kurzschlussstrom am Hausanschluss fehlt. Das Schaltvermögen ist nicht geprüft.');
  else if (ks && a.l != null && a.A != null) {
    // Kalter Leiter und dreipoliger Kurzschluss: der ungünstigste Fall für die Schutzgeräte. Einphasig zählt der Rückleiter mit.
    Ik = r.spannung.einphasig / (r.spannung.einphasig / (a.Ik * 1000) + ((einphasig ? 2 : 1) * a.l) / (r.leitfaehigkeit * a.A)) / 1000;
    melde(passt(Ik, ks.schaltvermoegenKa) ? 'ok' : 'unzulaessig', `Kurzschlussstrom am Hauptverteiler bis ${z(Ik)} kA, die Sicherungen schalten ${A0(ks.schaltvermoegenKa)} kA`);
  }
  if (a.In != null && a.sls != null) selektiv('Sicherung im Hausanschlusskasten', a.In, 'Schutz vor dem Zähler', a.sls, r, melde);
  if (grenze != null && e.groessteSicherung) selektiv(a.sls != null && a.sls === grenze ? 'Schutz vor dem Zähler' : 'Sicherung im Hausanschlusskasten', grenze, 'größte Sicherung im Hauptverteiler', e.groessteSicherung, r, melde);
  return {
    bedarf, gleich, dauer: einphasig ? [dauer[0] + dauer[1] + dauer[2], 0, 0] : dauer, ...(grenze == null ? {} : { grenze, reserve: grenze - max }), ...(Iz == null ? {} : { Iz, du }), ...(Zs == null ? {} : { Zs }), ...(Ik == null ? {} : { Ik }),
    meldungen, stufe: schlimmste(meldungen.map((m) => m.stufe)),
  };
}

/** Vereinfacht nur über die Nennströme; Kennlinien der Hersteller können etwas anderes ergeben */
export function selektiv(vorne: string, a: number, hinten: string, b: number, r: Regeln, melde: (s: Stufe, t: string) => void) {
  const f = r.kurzschluss?.selektivFaktor;
  if (f == null) return;
  const text = `${vorne} ${A0(a)} A vor ${hinten} ${A0(b)} A`;
  if (passt(b * f, a)) melde('ok', `Selektivität: ${text}`);
  else melde('pruefen', `Selektivität fraglich: ${text}. Vorgesehen ist mindestens das ${A0(f)}-Fache.`);
}

export interface Fehlerfall {
  /** Schleifenimpedanz am Ende in Ω */
  Zs: number;
  /** Kleinster Kurzschlussstrom und nötiger Strom für die sofortige Abschaltung in A */
  Ik: number;
  Ia: number;
}
export interface FehlerEingabe {
  In: number; A: number;
  kennlinie?: Kennlinie;
  /** Zuleitungen sichern Schmelzsicherungen ab, keine Leitungsschutzschalter */
  zuleitung: boolean;
  /** Strecke bis zum entferntesten Punkt in m, null ohne Weg */
  l: number | null;
  /** Schleifenimpedanz am speisenden Verteiler */
  vor?: number;
  fi: boolean;
  netz: Hausanschluss['netz'];
}

/** Abschaltung und Erwärmung im Kurzschluss für einen Stromkreis */
export function fehlerfallPruefen(e: FehlerEingabe, r: Regeln): { fall?: Fehlerfall; meldungen: Meldung[] } {
  const ks = r.kurzschluss, meldungen: Meldung[] = [], melde = (stufe: Stufe, text: string) => void meldungen.push({ stufe, text });
  if (!ks) return { meldungen };
  const energie = ks.durchlassenergie.find((x) => e.In <= x[0])?.[1], haelt = (ks.materialbeiwert * e.A) ** 2;
  if (energie == null) melde('pruefen', `Für eine Sicherung mit ${A0(e.In)} A enthält die Regeldatei keine Durchlassenergie.`);
  else melde(passt(energie, haelt) ? 'ok' : 'unzulaessig', passt(energie, haelt) ? 'Kurzschlussschutz: Die Leitung hält, bis die Sicherung abschaltet' : `Kurzschlussschutz: ${A0(e.A)} mm² sind für die Sicherung mit ${A0(e.In)} A zu wenig.`);
  if (e.netz === 'TT' && !e.fi && !e.zuleitung) melde('unzulaessig', 'Im TT-Netz braucht dieser Stromkreis einen FI.');
  if (e.vor == null || e.netz === 'IT') return { meldungen };
  if (e.l == null) { melde('pruefen', 'Abschaltung nicht berechenbar, die Länge fehlt.'); return { meldungen }; }
  const Zs = e.vor + schleife(e.l, e.A, r), Ik = r.spannung.einphasig / Zs, art = e.kennlinie ?? 'B';
  const Ia = e.In * (e.zuleitung ? ks.ausloesefaktorSicherung : ks.ausloesefaktor[art]);
  const text = `${z(Ik, 0)} A Kurzschlussstrom am Ende, nötig sind ${z(Ia, 0)} A${e.zuleitung ? '' : ` bei Kennlinie ${art}${e.kennlinie ? '' : ' (angenommen)'}`}`;
  if (passt(Ia, Ik)) melde('ok', `Abschaltung: ${text}`);
  else melde(e.fi ? 'pruefen' : 'unzulaessig', `Abschaltung: ${text}. ${e.fi ? 'Bei einem Körperschluss löst nur der FI aus, bei einem Kurzschluss die Sicherung zu spät.' : 'Die Sicherung löst nicht sofort aus.'} Es hilft ein größerer Querschnitt oder eine kleinere Sicherung.`);
  return { fall: { Zs, Ik, Ia }, meldungen };
}
