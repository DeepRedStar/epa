/** Datennetz, Fernsehen, Sprechanlage, Bus und Melder: eigenes Leitungsnetz neben den Stromkreisen. */
import { STEUERUNG_BUS, ohneNetz } from './schaltung';
import { geschossVon } from './geschosse';
import { abstand, anStelle } from './geometrie';
import { geraet, geraetName, neueId, wand } from './projekt';
import type { Beschriftung, Geraet, Netzgeraet, Netzleitung, NetzArt, Netzfamilie, Projekt, Punkt, Raumnutzung } from './typen';

interface Info { name: string; familie: Netzfamilie; zeichen: string; h: number; decke?: true; zentrale?: true; ohneLeitung?: true }
export const NETZ: Record<NetzArt, Info> = {
  hak: { name: 'Hausanschlusskasten', familie: 'haupt', zeichen: 'HA', h: 1.2 },
  zaehler: { name: 'Zählerschrank', familie: 'haupt', zeichen: 'Z', h: 1.3 },
  patch: { name: 'Netzwerkverteiler', familie: 'daten', zeichen: 'NV', h: 1.4, zentrale: true },
  daten: { name: 'Datendose', familie: 'daten', zeichen: 'D', h: 0.3 },
  telefon: { name: 'Telefondose', familie: 'daten', zeichen: 'T', h: 0.3 },
  glas: { name: 'Glasfaserübergabe', familie: 'daten', zeichen: 'GF', h: 1.4 },
  lwl: { name: 'Glasfaserdose', familie: 'daten', zeichen: 'LD', h: 0.3 },
  ap: { name: 'WLAN-Zugangspunkt', familie: 'daten', zeichen: 'AP', h: 2.3, decke: true },
  kamera: { name: 'Kamera', familie: 'daten', zeichen: 'K', h: 2.3 },
  tv: { name: 'Antennendose', familie: 'tv', zeichen: 'TV', h: 0.3 },
  sprechnetz: { name: 'Zentrale der Sprechanlage', familie: 'sprech', zeichen: 'SZ', h: 1.4, zentrale: true },
  aussenstelle: { name: 'Türstation außen', familie: 'sprech', zeichen: 'SA', h: 1.5 },
  innenstelle: { name: 'Sprechstelle innen', familie: 'sprech', zeichen: 'SI', h: 1.5 },
  tueroeffner: { name: 'Türöffner', familie: 'sprech', zeichen: 'TÖ', h: 1.05 },
  sensor: { name: 'Bussensor, Raumregler', familie: 'bus', zeichen: 'BS', h: 1.05 },
  wetter: { name: 'Wetterstation am Bus', familie: 'bus', zeichen: 'WS', h: 2.3 },
  rauch: { name: 'Rauchwarnmelder', familie: 'melder', zeichen: 'RM', h: 2.4, decke: true, ohneLeitung: true },
  waerme: { name: 'Wärmemelder', familie: 'melder', zeichen: 'WM', h: 2.4, decke: true, ohneLeitung: true },
  alarm: { name: 'Einbruchmeldezentrale', familie: 'melder', zeichen: 'EZ', h: 1.4, zentrale: true },
  kontakt: { name: 'Fenster- oder Türkontakt', familie: 'melder', zeichen: 'FK', h: 1.05 },
  bewegung: { name: 'Bewegungsmelder der Alarmanlage', familie: 'melder', zeichen: 'BM', h: 2.2 },
};
export const FAMILIEN: Record<Netzfamilie, { name: string; leitung: string; farbe: string }> = {
  haupt: { name: 'Hausanschluss', leitung: 'Hauptleitung', farbe: '#444444' },
  daten: { name: 'Daten und Telefon', leitung: 'Datenleitung', farbe: '#2d6fb7' }, tv: { name: 'Fernsehen', leitung: 'Koaxialleitung', farbe: '#7a4fb0' },
  sprech: { name: 'Sprechanlage', leitung: 'Leitung für die Sprechanlage', farbe: '#b5651d' }, bus: { name: 'Bus', leitung: 'Busleitung', farbe: '#2e8b57' },
  melder: { name: 'Melder', leitung: 'Leitung für Melder', farbe: '#b3202c' },
};
/** Womit eine Familie verbunden wird; der Bus beginnt am Hauptverteiler */
const ZENTRALE: Record<Exclude<Netzfamilie, 'bus' | 'haupt'>, NetzArt> = { daten: 'patch', tv: 'patch', sprech: 'sprechnetz', melder: 'alarm' };

