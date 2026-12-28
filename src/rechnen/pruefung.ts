/** Verbindet das Projekt mit dem Rechenkern: Plan → Teilstücke → Ergebnis je Leitung. */
import type { KreisVorgaben, Projekt, Verlegeart, WandGeraet } from '../modell/typen';
import type { Stromkreis, Stromkreise, Weg } from '../modell/leitungswege';
import { geraet, geraetName, istVerteiler, verteiler } from '../modell/projekt';
import type { Regeln } from './regeln';
import { kreisBerechnen, type Bedingungen, type KreisErgebnis, type Meldung, type TeilErgebnis, type Verbraucher } from './stromkreis';
import { verteilerPruefen, vKreise, type VerteilerErgebnis } from './verteiler';
import { zuleitungBerechnen } from './zuleitung';

export const STANDARD: { verlegeart: Verlegeart; temp: number; gleich: number } = { verlegeart: 'C', temp: 30, gleich: 1 };

export interface KreisPruefung extends KreisErgebnis {
  kreis: Stromkreis;
  vorgaben: KreisVorgaben;
  bedingungen: Bedingungen;
  /** Aus dem Plan ermittelte Häufung, unabhängig von der Vorgabe */
  haeufungPlan: number;
  /** Gerätearten mit eigener Leistung */
  arten: ('socket' | 'lamp' | 'big')[];
  /** Nur bei Zuleitungen: Strom je Außenleiter */
  strom?: [number, number, number];
}

export interface VerteilerPruefung extends VerteilerErgebnis {
  /** Geräte-ID, 0 ohne Verteiler */
  id: number;
  name: string;
  /** Nummer der Zuleitung, nur bei Unterverteilern */
  zuleitung?: number;
}

export interface Pruefung {
  kreise: KreisPruefung[];
  leitungen: Map<number, TeilErgebnis>;
  /** Hauptverteiler zuerst, dann die angeschlossenen Unterverteiler */
  verteiler: VerteilerPruefung[];
}

/**
 * Häufung je Stromkreis: die größte Anzahl n, für die mindestens n Stromkreise
 * über mehr als `abLaenge` Meter denselben Weg nehmen.
 */
export function haeufungErmitteln(kreise: Stromkreis[], wege: Map<number, Weg | null>, abLaenge: number): number[] {
  const belegung = new Map<string, { l: number; kreise: Set<number> }>();
  for (const k of kreise) for (const a of k.abschnitte) for (const e of wege.get(a.leitung)?.kanten ?? []) {
    const b = belegung.get(e.id) ?? { l: e.l, kreise: new Set() };
    b.kreise.add(k.nr);
    belegung.set(e.id, b);
  }
  return kreise.map((k) => {
    const eigene = [...belegung.values()].filter((b) => b.kreise.has(k.nr));
    for (let n = kreise.length; n > 1; n--) {
      if (eigene.reduce((s, b) => s + (b.kreise.size >= n ? b.l : 0), 0) > abLaenge) return n;
    }
    return 1;
  });
}

export function projektPruefen(S: Projekt, wege: Map<number, Weg | null>, kreise: Stromkreise, r: Regeln): Pruefung {
  const haeufung = haeufungErmitteln(kreise.liste, wege, r.haeufungAbLaenge);
  const vorgabenVon = (kreis: Stromkreis) => S.cables.find((c) => c.id === kreis.wurzel)?.kreis ?? {};
  const bedingungenVon = (kreis: Stromkreis, v: KreisVorgaben): Bedingungen => ({
    verlegeart: v.verlegeart ?? STANDARD.verlegeart, temp: v.temp ?? STANDARD.temp,
    haeufung: v.haeufung ?? haeufung[kreis.nr], gleich: v.gleich ?? gleichStandard(kreis, r), A: v.A, In: v.In,
  });
  const rechnen = (kreis: Stromkreis, vor?: number | null): KreisPruefung => {
    const vorgaben = vorgabenVon(kreis), bedingungen = bedingungenVon(kreis, vorgaben);
    const index = new Map(kreis.abschnitte.map((a, j) => [a.nach, j]));
    const teile = kreis.abschnitte.map((a) => {
      const d = geraet(S, a.nach)!;
      const last: Verbraucher = { name: geraetName(d), art: istVerteiler(d) ? 'switch' : (d.t as Verbraucher['art']), p: d.p, ph: d.ph, cos: d.cos };
      return { id: a.leitung, vor: index.get(a.von) ?? null, l: wege.get(a.leitung)?.l ?? null, last };
    });
    const e = kreisBerechnen(teile, bedingungen, r, vor);
    if (kreis.abschnitte.some((a) => geraet(S, a.nach)!.t === 'sub')) {
      const m: Meldung = { stufe: 'unzulaessig', text: 'Der Unterverteiler hängt nicht direkt am Hauptverteiler und wird nicht mitgerechnet.' };
      for (const x of [e, ...e.teile]) { x.meldungen = [m, ...x.meldungen]; x.stufe = 'unzulaessig'; }
    }
    const arten = [...new Set(teile.map((t) => t.last.art))].filter((a) => a !== 'switch');
    return { ...e, arten, kreis, vorgaben, bedingungen, haeufungPlan: haeufung[kreis.nr] };
  };

  const ergebnis: KreisPruefung[] = [], unter: VerteilerPruefung[] = [];
  for (const k of kreise.liste) if (k.speist == null) ergebnis[k.nr] = rechnen(k);
  for (const k of kreise.liste) {
    if (k.speist == null) continue;
    // Die Ströme im Unterverteiler hängen nicht von der Zuleitung ab, nur der Spannungsfall
    const d = geraet(S, k.speist) as WandGeraet, eigene = kreise.liste.filter((x) => x.verteiler === k.speist).map((x) => ergebnis[x.nr]);
    const v = verteilerPruefen(vKreise(eigene), d.belegung, d.reihen, r), vorgaben = vorgabenVon(k), bedingungen = bedingungenVon(k, vorgaben);
    const l = wege.get(k.wurzel)?.l ?? null;
    const e = zuleitungBerechnen({ id: k.wurzel, l, strom: v.strom, groessteSicherung: Math.max(0, ...eigene.map((x) => x.In)) }, bedingungen, r);
    ergebnis[k.nr] = { ...e, arten: [], kreis: k, vorgaben, bedingungen, haeufungPlan: haeufung[k.nr], strom: v.strom.map((i) => i * bedingungen.gleich) as KreisPruefung['strom'] };
    for (const x of eigene) ergebnis[x.kreis.nr] = rechnen(x.kreis, l == null ? null : e.duMax);
    unter.push({ ...v, id: k.speist, name: geraetName(d), zuleitung: k.nr });
  }
  const b = verteiler(S), haupt = verteilerPruefen(vKreise(ergebnis.filter((k) => k.kreis.verteiler === b?.id)), S.belegung, S.reihen, r);
  return {
    kreise: ergebnis, leitungen: new Map(ergebnis.flatMap((e) => e.teile.map((t) => [t.id, t]))),
    verteiler: [{ ...haupt, id: b?.id ?? 0, name: unter.length ? 'Hauptverteiler' : 'Verteiler' }, ...unter],
  };
}

/** Gleichzeitigkeit ohne eigene Vorgabe: bei Zuleitungen aus der Regeldatei */
export const gleichStandard = (k: Stromkreis, r: Regeln) => (k.speist == null ? STANDARD.gleich : r.unterverteiler?.gleichzeitigkeit ?? 1);
