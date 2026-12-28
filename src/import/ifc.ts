/**
 * Liest ein IFC-Modell mit web-ifc und gibt die Bauteile als Formen im Grundriss zurück.
 * Kennt weder Oberfläche noch Projekt; die Umrechnung ins Projekt steht in ifcprojekt.ts.
 */
import type { IfcAPI } from 'web-ifc';
import type { Punkt } from '../modell/typen';
import { flaeche } from '../modell/geometrie';
import type { Linie } from './dxf';

/** Körper aus Dreiecken: x und y im Grundriss (y nach unten), z nach oben, alles in Metern */
export interface Netz { p: [number, number, number][]; d: [number, number, number][] }

export interface IfcGeschoss { id: number; name: string; z: number }
export interface IfcWand { id: number; g: number | null; netz: Netz }
export interface IfcOeffnung { wand: number | null; g: number | null; art: 'door' | 'window' | null; netz: Netz }
export interface IfcRaum { g: number | null; name: string; netz: Netz }
export type IfcArt = 'socket' | 'switch' | 'lamp' | 'big' | 'board';
export interface IfcGeraet { g: number | null; art: IfcArt; name: string; ort: [number, number, number]; /** Nur am Namen erkannt, nicht an der Klasse */ geraten: boolean }
export interface IfcVorlage { g: number | null; ebene: string; z: number; linien: Linie[] }
export interface Gebaeude {
  name: string;
  geschosse: IfcGeschoss[];
  waende: IfcWand[];
  oeffnungen: IfcOeffnung[];
  raeume: IfcRaum[];
  geraete: IfcGeraet[];
  vorlage: IfcVorlage[];
  hinweise: string[];
}

/** Bauteile, die blass im Plan erscheinen */
const EBENEN: [string, string[]][] = [
  ['Treppen', ['IFCSTAIR', 'IFCSTAIRFLIGHT', 'IFCRAMP', 'IFCRAMPFLIGHT', 'IFCRAILING']],
  ['Stützen', ['IFCCOLUMN']],
  ['Fassade', ['IFCCURTAINWALL', 'IFCMEMBER', 'IFCPLATE']],
  ['Möbel', ['IFCFURNISHINGELEMENT']],
  ['Sanitär', ['IFCSANITARYTERMINAL']],
  ['Sonstiges', ['IFCBUILDINGELEMENTPROXY', 'IFCFLOWTERMINAL', 'IFCELECTRICAPPLIANCE']],
];
/** Elektrogeräte nach Klasse; ältere Dateien nennen die Klasse nur am Typ */
const KLASSEN: Record<string, IfcArt> = {
  IFCOUTLET: 'socket', IFCSWITCHINGDEVICE: 'switch', IFCLIGHTFIXTURE: 'lamp', IFCELECTRICAPPLIANCE: 'big',
  IFCELECTRICDISTRIBUTIONBOARD: 'board', IFCDISTRIBUTIONBOARD: 'board', IFCELECTRICDISTRIBUTIONPOINT: 'board',
};
const SCHWACHSTROM = /daten|netzwerk|\blan\b|rj ?-?45|telefon|antenne|\btv\b|\bsat\b|\bdata\b|phone|network/i;
const KEIN_ELEKTRO = /heiz|fu(ß|ss)boden|wasser|sanit|l(ü|ue)ftung|absperr/i;
const NAMEN: [IfcArt, RegExp][] = [
  ['socket', /steckdose|power ?outlet|socket outlet/i], ['board', /unterverteil|hauptverteil|elektroverteil|verteilerschrank|sicherungskasten|distribution ?board|panelboard/i],
  ['switch', /lichtschalter|wechselschalter|kreuzschalter|\btaster\b|light ?switch/i], ['lamp', /leuchte\b|deckenlampe|wandlampe|light ?fixture|luminaire/i],
];

type Zeile = Record<string, unknown> & { expressID: number; type: number };
const wert = (x: unknown): unknown => (x && typeof x === 'object' && 'value' in x ? (x as { value: unknown }).value : x);
const text = (x: unknown) => { const w = wert(x); return typeof w === 'string' ? w.trim() : ''; };
const nummern = (x: unknown) => (Array.isArray(x) ? x : x == null ? [] : [x]).map((r) => wert(r)).filter((n): n is number => typeof n === 'number');

export function ifcLesen(api: IfcAPI, daten: Uint8Array): Gebaeude {
  const m = api.OpenModel(daten, { COORDINATE_TO_ORIGIN: false, CIRCLE_SEGMENTS: 48 });
  if (m < 0) throw Error('Modell nicht lesbar');
  try { return modellLesen(api, m); } finally { api.CloseModel(m); }
}