export const anDerDecke = (n: Netzgeraet) => n.w == null;
export const netzName = (n: Netzgeraet) => n.name || NETZ[n.k].name;
/** Für Lage und Wege verhalten sie sich wie Steckdosen und Leuchten */
export const alsGeraet = (n: Netzgeraet): Geraet => (n.w == null
  ? { id: n.id, t: 'lamp', g: n.g!, x: n.x!, y: n.y!, name: netzName(n), ...(n.status ? { status: n.status } : {}) }
  : { id: n.id, t: 'socket', w: n.w, s: n.s!, d: n.d!, h: n.h!, name: netzName(n), ...(n.status ? { status: n.status } : {}) });
export const netzgeraet = (S: Projekt, id: number) => S.netz?.find((n) => n.id === id);
/** Gerät aus einem der beiden Netze */
export const knoten = (S: Projekt, id: number): Geraet | undefined => { const n = netzgeraet(S, id); return n ? alsGeraet(n) : geraet(S, id); };
export const mitNetz = (S: Projekt): Projekt => ({ ...S, devs: [...S.devs, ...(S.netz ?? []).map(alsGeraet)] });

/** Schalter, die über den Bus senden */
export const istBustaster = (S: Projekt, d: Geraet) => ohneNetz(S, d) && S.gruppen.some((g) => g.steuerung === STEUERUNG_BUS && g.stellen.includes(d.id));
export const familieVon = (S: Projekt, l: Pick<Netzleitung, 'a' | 'b'>): Netzfamilie => {
  const f = [l.a, l.b].flatMap((id) => { const n = netzgeraet(S, id); return n ? [n] : []; });
  // Am Netzwerkverteiler kommen Daten und Fernsehen an: Es zählt das andere Ende
  return f.length ? NETZ[(f.find((n) => !NETZ[n.k].zentrale) ?? f[0]).k].familie : 'bus';
};
export const netzVerbunden = (S: Projekt, a: number, b: number) => (S.netzleitungen ?? []).some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a));

/** Warum zwei Teile nicht verbunden werden dürfen, sonst null */
export function netzVerboten(S: Projekt, a: number, b: number): string | null {
  const art = (id: number): Netzfamilie | 'patch' | 'verteiler' | null => {
    const n = netzgeraet(S, id), d = geraet(S, id);
    return n ? (n.k === 'patch' ? 'patch' : NETZ[n.k].familie) : d?.t === 'board' ? 'verteiler' : d && istBustaster(S, d) ? 'bus' : null;
  }, x = art(a), y = art(b), paar = [x, y];
  if (x == null || y == null) return 'Daten, Sprechanlage, Bus und Melder haben eigene Leitungen. Sie lassen sich nicht mit Geräten am Stromkreis verbinden.';
  if (netzVerbunden(S, a, b)) return 'Diese beiden sind bereits verbunden.';
  if (x === y && x !== 'verteiler') return null;
  if (paar.includes('verteiler')) return paar.includes('bus') || paar.includes('haupt') ? null : 'Am Verteiler enden nur Buslinie und Hauptleitung.';
  if (paar.includes('patch')) return paar.some((p) => p === 'daten' || p === 'tv') ? null : 'Am Netzwerkverteiler enden nur Daten- und Antennenleitungen.';
  return 'Diese beiden gehören zu verschiedenen Netzen.';
}

const ort = (S: Projekt, d: Geraet): Punkt => (d.t === 'lamp' ? [d.x, d.y] : anStelle(wand(S, d.w)!, d.s));
const weit = (S: Projekt, a: Geraet, b: Geraet) => abstand(ort(S, a), ort(S, b)) + (geschossVon(S, a) === geschossVon(S, b) ? 0 : 1000);
const busTeile = (S: Projekt) => [...S.devs.filter((d) => istBustaster(S, d)), ...(S.netz ?? []).filter((n) => NETZ[n.k].familie === 'bus').map(alsGeraet)];

