/** Gleichstromseite der Photovoltaik und Betrieb bei Netzausfall. Alle Gerätewerte stammen aus Datenblättern. */
import type { Energie } from '../modell/typen';
import type { Regeln } from './regeln';
import { zahlText as z, type Meldung } from './stromkreis';

export const PV_FELDER = { module: 'Module je String', uoc: 'Leerlaufspannung je Modul in V', ump: 'Betriebsspannung je Modul in V', isc: 'Kurzschlussstrom in A', imp: 'Betriebsstrom in A', tk: 'Spannung sinkt je °C um %', umax: 'Höchste Eingangsspannung in V', umin: 'MPP-Spannung ab V', iein: 'Höchster Kurzschlussstrom je Eingang in A', dcq: 'Querschnitt Gleichstromleitung in mm²' } as const;
export type PvFeld = keyof typeof PV_FELDER;

export interface PvRechnung { kalt?: number; warm?: number; du?: number; fehlt: string[]; meldungen: Meldung[] }
/** null, solange zur Gleichstromseite nichts eingetragen ist */
export function pvRechnen(e: Energie, r: Regeln): PvRechnung | null {
  if (e.art !== 'pv' || !(Object.keys(PV_FELDER) as PvFeld[]).some((k) => e[k] != null)) return null;
  const l: Meldung[] = [], fehlt = new Set<string>(), t = r.energie?.pv, da = (...k: PvFeld[]) => k.map((x) => { if (e[x] == null) fehlt.add(PV_FELDER[x]); return e[x]; }).every((x) => x != null), x: PvRechnung = { fehlt: [], meldungen: l };
  if (!t) return { ...x, meldungen: [{ stufe: 'pruefen', text: 'Die Regeldatei enthält keine Temperaturen für die Photovoltaik. Die Gleichstromseite ist nicht geprüft.' }] };
  // Datenblätter gelten bei 25 °C
  const bei = (u: number, grad: number) => e.module! * u * (1 - (e.tk! / 100) * (grad - 25));
  if (da('module', 'uoc', 'tk', 'umax')) {
    x.kalt = bei(e.uoc!, t.kalt);
    l.push({ stufe: x.kalt <= e.umax! ? 'ok' : 'unzulaessig', text: `String bei ${z(t.kalt, 0)} °C: ${z(x.kalt, 0)} V von höchstens ${z(e.umax!, 0)} V am Wechselrichter` });
  }
  if (da('module', 'ump', 'tk', 'umin')) {
    x.warm = bei(e.ump!, t.warm);
    l.push({ stufe: x.warm >= e.umin! ? 'ok' : 'pruefen', text: `String bei ${z(t.warm, 0)} °C: ${z(x.warm, 0)} V, der Wechselrichter arbeitet ab ${z(e.umin!, 0)} V${x.warm >= e.umin! ? '' : '. An heißen Tagen geht Ertrag verloren'}` });
  }
  if (da('isc', 'iein')) l.push({ stufe: e.isc! <= e.iein! ? 'ok' : 'unzulaessig', text: `Kurzschlussstrom je String ${z(e.isc!)} A von höchstens ${z(e.iein!)} A am Eingang, bei einem String je Eingang` });
  if (e.dcl != null && da('module', 'ump', 'imp', 'dcq')) {
    x.du = ((2 * e.dcl * e.imp!) / (r.leitfaehigkeit * e.dcq!) / (e.module! * e.ump!)) * 100;
    l.push({ stufe: x.du <= t.spannungsfall ? 'ok' : 'pruefen', text: `Spannungsfall der Gleichstromleitung ${z(x.du)} % von ${z(t.spannungsfall)} %` });
  } else if (e.dcl == null) fehlt.add('Weg je String in m');
  x.fehlt = [...fehlt];
  if (fehlt.size) l.push({ stufe: 'pruefen', text: `Gleichstromseite nicht vollständig geprüft, es fehlt: ${x.fehlt.join(', ')}.` });
  return x;
}

export interface Notbetrieb { stunden?: number; meldung: Meldung }
/** Reicht der Speicher bei Netzausfall? null, solange keine Last eingetragen ist */
export function notbetrieb(e: Energie, leistung: number | undefined): Notbetrieb | null {
  if (e.art !== 'speicher' || !e.ersatz || !e.notlast) return null;
  const stunden = e.kwh == null ? undefined : (e.kwh * 1000) / e.notlast, zeit = stunden == null ? '' : `, voll geladen etwa ${z(stunden)} Stunden`;
  if (leistung == null) return { stunden, meldung: { stufe: 'pruefen', text: 'Ersatzbetrieb: Leistung des Speichers fehlt.' } };
  const passt = e.notlast <= leistung;
  return { stunden, meldung: { stufe: passt ? 'ok' : 'unzulaessig', text: `Ersatzbetrieb: ${z(e.notlast / 1000)} kW gleichzeitig von höchstens ${z(leistung / 1000)} kW${passt ? zeit : ''}` } };
}