/** Meter je Längeneinheit der Datei */
function laengeneinheit(alle: (typ: string) => number[], zeile: (id: number) => Zeile): number {
  const VORSATZ: Record<string, number> = { KILO: 1000, DECI: 0.1, CENTI: 0.01, MILLI: 0.001, MICRO: 1e-6 };
  const faktor = (id: number): number => {
    const z = zeile(id);
    if (z.ConversionFactor == null) return VORSATZ[String(wert(z.Prefix) ?? '')] ?? 1;
    // Zoll und Fuß: Zahl mal Grundeinheit
    const f = zeile(nummern(z.ConversionFactor)[0]);
    return Number(wert(f.ValueComponent)) * faktor(nummern(f.UnitComponent)[0]);
  };
  const id = alle('IFCUNITASSIGNMENT').flatMap((a) => nummern(zeile(a).Units)).find((u) => wert(zeile(u).UnitType) === 'LENGTHUNIT');
  return id == null ? 1 : faktor(id);
}

function modellLesen(api: IfcAPI, m: number): Gebaeude {
  const hinweise: string[] = [];
  /** Alle Zeilen einer Klasse samt Unterklassen; unbekannte Klassen gibt es je nach IFC-Fassung */
  const alle = (typ: string): number[] => {
    const code = api.GetTypeCodeFromName(typ);
    return code ? [...api.GetLineIDsWithType(m, code, true)] : [];
  };
  const zeile = (id: number) => api.GetLine(m, id) as Zeile;
  const meter = laengeneinheit(alle, zeile);
  let weit = false;
  const netz = (id: number): Netz => {
    const n: Netz = { p: [], d: [] };
    let f;
    try { f = api.GetFlatMesh(m, id); } catch { return n; }
    for (let i = 0; i < f.geometries.size(); i++) {
      const teil = f.geometries.get(i), g = api.GetGeometry(m, teil.geometryExpressID), M = teil.flatTransformation, ab = n.p.length;
      const v = api.GetVertexArray(g.GetVertexData(), g.GetVertexDataSize()), k = api.GetIndexArray(g.GetIndexData(), g.GetIndexDataSize());
      for (let j = 0; j < v.length; j += 6) {
        const [x, y, z] = [v[j], v[j + 1], v[j + 2]];
        if (Math.abs(x) + Math.abs(y) + Math.abs(z) > 1e5) weit = true;
        // web-ifc liefert y nach oben; dessen x und z sind unser Grundriss
        n.p.push([M[0] * x + M[4] * y + M[8] * z + M[12], M[2] * x + M[6] * y + M[10] * z + M[14], M[1] * x + M[5] * y + M[9] * z + M[13]]);
      }
      // Der Plan ist gespiegelt, deshalb umgekehrter Umlaufsinn: Normalen zeigen weiter nach außen
      for (let j = 0; j + 2 < k.length; j += 3) n.d.push([ab + k[j], ab + k[j + 2], ab + k[j + 1]]);
      g.delete();
    }
    f.delete?.();
    return n;
  };
  const ort = (id: number): [number, number, number] | null => {
    const l = nummern(zeile(id).ObjectPlacement)[0];
    if (l == null) return null;
    // Anders als die Geometrie in Einheiten der Datei und mit z nach oben
    const M = api.GetWorldTransformMatrix(m, l);
    return [M[12] * meter, -M[13] * meter, M[14] * meter];
  };

  // Einordnung: Bauteil → Raum, Bauteilgruppe oder Geschoss
  const vater = new Map<number, number>();
  for (const id of alle('IFCRELAGGREGATES')) { const z = zeile(id); for (const k of nummern(z.RelatedObjects)) vater.set(k, nummern(z.RelatingObject)[0]); }
  for (const id of alle('IFCRELCONTAINEDINSPATIALSTRUCTURE')) { const z = zeile(id); for (const k of nummern(z.RelatedElements)) vater.set(k, nummern(z.RelatingStructure)[0]); }
  const geschosse = alle('IFCBUILDINGSTOREY').map((id): IfcGeschoss => {
    const z = zeile(id);
    return { id, name: text(z.LongName) || text(z.Name), z: ort(id)?.[2] ?? 0 };
  }).sort((a, b) => a.z - b.z);
  const istGeschoss = new Set(geschosse.map((g) => g.id));
  const geschossVon = (id: number): number | null => {
    let x: number | undefined = id;
    for (let i = 0; x != null && i < 20; i++) { if (istGeschoss.has(x)) return x; x = vater.get(x); }
    return null;
  };

  const waende = alle('IFCWALL').map((id): IfcWand => ({ id, g: geschossVon(id), netz: netz(id) })).filter((w) => w.netz.d.length);
  const istWand = new Map(waende.map((w) => [w.id, w]));

  // Öffnungen über ihre Wand; Türen und Fenster ohne Loch in der Wand folgen danach
  const tueren = new Set(alle('IFCDOOR')), fenster = new Set(alle('IFCWINDOW')), art = (id?: number) => (id == null ? null : tueren.has(id) ? 'door' as const : fenster.has(id) ? 'window' as const : null);
  const fuellung = new Map<number, number>(), erledigt = new Set<number>();
  for (const id of alle('IFCRELFILLSELEMENT')) { const z = zeile(id); fuellung.set(nummern(z.RelatingOpeningElement)[0], nummern(z.RelatedBuildingElement)[0]); }
  const oeffnungen: IfcOeffnung[] = [];
  for (const id of alle('IFCRELVOIDSELEMENT')) {
    const z = zeile(id), w = istWand.get(nummern(z.RelatingBuildingElement)[0]), loch = nummern(z.RelatedOpeningElement)[0], f = fuellung.get(loch);
    if (!w) continue;
    let n = netz(loch);
    if (!n.d.length && f != null) n = netz(f);
    if (!n.d.length) continue;
    if (f != null) erledigt.add(f);
    oeffnungen.push({ wand: w.id, g: w.g, art: art(f), netz: n });
  }
  for (const id of [...tueren, ...fenster]) {
    if (erledigt.has(id)) continue;
    const n = netz(id);
    if (n.d.length) oeffnungen.push({ wand: null, g: geschossVon(id), art: art(id), netz: n });
  }

  const raeume = alle('IFCSPACE').map((id): IfcRaum => { const z = zeile(id); return { g: geschossVon(id), name: text(z.LongName) || text(z.Name), netz: netz(id) }; }).filter((r) => r.netz.d.length);

  // Elektrogeräte: erst nach Klasse, dann nach Typ, zuletzt am Namen
  const typVon = new Map<number, Zeile>();
  for (const id of alle('IFCRELDEFINESBYTYPE')) { const z = zeile(id), t = nummern(z.RelatingType)[0]; if (t != null) { const typ = zeile(t); for (const k of nummern(z.RelatedObjects)) typVon.set(k, typ); } }
  const klasse = (z: Zeile) => (api.GetNameFromTypeCode(z.type) ?? '').toUpperCase();
  const geraete: IfcGeraet[] = [], verwendet = new Set<number>();
  let schwach = 0;
  const kandidaten = new Set([...Object.keys(KLASSEN), 'IFCDISTRIBUTIONFLOWELEMENT', 'IFCBUILDINGELEMENTPROXY'].flatMap(alle));
  for (const id of kandidaten) {
    const z = zeile(id), t = typVon.get(id), name = text(z.Name) || (t ? text(t.Name) : ''), woerter = [name, text(z.ObjectType), t ? text(t.Name) : ''].join(' ');
    const typKlasse = t ? klasse(t).replace(/TYPE$/, '') : '', sorte = String(wert(z.PredefinedType) ?? (t && wert(t.PredefinedType)) ?? '').toUpperCase();
    let a: IfcArt | undefined = KLASSEN[klasse(z)] ?? KLASSEN[typKlasse], geraten = false;
    if (!a && !KEIN_ELEKTRO.test(woerter)) { a = NAMEN.find(([, r]) => r.test(woerter))?.[0]; geraten = !!a; }
    if (!a && !SCHWACHSTROM.test(woerter)) continue;
    if ((a === 'socket' && (/DATA|AUDIO|COMM|TELEPHONE/.test(sorte) || SCHWACHSTROM.test(woerter))) || !a) {
      if (/dose|outlet|anschluss|socket/i.test(woerter) || a) { schwach++; verwendet.add(id); }
      continue;
    }
    const n = netz(id), p = n.d.length ? mitte(n) : ort(id);
    if (!p) continue;
    verwendet.add(id);
    // CAD-Programme hängen oft eine Nummer an: „Steckdose:Standard:123456“
    geraete.push({ g: geschossVon(id), art: a, name: name.replace(/:\d+$/, '').slice(0, 40), ort: p, geraten });
  }
  if (schwach) hinweise.push(`${schwach} ${schwach === 1 ? 'Daten-, Telefon- oder Antennendose' : 'Daten-, Telefon- und Antennendosen'} nicht übernommen, die App plant bisher nur Starkstrom.`);

  const vorlage: IfcVorlage[] = [], gesehen = new Set<number>();
  for (const [ebene, typen] of EBENEN) for (const id of typen.flatMap(alle)) {
    if (gesehen.has(id) || verwendet.has(id)) continue;
    gesehen.add(id);
    const n = netz(id);
    if (n.d.length) {
      const e = typVon.has(id) && klasse(typVon.get(id)!) === 'IFCSANITARYTERMINALTYPE' ? 'Sanitär' : ebene;
      vorlage.push({ g: geschossVon(id), ebene: e, z: Math.min(...grenzen(n.p.map((p) => p[2]))), linien: kanten(n) });
    }
  }
  if (weit) hinweise.push('Das Modell liegt weit vom Nullpunkt entfernt, Maße können dadurch ungenau sein. Bitte Wandlängen prüfen.');
  const bau = alle('IFCBUILDING')[0], b = bau != null ? zeile(bau) : null;
  return { name: b ? text(b.LongName) || text(b.Name) : '', geschosse, waende, oeffnungen, raeume, geraete, vorlage, hinweise };
}