/** Zentrale, zu der ein Teil gehört; undefiniert, solange sie fehlt */
export function zentraleVon(S: Projekt, f: Netzfamilie, von?: Geraet): Geraet | undefined {
  if (f === 'haupt') {
    // Netz, Hausanschlusskasten, Zählerschrank, Hauptverteiler
    const zs = S.netz?.find((n) => n.k === 'zaehler');
    return zs && von?.id !== zs.id ? alsGeraet(zs) : S.devs.find((d) => d.t === 'board');
  }
  if (f === 'bus') return S.devs.find((d) => d.t === 'board');
  const l = (S.netz ?? []).filter((n) => n.k === ZENTRALE[f]).map(alsGeraet);
  return von ? l.sort((a, b) => weit(S, a, von) - weit(S, b, von))[0] : l[0];
}
/** Alles, was eine Leitung braucht, mit seiner Zentrale */
export const netzOffen = (S: Projekt): { id: number; name: string; familie: Netzfamilie; zentrale?: Geraet }[] => {
  const an = new Set((S.netzleitungen ?? []).flatMap((l) => [l.a, l.b]));
  const teile = [...busTeile(S).map((d) => ({ d, f: 'bus' as Netzfamilie })), ...(S.netz ?? []).filter((n) => !NETZ[n.k].zentrale && !NETZ[n.k].ohneLeitung && NETZ[n.k].familie !== 'bus').map((n) => ({ d: alsGeraet(n), f: NETZ[n.k].familie }))];
  // Am Zählerschrank kommt eine Leitung an und eine geht weiter
  const offen = (x: { d: Geraet; f: Netzfamilie }) => { const ziel = x.f === 'haupt' && netzgeraet(S, x.d.id)?.k === 'zaehler' ? zentraleVon(S, 'haupt', x.d) : undefined; return ziel ? !netzVerbunden(S, x.d.id, ziel.id) : !an.has(x.d.id); };
  return teile.filter(offen).map(({ d, f }) => { const zentrale = zentraleVon(S, f, d); return { id: d.id, name: geraetName(d), familie: f, ...(zentrale ? { zentrale } : {}) }; });
};

/** Verbindet Offenes: Daten, Fernsehen, Sprechanlage und Melder sternförmig, den Bus als Linie zum jeweils nächsten Teil */
export function netzVerbinden(S: Projekt) {
  const dazu = (a: number, b: number) => { (S.netzleitungen ??= []).push({ id: neueId(S), a, b }); }, offen = netzOffen(S);
  for (const x of offen) if (x.familie !== 'bus' && x.zentrale) dazu(x.zentrale.id, x.id);
  const board = zentraleVon(S, 'bus');
  if (!board) return;
  const rest = new Set(offen.filter((x) => x.familie === 'bus').map((x) => x.id));
  // Weiter geht es am letzten Teil der vorhandenen Linie
  const letzte = (S.netzleitungen ?? []).filter((l) => familieVon(S, l) === 'bus').at(-1)?.b;
  let von = (letzte != null && knoten(S, letzte)) || board;
  while (rest.size) {
    const nah = [...rest].map((id) => knoten(S, id)!).sort((a, b) => weit(S, von, a) - weit(S, von, b))[0];
    dazu(von.id, nah.id);
    rest.delete(nah.id);
    von = nah;
  }
}

/* Nutzung der Räume */

export const NUTZUNGEN: Record<Raumnutzung, string> = {
  wohnen: 'Wohnen', schlafen: 'Schlafen', kind: 'Kind', kueche: 'Küche', bad: 'Bad', wc: 'WC', flur: 'Flur', buero: 'Büro', hausarbeit: 'Hausarbeit, Waschen', keller: 'Keller, Abstellen', garage: 'Garage', aussen: 'Außen',
};
const MUSTER: [Raumnutzung, RegExp][] = [
  ['kind', /kind/i], ['schlafen', /schlaf|gast|gäste(?!.?wc)/i], ['wc', /\bwc\b|toilette/i], ['bad', /bad|dusch/i], ['kueche', /küche|kochen/i], ['flur', /flur|diele|treppe|gang\b|eingang/i], ['buero', /büro|arbeit/i],
  ['hausarbeit', /wasch|hauswirt|\bhwr\b/i], ['garage', /garage|carport/i], ['keller', /keller|abstell|lager|technik/i], ['aussen', /garten|terrasse|balkon|hof\b/i], ['wohnen', /wohn|ess|zimmer/i],
];
/** Eingetragene Nutzung, sonst ein Vorschlag aus dem Namen */
export const nutzungVon = (l: Beschriftung): Raumnutzung | undefined => l.nutzung ?? (l.art === 'aussen' ? 'aussen' : MUSTER.find(([, m]) => m.test(l.name))?.[0]);

/** Die Kette vom Hausanschlusskasten bis zum Hauptverteiler, wenn sie im Plan vollständig ist */
export function hauptKette(S: Projekt): number[] | null {
  const ziel = S.devs.find((d) => d.t === 'board')?.id, l = (S.netzleitungen ?? []).filter((x) => familieVon(S, x) === 'haupt');
  let ort = S.netz?.find((n) => n.k === 'hak')?.id;
  const kette: number[] = [];
  while (ort != null && ort !== ziel) {
    const x = l.find((y) => (y.a === ort || y.b === ort) && !kette.includes(y.id));
    if (!x) return null;
    kette.push(x.id);
    ort = x.a === ort ? x.b : x.a;
  }
  return ort != null && kette.length ? kette : null;
}
