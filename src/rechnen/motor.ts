/** Motoren: aufgenommene Leistung aus dem Typenschild und Prüfung des Anlaufs. */
import { einsaetze } from '../modell/projekt';
import { energieVon } from '../modell/energie';
import { motorVon } from '../modell/grossgeraete';
import type { Geraet, Kennlinie } from '../modell/typen';
import type { Regeln } from './regeln';
import { passt, spannungsfall, strom, zahlText as z, type Meldung, type Verbraucher } from './stromkreis';

export const KENNLINIEN: Kennlinie[] = ['B', 'C', 'D'];

/**
 * Aufgenommene Leistung in W. Bei Motoren steht auf dem Typenschild die abgegebene Leistung: P / η. Ist der
 * Bemessungsstrom bekannt, gilt er. Undefiniert, wenn Angaben fehlen.
 */
export function aufnahme(d: Geraet, r: Regeln): number | undefined {
  const m = motorVon(d), stab = energieVon(d)?.heizstab ?? 0;
  // Ohne eingetragene Leistung zählt die Annahme für jede Steckdose im Rahmen
  if (!m) return d.p == null ? (einsaetze(d) > 1 ? einsaetze(d) * r.annahmeLeistung.socket : undefined) : d.p + stab;
  if (m.I != null) return (d.ph === 3 ? Math.sqrt(3) * r.spannung.dreiphasig : (d.ph ?? 1) * r.spannung.einphasig) * m.I * (d.cos ?? 1) + stab;
  return d.p == null ? undefined : d.p / (m.eta ?? 1) + stab;
}

/** Was am Gerät noch zu klären ist */
export function motorHinweise(d: Geraet, name: string): Meldung[] {
  const m = motorVon(d), r: Meldung[] = [], fehlt = (text: string) => void r.push({ stufe: 'pruefen', text: `„${name}“: ${text}` });
  if (!m) return r;
  if (m.I == null) {
    const l = [d.cos == null ? 'cos φ' : '', m.eta == null ? 'Wirkungsgrad' : ''].filter(Boolean);
    if (l.length) fehlt(`${l.join(' und ')} ${l.length > 1 ? 'fehlen' : 'fehlt'}, gerechnet mit 1. Der echte Strom ist höher.`);
  }
  if (m.k == null) fehlt('Anlaufstrom fehlt, der Anlauf ist nicht geprüft.');
  if (!m.schutz) fehlt('Motorschutz ist nicht festgelegt.');
  if (m.start === 'fu' && d.t === 'big' && !d.fi) fehlt('Welchen FI-Typ der Frequenzumrichter braucht, sagt der Hersteller. Bitte eintragen.');
  if (m.start === 'sternv') fehlt('Der Platz für den Anlasser im Verteiler ist nicht eingerechnet.');
  if ((m.start === 'stern' || m.start === 'sternv') && d.ph !== 3) fehlt('Stern-Dreieck-Anlauf braucht drei Phasen.');
  return r;
}

export interface Anlaufend {
  v: Verbraucher;
  /** Anlaufstrom als Vielfaches */
  k: number;
  /** Strecke ab dem speisenden Verteiler in m, null ohne Weg */
  l: number | null;
  /** Spannungsfall am Motor im Betrieb in %, einschließlich seines eigenen Anteils */
  du: number | null;
}
export interface AnlaufBedingungen {
  In: number; A: number; Ib: number;
  /** Anteil, mit dem der Motor in Ib und du steckt */
  gleich: number;
  kennlinie?: Kennlinie;
  zuleitung?: { l: number; A: number };
}

/** Jeder Motor läuft einzeln an, während alles andere am Stromkreis in Betrieb ist. */
export function anlaufPruefen(motoren: Anlaufend[], b: AnlaufBedingungen, r: Regeln): { kennlinie?: Kennlinie; meldungen: Meldung[] } {
  const meldungen: Meldung[] = [], g = r.motoren;
  if (!motoren.length) return { kennlinie: b.kennlinie, meldungen };
  if (!g) return { kennlinie: b.kennlinie, meldungen: [{ stufe: 'pruefen', text: 'Die Regeldatei enthält keine Werte für Motoren, der Anlauf ist nicht geprüft.' }] };
  const faelle = motoren.map((m) => {
    const voll = { ...m.v, f: 1 }, im = b.gleich * (m.v.f ?? 1), I = strom(voll, r);
    // In der Zuleitung zählt vorsichtig der ganze Anlaufstrom zusätzlich
    const du = m.l == null || m.du == null ? null : m.du + (spannungsfall(voll, m.l, r) / b.A) * (m.k - im) + (b.zuleitung ? (spannungsfall(voll, b.zuleitung.l, r) / b.zuleitung.A) * m.k : 0);
    return { name: m.v.name, I: b.Ib + I * (m.k - im), du };
  });
  const max = Math.max(...faelle.map((f) => f.I));
  const kennlinie = b.kennlinie ?? KENNLINIEN.find((x) => passt(max, g.kennlinien[x] * b.In)) ?? 'D';
  for (const f of faelle) {
    const haelt = g.kennlinien[kennlinie] * b.In, text = `Anlauf von „${f.name}“: ${z(f.I)} A, Sicherung ${kennlinie}${z(b.In, 0)} hält bis ${z(haelt, 0)} A`;
    meldungen.push(passt(f.I, haelt) ? { stufe: 'ok', text } : { stufe: 'unzulaessig', text: text + ' und löst aus' });
    if (f.du == null) meldungen.push({ stufe: 'pruefen', text: `Anlauf von „${f.name}“: Spannungsfall nicht berechenbar, die Länge fehlt.` });
    else {
      const ok = passt(f.du, g.anlaufSpannungsfallProzent);
      meldungen.push({ stufe: ok ? 'ok' : 'unzulaessig', text: `Spannungsfall beim Anlauf ${z(f.du, 2)} % von höchstens ${z(g.anlaufSpannungsfallProzent)} %${ok ? '' : ': zu hoch'}` });
    }
  }
  return { kennlinie, meldungen };
}