/** Kleinster und größter Wert, auch für sehr lange Listen */
export function grenzen(l: number[]): [number, number] {
  let a = Infinity, b = -Infinity;
  for (const x of l) { if (x < a) a = x; if (x > b) b = x; }
  return [a, b];
}
export function mitte(n: Netz): [number, number, number] {
  return [0, 1, 2].map((i) => { const [a, b] = grenzen(n.p.map((p) => p[i])); return (a + b) / 2; }) as [number, number, number];
}

type P3 = Netz['p'][number];
/** Normale eines Dreiecks, null bei verschwindender Fläche */
export function normale(a: P3, b: P3, c: P3): P3 | null {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n: P3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
  return l > 1e-9 ? [n[0] / l, n[1] / l, n[2] / l] : null;
}
const eckname = (p: ArrayLike<number>) => `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)}`;

/** Sichtbare Kanten von oben; sehr feine Bauteile nur als Rechteck */
function kanten(n: Netz): Linie[] {
  const an = new Map<string, { a: P3; b: P3; n: P3[] }>();
  for (const [i, j, k] of n.d) {
    const e = [n.p[i], n.p[j], n.p[k]], f = normale(e[0], e[1], e[2]);
    if (!f) continue;
    for (let s = 0; s < 3; s++) {
      const a = e[s], b = e[(s + 1) % 3], x = eckname(a) + ',' + Math.round(a[2] * 1000), y = eckname(b) + ',' + Math.round(b[2] * 1000), key = x < y ? x + '|' + y : y + '|' + x;
      const v = an.get(key);
      if (v) v.n.push(f); else an.set(key, { a, b, n: [f] });
    }
  }
  const linien = new Map<string, Linie>();
  for (const { a, b, n: f } of an.values()) {
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.03) continue;
    if (f.length === 2 && Math.abs(f[0][0] * f[1][0] + f[0][1] * f[1][1] + f[0][2] * f[1][2]) > 0.95) continue;
    const x = eckname(a), y = eckname(b);
    linien.set(x < y ? x + '|' + y : y + '|' + x, [a[0], a[1], b[0], b[1]]);
  }
  if (linien.size <= 300) return [...linien.values()];
  const [x0, x1] = grenzen(n.p.map((p) => p[0])), [y0, y1] = grenzen(n.p.map((p) => p[1]));
  return [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
}

