/**
 * Strenge Prüfung fremder Projektdaten. Es entsteht ein neues Objekt, das nur
 * bekannte Felder mit den richtigen Typen enthält; alles andere führt zum Fehler
 * oder fällt weg. Die Oberfläche setzt Zahlen und IDs direkt in SVG ein und
 * verlässt sich darauf.
 */
import type { Bauform } from './typen';
import type { Tageseintrag } from './typen';
import type { Faser, Netzkabel, Schirm } from './typen';
import { DOSENKAT, FASERN, LEITUNGSKAT, SCHIRME } from './datennetz';
import { SYSTEMARTEN } from './smarthome';
import type { Angebot, Einheit, Schutz, Durchgang, Kanal, NetzArt, Netzgeraet, Netzleitung, Raumnutzung, AnmeldeStand, Antrieb, Anmeldung, Energie, EnergieArt, Anlaufart, Aussenleiter, Baustatus, Befund, Belegung, Beschriftung, Einbau, Geraet, GeraeteVorlage, Geraetewerte, Geschoss, Hausanschluss, Kennlinie, KreisVorgaben, Leitung, Motor, Netzform, Oeffnung, Projekt, Projektart, Protokoll, ProtokollArt, Punkt, Unterschrift, Rechteck, Schaltgruppe, SchaltungsArt, Steigpunkt, Verlegeart, Vorlage, Wand, Raumart, Trasse } from './typen';
import { aufNeuenStand } from './geschosse';
import { ANMELDESTAND, ENERGIE } from './energie';
import { NETZ, NUTZUNGEN } from './netz';
import { istLink } from './grossgeraete';
import { RAUMARTEN } from './raumarten';
import { DATENMESSUNGEN, ERGEBNISSE, MESSUNGEN } from './protokoll';

type Obj = Record<string, unknown>;
const fehler = (was: string): never => { throw new DatenFehler(`Ungültige Projektdaten: ${was}`); };
export class DatenFehler extends Error {}
/** JJJJ-MM-TT und ein Tag, den es gibt. An allen anderen scheitert später die Datenbank. */
export const istTag = (v: unknown): v is string => typeof v === 'string' && /^(?!0000)\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);

const obj = (v: unknown, was: string): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : fehler(was));
const zahl = (v: unknown, was: string, min = -1e5, max = 1e5) => (typeof v === 'number' && v >= min && v <= max ? v : fehler(was));
const ganz = (v: unknown, was: string, min = 0, max = 1e9) => (Number.isInteger(v) ? zahl(v, was, min, max) : fehler(was));
const text = (v: unknown, was: string, max = 200) => (typeof v === 'string' && v.length <= max ? v : fehler(was));
const einer = <T extends string | number>(v: unknown, werte: readonly T[], was: string): T => (werte.includes(v as T) ? (v as T) : fehler(was));
const liste = <T>(v: unknown, was: string, f: (x: unknown) => T, max = 5000): T[] => (Array.isArray(v) && v.length <= max ? v.map(f) : fehler(was));
const punkt = (v: unknown, was: string): Punkt => (Array.isArray(v) && v.length === 2 ? [zahl(v[0], was), zahl(v[1], was)] : fehler(was));
/** Nimmt ein freiwilliges Feld nur auf, wenn es gesetzt ist */
const optional = <K extends string, T>(o: Obj, k: K, f: (v: unknown) => T): { [P in K]?: T } => (o[k] == null ? {} : ({ [k]: f(o[k]) } as { [P in K]?: T }));

