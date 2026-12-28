/** Materialliste aus dem geprüften Projekt. Reine Funktionen ohne Oberfläche. */
import type { Projekt } from '../modell/typen';
import type { Weg } from '../modell/leitungswege';
import type { Pruefung } from './pruefung';
import type { Regeln } from './regeln';

export interface Position {
  /** Bleibt bei Planänderungen gleich, trägt den Preis */
  key: string;
  gruppe: 'Leitungen' | 'Geräte' | 'Verteiler';
  name: string;
  menge: number;
  einheit: 'm' | 'Stück';
  /** Einzelpreis netto in € */
  preis?: number;
}
export interface Materialliste {
  positionen: Position[];
  /** Summe aller Positionen mit Preis, netto */
  summe: number;
  ohnePreis: number;
  hinweise: string[];
}

const k = (v: number) => String(v).replace('.', ',');

export function materialErmitteln(S: Projekt, wege: Map<number, Weg | null>, p: Pruefung, r: Regeln): Materialliste {
  const mengen = new Map<string, Position>(), hinweise: string[] = [];
  const dazu = (key: string, gruppe: Position['gruppe'], name: string, menge: number, einheit: Position['einheit'] = 'Stück') => {
    if (!menge) return;
    const alt = mengen.get(key);
    if (alt) alt.menge += menge;
    else mengen.set(key, { key, gruppe, name, menge, einheit, preis: S.preise?.[key] });
  };

  let ohneWeg = 0;
  for (const q of [...p.kreise].sort((a, b) => +a.dreiphasig - +b.dreiphasig || a.A - b.A)) {
    const adern = q.dreiphasig ? 5 : 3;
    for (const a of q.kreis.abschnitte) {
      const l = wege.get(a.leitung)?.l;
      if (l == null) ohneWeg++;
      else dazu(`leitung-${adern}x${q.A}`, 'Leitungen', `Mantelleitung ${adern} × ${k(q.A)} mm²`, l * (1 + S.waste / 100), 'm');
    }
  }
  for (const m of mengen.values()) m.menge = Math.ceil(m.menge - 1e-6);

  const anzahl = (t: string) => S.devs.filter((d) => d.t === t).length;
  dazu('steckdose', 'Geräte', 'Schutzkontakt-Steckdose', anzahl('socket'));
  dazu('schalter', 'Geräte', 'Schalter', anzahl('switch'));
  dazu('geraetedose', 'Geräte', 'Gerätedose für Steckdosen und Schalter', anzahl('socket') + anzahl('switch'));
  dazu('leuchte', 'Geräte', 'Leuchtenanschluss', anzahl('lamp'));
  dazu('anschlussdose', 'Geräte', 'Anschlussdose für Großgeräte', anzahl('big'));

  if (S.devs.some((d) => d.t === 'board')) {
    for (const v of p.verteiler) dazu(`gehaeuse-${v.reihen}`, 'Verteiler', `Verteilergehäuse, ${v.reihen} ${v.reihen === 1 ? 'Reihe' : 'Reihen'} mit je ${r.verteiler.teJeReihe} TE`, v.reihen ? 1 : 0);
    for (const v of p.verteiler) for (const g of v.gruppen) if (g.fi) dazu(`fi-${g.fi.In}`, 'Verteiler', `FI-Schutzschalter ${k(g.fi.In)} A, 4-polig`, 1);
    for (const q of [...p.kreise].sort((a, b) => +a.dreiphasig - +b.dreiphasig || a.In - b.In)) {
      const pole = q.dreiphasig ? 3 : 1;
      if (q.kreis.speist != null) dazu(`vorsicherung-${q.In}`, 'Verteiler', `Vorsicherung für Unterverteiler ${k(q.In)} A, 3-polig`, 1);
      else dazu(`ls-${pole}x${q.In}`, 'Verteiler', `Leitungsschutzschalter ${k(q.In)} A, ${pole}-polig`, 1);
    }
  }

  const positionen = [...mengen.values()], offen = S.devs.filter((d) => d.t !== 'board').length - new Set(p.kreise.flatMap((q) => q.kreis.abschnitte.map((a) => a.nach))).size;
  if (offen) hinweise.push(`${offen} ${offen === 1 ? 'Gerät ist' : 'Geräte sind'} nicht angeschlossen, die Leitung dafür fehlt in der Liste.`);
  if (ohneWeg) hinweise.push(`${ohneWeg} ${ohneWeg === 1 ? 'Leitung hat' : 'Leitungen haben'} keinen Weg und fehlen in der Liste.`);
  return {
    positionen, hinweise, ohnePreis: positionen.filter((x) => x.preis == null).length,
    // Je Position auf Cent runden, damit die Summe zu den gedruckten Beträgen passt
    summe: positionen.reduce((s, x) => s + betrag(x), 0),
  };
}

export const betrag = (x: Position) => Math.round(x.menge * (x.preis ?? 0) * 100 + 1e-6) / 100;