/** Umriss der Bodenfläche eines Raums; null, wenn er sich nicht sicher bestimmen lässt */
export function umriss(n: Netz): Punkt[] | null {
  const boden = grenzen(n.p.map((p) => p[2]))[0], rand = new Map<string, [Punkt, Punkt]>();
  let summe = 0;
  for (const [i, j, k] of n.d) {
    const e = [n.p[i], n.p[j], n.p[k]], f = normale(e[0], e[1], e[2]);
    if (!f || Math.abs(f[2]) < 0.98 || e.some((p) => p[2] > boden + 0.05)) continue;
    let p = e.map((q): Punkt => [q[0], q[1]]);
    if (flaeche(p) < 0) p = p.reverse();
    summe += flaeche(p);
    for (let s = 0; s < 3; s++) {
      const a = p[s], b = p[(s + 1) % 3], hin = eckname(a) + '|' + eckname(b), her = eckname(b) + '|' + eckname(a);
      if (!rand.delete(her)) rand.set(hin, [a, b]);
    }
  }
  const ab = new Map([...rand.values()].map((k) => [eckname(k[0]), k]));
  let bester: Punkt[] = [];
  while (ab.size) {
    const p: Punkt[] = [];
    let k = ab.values().next().value;
    while (k && ab.delete(eckname(k[0]))) { p.push(k[0]); k = ab.get(eckname(k[1])); }
    if (Math.abs(flaeche(p)) > Math.abs(flaeche(bester))) bester = p;
  }
  // Ecken auf einer geraden Strecke weglassen
  const ecken = bester.filter((b, i) => {
    const a = bester[(i + bester.length - 1) % bester.length], c = bester[(i + 1) % bester.length];
    return Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > 1e-4;
  });
  // Räume mit Innenhof oder lückenhafte Netze: der Umriss darf größer sein als der Boden, nie kleiner
  return ecken.length > 2 && summe > 0.2 && flaeche(ecken) > summe * 0.98 ? ecken : null;
}