const wandLesen = (x: unknown): Wand => {
  const o = obj(x, 'Wand'), w = { id: ganz(o.id, 'Wand'), g: ganz(o.g, 'Wand'), a: punkt(o.a, 'Wand'), b: punkt(o.b, 'Wand'), ...optional(o, 't', (v) => zahl(v, 'Wanddicke', 0.01, 2)), ...optional(o, 'bau', (v) => einer(v, ['neu', 'abbruch'] as const, 'Wand')), ...(o.brand === true ? { brand: true as const } : {}), ...optional(o, 'bauform', (v) => einer<Bauform>(v, ['mauer', 'beton', 'hohl', 'holz', 'vorwand', 'auf'], 'Wand')), ...(o.tragend === true ? { tragend: true as const } : {}) };
  return Math.hypot(w.a[0] - w.b[0], w.a[1] - w.b[1]) > 0 ? w : fehler('Wand ohne Länge');
};
const hoehenLesen = (v: unknown): [number, number] => {
  const [a, b, ...rest] = liste(v, 'Öffnung', (x) => zahl(x, 'Öffnung', 0, 100), 2);
  return a < b && !rest.length ? [a, b] : fehler('Öffnung ohne Höhe');
};
const umrissLesen = (v: unknown): Punkt[] => {
  const p = liste(v, 'Raum', (x) => punkt(x, 'Raum'), 1000);
  return p.length > 2 ? p : fehler('Raum');
};
const oeffnungLesen = (x: unknown): Oeffnung => {
  const o = obj(x, 'Öffnung');
  return { id: ganz(o.id, 'Öffnung'), t: einer(o.t, ['door', 'window'] as const, 'Öffnung'), w: ganz(o.w, 'Öffnung'), s: zahl(o.s, 'Öffnung'), l: zahl(o.l, 'Öffnung', 0, 100), ...optional(o, 'z', hoehenLesen) };
};
const fiAnzahlLesen = (v: unknown) => ganz(v, 'Anzahl der FI', 1, 50);
const reihenLesen = (v: unknown) => ganz(v, 'Reihen', 1, 100);
const elektrischLesen = (o: Obj, was: string) => ({
  ...optional(o, 'name', (v) => text(v, was)), ...optional(o, 'p', (v) => zahl(v, was, 0, 1e6)),
  ...optional(o, 'ph', (v) => einer(v, [1, 2, 3] as const, was)), ...optional(o, 'cos', (v) => zahl(v, was, 0.01, 1)),
  ...optional(o, 'ip', (v) => (typeof v === 'string' && /^[0-6X][0-9X]$/.test(v) ? v : fehler('Schutzart'))), ...optional(o, 'sk', (v) => einer(v, [1, 2, 3] as const, was)),
});
const motorLesen = (x: unknown): Motor => {
  const o = obj(x, 'Motor'), was = 'Motor';
  return {
    ...optional(o, 'eta', (v) => zahl(v, was, 0.01, 1)), ...optional(o, 'I', (v) => zahl(v, was, 0.01, 10000)), ...optional(o, 'k', (v) => zahl(v, was, 1, 100)),
    ...optional(o, 'start', (v) => einer<Anlaufart>(v, ['direkt', 'stern', 'sternv', 'sanft', 'fu'], was)), ...optional(o, 'schutz', (v) => einer(v, ['schalter', 'eingebaut'] as const, was)),
  };
};
const energieLesen = (x: unknown): Energie => {
  const o = obj(x, 'Energie'), was = 'Energie', z = (max: number) => (v: unknown) => zahl(v, was, 0, max);
  return {
    art: einer<EnergieArt>(o.art, Object.keys(ENERGIE) as EnergieArt[], was), ...optional(o, 'rang', (v) => ganz(v, was, 1, 99)), ...optional(o, 'steuer', z(1000)), ...(o.dc === true ? { dc: true as const } : {}),
    ...optional(o, 'heizstab', z(1e5)), ...optional(o, 'verbindung', z(1000)), ...optional(o, 'kwp', z(1000)), ...optional(o, 'strings', (v) => ganz(v, was, 1, 100)), ...optional(o, 'dcl', z(1000)), ...optional(o, 'module', (v) => ganz(v, was, 1, 100)), ...optional(o, 'uoc', z(1000)), ...optional(o, 'ump', z(1000)), ...optional(o, 'isc', z(1000)), ...optional(o, 'imp', z(1000)),
    ...optional(o, 'tk', z(5)), ...optional(o, 'umax', z(5000)), ...optional(o, 'umin', z(5000)), ...optional(o, 'iein', z(1000)), ...optional(o, 'dcq', z(1000)), ...optional(o, 'notlast', z(1e6)),
    ...optional(o, 'richtung', (v) => text(v, was, 80)), ...optional(o, 'kwh', z(10000)), ...(o.ersatz === true ? { ersatz: true as const } : {}), ...optional(o, 'geklaert', (v) => liste(v, was, (y) => text(y, was, 20), 20)),
  };
};
const antriebLesen = (x: unknown): Antrieb => {
  const o = obj(x, 'Antrieb');
  return { art: einer(o.art, ['rollladen', 'jalousie', 'markise'] as const, 'Antrieb'), ...(o.rettung === true ? { rettung: true as const } : {}), ...(o.hand === true ? { hand: true as const } : {}) };
};
const anmeldungenLesen = (x: unknown): Record<string, Anmeldung> => Object.fromEntries(Object.entries(obj(x, 'Anmeldungen')).slice(0, 50).map(([k, v]) => {
  const o = obj(v, 'Anmeldung'), was = 'Anmeldung';
  return [/^[A-Za-z]{1,20}$/.test(k) ? k : fehler(was), {
    stand: einer<AnmeldeStand>(o.stand, Object.keys(ANMELDESTAND) as AnmeldeStand[], was), ...optional(o, 'datum', (y) => (istTag(y) ? y : fehler(was))),
    ...optional(o, 'text', (y) => text(y, was, 500)), ...optional(o, 'fotos', (y) => liste(y, was, vorlagenId, 20)),
  }];
}));
const werteLesen = (o: Obj, was: string): Geraetewerte => ({
  ...elektrischLesen(o, was), ...optional(o, 'typ', (v) => text(v, was)),
  ...optional(o, 'link', (v) => { const l = text(v, was, 500); return istLink(l) ? l : fehler('Webadresse'); }),
  ...(o.eigen === true ? { eigen: true as const } : {}), ...(o.dauer === true ? { dauer: true as const } : {}), ...(o.steck === true ? { steck: true as const } : {}),
  ...optional(o, 'fi', (v) => einer(v, ['A', 'F', 'B'] as const, was)), ...optional(o, 'motor', motorLesen), ...optional(o, 'energie', energieLesen), ...optional(o, 'antrieb', antriebLesen),
});
/** Vorlage einer Firma, die ID vergibt die Ablage */
export function geraeteVorlageLesen(x: unknown): Omit<GeraeteVorlage, 'id'> {
  const o = obj(x, 'Vorlage'), name = text(o.name, 'Name der Vorlage', 40).trim();
  return { ...werteLesen(o, 'Vorlage'), name: name || fehler('Name der Vorlage'), ...optional(o, 'h', (v) => zahl(v, 'Vorlage', 0, 100)) };
}
const statusLesen = (o: Record<string, unknown>) => optional(o, 'status', (v) => einer<Baustatus>(v, ['bestand', 'aendern', 'rueckbau', 'vermutet'], 'Status'));
const geraetLesen = (x: unknown): Geraet => {
  const o = obj(x, 'Gerät'), was = 'Gerät', elektrisch = o.t === 'big' ? werteLesen(o, was) : elektrischLesen(o, was);
  if (o.t === 'lamp') return { id: ganz(o.id, was), t: 'lamp', g: ganz(o.g, was), x: zahl(o.x, was), y: zahl(o.y, was), ...optional(o, 'h', (v) => zahl(v, was, 0, 100)), ...elektrisch, ...statusLesen(o) };
  return {
    id: ganz(o.id, was), t: einer(o.t, ['socket', 'switch', 'big', 'board', 'sub', 'dose'] as const, was), w: ganz(o.w, was), s: zahl(o.s, was),
    d: einer(o.d, [1, -1] as const, was), h: zahl(o.h, was, 0, 100), ...elektrisch, ...statusLesen(o),
    ...(o.t === 'big' ? optional(o, 'vorrang', (v) => ganz(v, was)) : {}),
    ...(o.t === 'socket' ? optional(o, 'fach', (v) => ganz(v, was, 2, 5)) : {}),
    ...(o.t === 'sub' ? { ...optional(o, 'belegung', belegungLesen), ...optional(o, 'reihen', reihenLesen), ...optional(o, 'fiAnzahl', fiAnzahlLesen), ...(o.erdung === true ? { erdung: true as const } : {}), ...optional(o, 'einheit', (v) => ganz(v, was)) } : {}),
  };
};
const vorgabenLesen = (x: unknown): KreisVorgaben => {
  const o = obj(x, 'Vorgaben'), was = 'Vorgaben', z = (v: unknown) => zahl(v, was, 0, 1000);
  return {
    ...optional(o, 'A', z), ...optional(o, 'In', z), ...optional(o, 'verlegeart', (v) => einer<Verlegeart>(v, ['A2', 'B2', 'C'], was)),
    ...optional(o, 'temp', z), ...optional(o, 'haeufung', z), ...optional(o, 'gleich', (v) => zahl(v, was, 0, 1)),
    ...optional(o, 'kennlinie', (v) => einer<Kennlinie>(v, ['B', 'C', 'D'], was)), ...(o.afdd === true ? { afdd: true as const } : {}),
  };
};
const leitungLesen = (x: unknown): Leitung => {
  const o = obj(x, 'Leitung');
  return { id: ganz(o.id, 'Leitung'), a: ganz(o.a, 'Leitung'), b: ganz(o.b, 'Leitung'), ...optional(o, 'nr', (v) => text(v, 'Leitung', 20)), ...optional(o, 'kreis', vorgabenLesen), ...optional(o, 'via', (v) => liste(v, 'Leitung', (x) => { const q = obj(x, 'Leitung'); return { w: ganz(q.w, 'Leitung'), s: zahl(q.s, 'Leitung', 0), z: einer(q.z, ['o', 'u'] as const, 'Leitung') }; }, 20)), ...statusLesen(o) };
};
const rechteckLesen = (v: unknown): Rechteck => {
  const r = liste(v, 'Raum', (z) => zahl(z, 'Raum'), 4);
  return r.length === 4 ? (r as Rechteck) : fehler('Raum');
};
const beschriftungLesen = (x: unknown): Beschriftung => {
  const o = obj(x, 'Raum');
  return { id: ganz(o.id, 'Raum'), g: ganz(o.g, 'Raum'), x: zahl(o.x, 'Raum'), y: zahl(o.y, 'Raum'), name: text(o.name, 'Raum'), ...optional(o, 'pa', (v) => einer(v, ['ja', 'entfaellt'] as const, 'Raum')), ...optional(o, 'nutzung', (v) => einer<Raumnutzung>(v, Object.keys(NUTZUNGEN) as Raumnutzung[], 'Raum')), ...optional(o, 'r', rechteckLesen), ...optional(o, 'p', umrissLesen), ...optional(o, 'art', (v) => einer(v, Object.keys(RAUMARTEN) as Raumart[], 'Raumart')), ...optional(o, 'max', (v) => zahl(v, 'Raum', 1, 100000)) };
};
const netzLesen = (x: unknown): Netzgeraet => {
  const o = obj(x, 'Netzgerät'), was = 'Netzgerät';
  return {
    id: ganz(o.id, was), k: einer<NetzArt>(o.k, Object.keys(NETZ) as NetzArt[], was), ...optional(o, 'name', (v) => text(v, was)), ...statusLesen(o),
    ...(o.w != null ? { w: ganz(o.w, was), s: zahl(o.s, was), d: einer(o.d, [1, -1] as const, was), h: zahl(o.h, was, 0, 100) } : { g: ganz(o.g, was), x: zahl(o.x, was), y: zahl(o.y, was) }),
    ...(o.kamera === true ? { kamera: true as const } : {}), ...(o.geklaert === true ? { geklaert: true as const } : {}), ...(o.geerdet === true ? { geerdet: true as const } : {}),
    ...optional(o, 'ports', (v) => stueck(v, 4)), ...optional(o, 'panel', (v) => stueck(v, 96)), ...optional(o, 'panelLwl', (v) => stueck(v, 96)), ...optional(o, 'felder', (v) => stueck(v, 50)),
  };
};
const stueck = (v: unknown, max: number) => { const n = ganz(v, 'Anzahl'); return n >= 1 && n <= max ? n : fehler('Anzahl'); };
const katLesen = (v: unknown) => einer(v, LEITUNGSKAT, 'Kategorie'), schirmLesen = (v: unknown) => einer(v, Object.keys(SCHIRME) as Schirm[], 'Schirmung'), faserLesen = (v: unknown) => einer(v, Object.keys(FASERN) as Faser[], 'Faser');
const netzleitungLesen = (x: unknown): Netzleitung => {
  const o = obj(x, 'Netzleitung'), was = 'Netzleitung';
  return {
    id: ganz(o.id, was), a: ganz(o.a, was), b: ganz(o.b, was), ...optional(o, 'nr', (v) => text(v, was, 20)), ...statusLesen(o),
    ...optional(o, 'm', (v) => einer(v, ['lwl'] as const, was)), ...optional(o, 'kat', katLesen), ...optional(o, 'schirm', schirmLesen), ...optional(o, 'faser', faserLesen), ...optional(o, 'fasern', (v) => stueck(v, 288)), ...optional(o, 'n', (v) => stueck(v, 96)),
    ...optional(o, 'port', (v) => { const p = obj(v, was); return { ...optional(p, 'a', (y) => stueck(y, 9999)), ...optional(p, 'b', (y) => stueck(y, 9999)) }; }),
  };
};
const netzkabelLesen = (x: unknown): Netzkabel => { const o = obj(x, 'Leitungsarten'); return { kat: katLesen(o.kat), schirm: schirmLesen(o.schirm), dose: einer(o.dose, DOSENKAT, 'Kategorie'), faser: faserLesen(o.faser), fasern: stueck(o.fasern, 288) }; };
const kanalLesen = (x: unknown): Kanal => {
  const o = obj(x, 'Kanal'), was = 'Kanal', art = einer(o.art, ['rohr', 'kanal', 'rinne'] as const, was), m = liste(o.m, was, (v) => zahl(v, was, 1, 1000), 2);
  if (m.length !== (art === 'rohr' ? 1 : 2)) fehler(was);
  const k: Kanal = {
    id: ganz(o.id, was), art, m, ...optional(o, 'n', (v) => ganz(v, was)), ...(o.trenn === true ? { trenn: true as const } : {}), ...(o.unten === true ? { unten: true as const } : {}), ...optional(o, 'reserve', (v) => zahl(v, was, 0, 90)),
    ...(o.steig != null ? { steig: ganz(o.steig, was) } : { w: ganz(o.w, was), a: zahl(o.a, was), b: zahl(o.b, was) }),
  };
  return (k.n ?? 1) >= 1 && (k.steig != null || k.a! < k.b!) ? k : fehler(was);
};
const durchgangLesen = (x: unknown): Durchgang => {
  const o = obj(x, 'Durchführung'), was = 'Durchführung';
  return { an: ganz(o.an, was), ...optional(o, 'g', (v) => ganz(v, was)), art: einer(o.art, ['brandschott', 'abdichtung', 'luftdicht', 'ohne'] as const, was), ...optional(o, 'system', (v) => text(v, was, 300)), ...optional(o, 'fertig', (v) => text(v, was, 10)), ...optional(o, 'fotos', (v) => liste(v, was, vorlagenId, 20)) };
};
const schutzLesen = (x: unknown): Schutz => {
  const o = obj(x, 'Schutz'), was = 'Schutz';
  return {
    ...optional(o, 'erder', (v) => einer(v, ['fundament', 'ring', 'tiefe', 'alt'] as const, was)), ...optional(o, 'spd', (v) => einer(v, ['typ1', 'typ2', 'ohne'] as const, was)), ...optional(o, 'risiko', (v) => einer(v, ['afdd', 'ohne'] as const, was)),
    ...optional(o, 'pa', (v) => Object.fromEntries(Object.entries(obj(v, was)).filter(([k]) => /^[a-z]{1,20}$/.test(k)).map(([k, w]) => [k, einer(w, ['ja', 'nein'] as const, was)]))),
    ...optional(o, 'spdGrund', (v) => text(v, was, 300)), ...optional(o, 'risikoGrund', (v) => text(v, was, 300)), ...optional(o, 'spdUv', (v) => liste(v, was, (y) => ganz(y, was))),
  };
};
const einheitLesen = (x: unknown): Einheit => { const o = obj(x, 'Wohnung'), was = 'Wohnung'; return { id: ganz(o.id, was), name: text(o.name, was, 60), ...optional(o, 'zaehler', (v) => text(v, was, 40)) }; };
const einbauLesen = (x: unknown): Einbau => {
  const o = obj(x, 'Wanne oder Dusche'), was = 'Wanne oder Dusche', r = rechteckLesen(o.r);
  return { id: ganz(o.id, was), g: ganz(o.g, was), t: einer(o.t, ['wanne', 'dusche', 'becken', 'ofen'] as const, was), r: r[0] < r[2] && r[1] < r[3] ? r : fehler(was), ...(o.offen === true ? { offen: true as const } : {}) };
};
const trasseLesen = (x: unknown): Trasse => {
  const o = obj(x, 'Trasse'), was = 'Trasse';
  return { id: ganz(o.id, was), g: ganz(o.g, was), a: punkt(o.a, was), b: punkt(o.b, was), ...optional(o, 'tiefe', (v) => zahl(v, was, 0, 10)), ...(o.rohr === true ? { rohr: true as const } : {}), ...(o.mit === true ? { mit: true as const } : {}) };
};
const VORLAGE_ID = /^[\w-]{1,64}$/;
export const vorlagenId = (v: unknown) => (typeof v === 'string' && VORLAGE_ID.test(v) ? v : fehler('Vorlage'));
const vorlageLesen = (x: unknown): Vorlage => {
  const o = obj(x, 'Vorlage'), was = 'Vorlage';
  return {
    id: vorlagenId(o.id), k: einer(o.k, ['dxf', 'img', 'ifc'] as const, was), w: zahl(o.w, was, 0, 1e12), h: zahl(o.h, was, 0, 1e12),
    s: zahl(o.s, was, 0, 1e6), ...optional(o, 'o', (v): Punkt => { const l = liste(v, was, (x) => zahl(x, was, -1e12, 1e12)); return l.length === 2 ? [l[0], l[1]] : fehler(was); }), on: o.on === true, off: liste(o.off, was, (v) => text(v, was, 300)), ...(o.ok ? { ok: true } : {}),
  };
};
const geschossLesen = (x: unknown): Geschoss => {
  const o = obj(x, 'Geschoss');
  return { id: ganz(o.id, 'Geschoss'), name: text(o.name, 'Geschoss'), H: zahl(o.H, 'Raumhöhe', 1, 20), decke: zahl(o.decke, 'Decke', 0, 5), ...optional(o, 'bg', vorlageLesen) };
};
const steigLesen = (x: unknown): Steigpunkt => {
  const o = obj(x, 'Steigpunkt');
  return { id: ganz(o.id, 'Steigpunkt'), x: zahl(o.x, 'Steigpunkt'), y: zahl(o.y, 'Steigpunkt') };
};
const belegungLesen = (x: unknown): Belegung => {
  const o = obj(x, 'Belegung'), was = 'Belegung';
  return {
    fis: liste(o.fis, was, (y) => {
      const f = obj(y, was);
      return { id: ganz(f.id, was), In: zahl(f.In, was, 0, 1000), ...(f.selektiv === true ? { selektiv: true as const } : {}), kreise: liste(f.kreise, was, (k) => ganz(k, was)) };
    }, 500),
    leiter: Object.fromEntries(Object.entries(obj(o.leiter, was)).map(([k, v]) => [ganz(+k, was), einer<Aussenleiter>(v, [1, 2, 3], was)])),
  };
};
const uhrLesen = (x: unknown): NonNullable<Schaltgruppe['uhr']> => {
  const o = obj(x, 'Schaltung'), zeit = (v: unknown) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : fehler('Uhrzeit'));
  return { ...optional(o, 'an', zeit), ...optional(o, 'aus', zeit), ...(o.sonne === true ? { sonne: true as const } : {}) };
};
const knxLesen = (v: unknown) => { const n = ganz(v, 'KNX-Nummer'); return n >= 1 && n <= 255 ? n : fehler('KNX-Nummer'); };
const gruppeLesen = (x: unknown): Schaltgruppe => {
  const o = obj(x, 'Schaltung'), was = 'Schaltung', ids = (v: unknown) => {
    const l = liste(v, was, (y) => ganz(y, was), 500);
    return new Set(l).size === l.length ? l : fehler(was);
  };
  return {
    id: ganz(o.id, was), art: einer<SchaltungsArt>(o.art, ['aus', 'wechsel', 'kreuz', 'stromstoss', 'treppe', 'uhr', 'jalousie'], was), stellen: ids(o.stellen), lasten: ids(o.lasten),
    ...optional(o, 'halb', ids), ...optional(o, 'melder', ids), ...(o.dimmen === true ? { dimmen: true as const } : {}), ...optional(o, 'uhr', uhrLesen), ...optional(o, 'zeit', (v) => zahl(v, was, 0.1, 1000)),
    ...optional(o, 'steuerung', (v) => einer(v, ['bus', 'funk'] as const, was)), ...(o.dose === true && o.steuerung === undefined ? { dose: true as const } : {}),
    ...(o.dose === true || o.steuerung !== undefined ? optional(o, 'system', (v) => einer(v, SYSTEMARTEN, was)) : {}), ...(o.zentral === true ? { zentral: true as const } : {}), ...(o.waechter === true ? { waechter: true as const } : {}), ...optional(o, 'knx', knxLesen),
  };
};
const anschlussLesen = (x: unknown): Hausanschluss => {
  const o = obj(x, 'Hausanschluss'), was = 'Hausanschluss', z = (max: number) => (v: unknown) => zahl(v, was, 0.0001, max), t = (v: unknown) => text(v, was);
  return {
    ph: einer(o.ph, [1, 3] as const, was), ...optional(o, 'In', z(10000)), ...optional(o, 'sls', z(10000)), ...optional(o, 'kasten', t),
    ...optional(o, 'netz', (v) => einer<Netzform>(v, ['TN-C-S', 'TN-S', 'TT', 'IT'], was)), ...optional(o, 'pen', (v) => einer(v, ['hak', 'zaehler', 'verteiler'] as const, was)),
    ...optional(o, 'Zs', z(1000)), ...optional(o, 'Ik', z(1000)), ...optional(o, 'herkunft', (v) => einer(v, ['netzbetreiber', 'messung'] as const, was)), ...optional(o, 'RA', z(100000)),
    ...optional(o, 'l', z(10000)), ...optional(o, 'A', z(1000)), ...optional(o, 'verlegeart', (v) => einer<Verlegeart>(v, ['A2', 'B2', 'C'], was)), ...optional(o, 'gleich', z(1)),
    ...optional(o, 'wohnungen', (v) => ganz(v, was, 1, 500)), ...optional(o, 'zaehler', (v) => ganz(v, was, 1, 100)), ...optional(o, 'zaehlerplatz', t), ...optional(o, 'netzbetreiber', t),
  };
};
const befundLesen = (x: unknown): Befund => {
  const o = obj(x, 'Befund'), was = 'Befund';
  return {
    id: ganz(o.id, was), stufe: einer(o.stufe, ['gefahr', 'mangel', 'empfehlung', 'ok'] as const, was), text: text(o.text, was, 500), ...optional(o, 'an', (v) => ganz(v, was)),
    ...optional(o, 'frist', (v) => (istTag(v) ? v : fehler(was))), ...optional(o, 'entscheidung', (v) => text(v, was, 1000)), ...optional(o, 'wer', (v) => text(v, was)),
    ...optional(o, 'fotos', (v) => liste(v, was, vorlagenId, 20)),
    ...(o.erledigt === true ? { erledigt: true as const } : {}),
  };
};
const SCHLUESSEL = /^[\w-]{1,40}$/;
const tag = (v: unknown, was: string) => (istTag(v) ? v : fehler(was));
const paare = <T>(x: unknown, was: string, f: (v: unknown) => T, max = 1000): Record<string, T> => {
  const l = Object.entries(obj(x, was));
  return l.length > max || l.some(([k]) => !SCHLUESSEL.test(k)) ? fehler(was) : Object.fromEntries(l.map(([k, v]) => [k, f(v)]));
};
const unterschriftLesen = (x: unknown): Unterschrift => {
  const o = obj(x, 'Unterschrift'), was = 'Unterschrift';
  const zeit = text(o.zeit, was, 40), summe = text(o.summe, was, 64);
  if (Number.isNaN(Date.parse(zeit)) || !/^[0-9a-f]{64}$/.test(summe)) fehler(was);
  return { k: text(o.k, was, 40), name: text(o.name, was, 80), ...optional(o, 'quali', (v) => text(v, was, 120)), zeit, striche: liste(o.striche, was, (s) => liste(s, was, (v) => ganz(v, was, -50, 1050), 4000), 200), summe };
};
const protokollLesen = (x: unknown): Protokoll => {
  const o = obj(x, 'Protokoll'), was = 'Protokoll';
  return {
    id: ganz(o.id, was), art: einer<ProtokollArt>(o.art, ['pruefung', 'wiederholung', 'arbeit', 'abnahme', 'uebergabe', 'bestand', 'daten'], was), datum: tag(o.datum, was), angaben: paare(o.angaben, was, (v) => text(v, was, 2000), 30),
    punkte: paare(o.punkte, was, (v) => { const p = obj(v, was); return { e: einer(p.e, Object.keys(ERGEBNISSE) as (keyof typeof ERGEBNISSE)[], was), ...optional(p, 'text', (t) => text(t, was, 500)) }; }, 100),
    ...optional(o, 'kreise', (v) => liste(v, was, (i) => ganz(i, was), 1000)),
    ...optional(o, 'strecken', (v) => liste(v, was, (i) => { const k = text(i, was, 40); return SCHLUESSEL.test(k) ? k : fehler(was); }, 5000)),
    ...optional(o, 'messung', (v) => paare(v, was, (y) => {
      const m = obj(y, was), werte = paare(m.werte, was, (n) => zahl(n, was, -1000, 1e6), 20);
      if (Object.entries(werte).some(([k, n]) => !(Object.hasOwn(MESSUNGEN, k) || Object.hasOwn(DATENMESSUNGEN, k)) || (n < 0 && k !== 'reserve'))) fehler(was);
      return { werte, ...optional(m, 'drehfeld', (d) => einer(d, ['rechts', 'links'] as const, was)), ...optional(m, 'grund', (t) => text(t, was, 500)),
        ...optional(m, 'verdrahtung', (d) => einer(d, ['ok', 'fehler'] as const, was)), ...optional(m, 'geraet', (d) => einer(d, ['ok', 'mangel', 'ohne'] as const, was)) };
    }, 6000)),
    ...optional(o, 'messgeraete', (v) => liste(v, was, (y) => { const g = obj(y, was); return { name: text(g.name, was, 120), nr: text(g.nr, was, 80), bis: tag(g.bis, was) }; }, 20)),
    ...optional(o, 'maengel', (v) => liste(v, was, (y) => { const m = obj(y, was); return { text: text(m.text, was, 500), ...optional(m, 'frist', (f) => tag(f, was)) }; }, 200)),
    ...optional(o, 'korrektur', (v) => { const k = obj(v, was), id = text(k.id, was, 36); return { id: /^[0-9a-f-]{36}$/.test(id) ? id : fehler(was), nr: ganz(k.nr, was), grund: text(k.grund, was, 500) }; }),
    ...optional(o, 'unterschriften', (v) => liste(v, was, unterschriftLesen, 5)),
  };
};
const ARBEITSSCHRITTE = ['anzeichnen', 'dosen', 'leitungen', 'fotos', 'einbau', 'geprueft'] as const;
const tageseintragLesen = (x: unknown): Tageseintrag => {
  const o = obj(x, 'Bautagebuch'), was = 'Bautagebuch';
  return { datum: tag(o.datum, was), wer: text(o.wer, was), stunden: zahl(o.stunden, was, 0, 1000), text: text(o.text, was, 3000), ...optional(o, 'material', (v) => text(v, was, 1000)), ...(o.regie === true ? { regie: true as const } : {}) };
};
const angebotLesen = (x: unknown): Angebot => {
  const o = obj(x, 'Angebot'), was = 'Angebot';
  return {
    ...optional(o, 'nr', (v) => text(v, was, 40)), ...optional(o, 'datum', (v) => tag(v, was)), ...optional(o, 'gueltig', (v) => tag(v, was)),
    ...optional(o, 'satz', (v) => zahl(v, was, 0, 10000)), ...optional(o, 'aufschlag', (v) => zahl(v, was, 0, 1000)), ...optional(o, 'klein', (v) => zahl(v, was, 0, 100)), ...optional(o, 'ust', (v) => zahl(v, was, 0, 100)), ...optional(o, 'zeiten', preiseLesen),
    ...optional(o, 'zusatz', (v) => liste(v, was, (y) => { const z = obj(y, was); return { text: text(z.text, was, 300), menge: zahl(z.menge, was, 0, 1e6), einheit: text(z.einheit, was, 20), ...optional(z, 'preis', (p) => zahl(p, was, -1e6, 1e6)) }; }, 200)),
    ...optional(o, 'text', (v) => text(v, was, 3000)),
  };
};
const preiseLesen = (x: unknown) => Object.fromEntries(Object.entries(obj(x, 'Preise')).slice(0, 1000).map(([k, v]) => [text(k, 'Preise'), zahl(v, 'Preise', 0, 1e6)]));

export function projektLesen(x: unknown): Projekt {
  const o = obj(aufNeuenStand(x), 'Projekt');
  const S: Projekt = {
    name: text(o.name, 'Name'), geschosse: liste(o.geschosse, 'Geschosse', geschossLesen, 100), steig: liste(o.steig, 'Steigpunkte', steigLesen, 500), waste: zahl(o.waste, 'Zuschlag', 0, 100), n: ganz(o.n, 'Zähler'),
    walls: liste(o.walls, 'Wände', wandLesen), opens: liste(o.opens, 'Öffnungen', oeffnungLesen), devs: liste(o.devs, 'Geräte', geraetLesen),
    cables: liste(o.cables, 'Leitungen', leitungLesen), labels: liste(o.labels, 'Räume', beschriftungLesen), gruppen: liste(o.gruppen, 'Schaltungen', gruppeLesen, 1000), ...optional(o, 'knxNr', knxLesen),
    ...optional(o, 'netz', (v) => liste(v, 'Netzgeräte', netzLesen)), ...optional(o, 'netzleitungen', (v) => liste(v, 'Netzleitungen', netzleitungLesen)), ...optional(o, 'netzkabel', netzkabelLesen), ...(o.netzGetrennt === true ? { netzGetrennt: true as const } : {}),
    ...optional(o, 'schutz', schutzLesen), ...optional(o, 'einheiten', (v) => liste(v, 'Wohnungen', einheitLesen, 100)), ...optional(o, 'ausstattung', (v) => einer(v, [1, 2, 3] as const, 'Ausstattung')), ...(o.barrierefrei === true ? { barrierefrei: true as const } : {}),
    ...optional(o, 'kanaele', (v) => liste(v, 'Kanäle', kanalLesen)), ...optional(o, 'durchgaenge', (v) => liste(v, 'Durchführungen', durchgangLesen)), ...optional(o, 'hoehen', (v) => { const x = obj(v, 'Einbauhöhen'), hoehe = (h: unknown) => zahl(h, 'Einbauhöhe', 0.05, 20); return { ...optional(x, 'normal', hoehe), ...optional(x, 'arbeit', hoehe), ...optional(x, 'schalter', hoehe) }; }),
    ...optional(o, 'produkte', (v) => { const q = obj(v, 'Produkte'); return Object.fromEntries((['hak', 'sls', 'vor', 'ls'] as const).flatMap((k) => { if (q[k] == null) return []; const x = obj(q[k], 'Produkte'); return [[k, { h: text(x.h, 'Produkte'), r: text(x.r, 'Produkte') }]]; })); }),
    ...optional(o, 'tagebuch', (v) => liste(v, 'Bautagebuch', tageseintragLesen, 2000)), ...optional(o, 'arbeiten', (v) => Object.fromEntries(Object.entries(obj(v, 'Arbeitsstand')).slice(0, 1000).map(([k, l]) => [/^\d+$/.test(k) ? k : fehler('Arbeitsstand'), [...new Set(liste(l, 'Arbeitsstand', (s) => einer(s, ARBEITSSCHRITTE, 'Arbeitsstand'), 20))]]))), ...optional(o, 'gebinde', (v) => zahl(v, 'Ringlänge', 10, 5000)),
    ...optional(o, 'einbauten', (v) => liste(v, 'Einbauten', einbauLesen, 500)), ...optional(o, 'trassen', (v) => liste(v, 'Trassen', trasseLesen, 1000)),
    ...optional(o, 'art', (v) => einer<Projektart>(v, ['erweiterung', 'aenderung', 'teilneubau', 'sanierung', 'bestand'], 'Projektart')), ...(o.aufnahme === true ? { aufnahme: true as const } : {}),
    ...optional(o, 'rundgang', (v) => liste(v, 'Rundgang', (x) => text(x, 'Rundgang', 20), 1000)),
    ...optional(o, 'protokolle', (v) => liste(v, 'Protokolle', protokollLesen, 50)),
    ...optional(o, 'regelstand', (v) => { const x = obj(v, 'Regelstand'), summe = text(x.summe, 'Regelstand', 64); return { summe: /^[0-9a-f]{64}$/.test(summe) ? summe : fehler('Regelstand'), stand: tag(x.stand, 'Regelstand'), seit: tag(x.seit, 'Regelstand') }; }),
    ...optional(o, 'befunde', (v) => liste(v, 'Befunde', befundLesen, 2000)),
    ...(o.klemmen === 'abzweig' ? { klemmen: 'abzweig' as const } : {}), ...(o.nSchalter === true ? { nSchalter: true as const } : {}),
    ...optional(o, 'belegung', belegungLesen), ...optional(o, 'reihen', reihenLesen), ...optional(o, 'fiAnzahl', fiAnzahlLesen), ...(o.kreisart === 'raum' ? { kreisart: 'raum' as const } : {}), ...optional(o, 'anschluss', anschlussLesen),
    ...optional(o, 'lastmanagement', (v) => zahl(v, 'Lastmanagement', 0, 10000)), ...optional(o, 'anmeldungen', anmeldungenLesen),
    ...optional(o, 'kunde', (v) => text(v, 'Kunde')), ...optional(o, 'adresse', (v) => text(v, 'Adresse')), ...optional(o, 'preise', preiseLesen), ...optional(o, 'angebot', angebotLesen), ...optional(o, 'nord', (v) => zahl(v, 'Norden', 0, 360)),
    ...optional(o, 'aufmass', (v) => liste(v, 'Aufmaß', (x) => { const a = obj(x, 'Aufmaß'); return { key: text(a.key, 'Aufmaß'), name: text(a.name, 'Aufmaß', 200), einheit: text(a.einheit, 'Aufmaß', 20), menge: zahl(a.menge, 'Aufmaß', 0, 1e6) }; }, 1000)),
  };
  const ids = [S.geschosse, S.steig, S.walls, S.opens, S.devs, S.cables, S.labels, S.gruppen, S.befunde ?? [], S.einbauten ?? [], S.trassen ?? [], S.netz ?? [], S.netzleitungen ?? [], S.kanaele ?? [], S.einheiten ?? []].flatMap((l) => l.map((e) => e.id)), waende = new Set(S.walls.map((w) => w.id)), geraete = new Set(S.devs.map((d) => d.id));
  if (new Set(ids).size !== ids.length) fehler('doppelte ID');
  if (ids.some((id) => id > S.n)) fehler('Zähler zu klein');
  const knx = S.gruppen.flatMap((g) => g.knx ?? []);
  if (new Set(knx).size !== knx.length) fehler('doppelte KNX-Nummer');
  const geschosse = new Set(S.geschosse.map((g) => g.id));
  if (!geschosse.size || [...S.walls, ...S.labels, ...(S.einbauten ?? []), ...(S.trassen ?? []), ...(S.netz ?? []).filter((n) => n.w == null).map((n) => ({ g: n.g! })), ...S.devs.filter((d) => d.t === 'lamp')].some((e) => !geschosse.has(e.g))) fehler('Geschoss fehlt');
  // Verweise ins Leere würden die Darstellung abbrechen
  if (S.opens.some((e) => !waende.has(e.w)) || S.devs.some((d) => d.t !== 'lamp' && !waende.has(d.w)) || S.netz?.some((n) => n.w != null && !waende.has(n.w))) fehler('Wand fehlt');
  if (S.kanaele?.some((k) => (k.steig != null ? !S.steig.some((s) => s.id === k.steig) : !waende.has(k.w!)))) fehler('Wand fehlt');
  const netz = new Set([...geraete, ...(S.netz ?? []).map((n) => n.id)]);
  if (S.netzleitungen?.some((l) => !netz.has(l.a) || !netz.has(l.b) || l.a === l.b)) fehler('Netzgerät fehlt');
  if (S.cables.some((c) => !geraete.has(c.a) || !geraete.has(c.b))) fehler('Gerät fehlt');
  const art = new Map(S.devs.map((d) => [d.id, d.t]));
  if (S.gruppen.some((g) => g.stellen.some((id) => art.get(id) !== 'switch') || g.lasten.some((id) => !['lamp', 'socket', 'big'].includes(art.get(id)!)) || g.halb?.some((id) => !g.lasten.includes(id)) || g.melder?.some((id) => !g.stellen.includes(id)))) fehler('Schaltung');
  return S;
}

/** Inhalt einer Vorlage: ein JPEG oder Linien je Ebene */
export function vorlagenDateiLesen(x: unknown): { src: string } | { layers: Record<string, [number, number, number, number][]> } {
  const o = obj(x, 'Vorlage');
  if (o.src != null) return typeof o.src === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(o.src) ? { src: o.src } : fehler('Bild');
  const layers = Object.entries(obj(o.layers, 'Ebenen')).map(([k, v]) => [text(k, 'Ebene', 300), liste(v, 'Ebene', (l) => {
    const r = liste(l, 'Linie', (n) => zahl(n, 'Linie', -1e12, 1e12), 4);
    return r.length === 4 ? (r as [number, number, number, number]) : fehler('Linie');
  }, 500000)] as const);
  return { layers: Object.fromEntries(layers) };
}
