/** Liest Produktdaten der Hersteller: eigene JSON-Form, BMEcat mit ETIM-Merkmalen, CSV. Ohne DOM, läuft auch in Tests. */
import { katalogLesen, type Katalog, type Produkt, type Produktart } from '../modell/katalog';
import type { Kennlinie } from '../modell/typen';

export const KATALOG_MAX = 60e6;
export function katalogAusDatei(name: string, inhalt: string): Katalog {
  const t = inhalt.replace(/^\uFEFF/, '').trimStart();
  if (t.startsWith('{')) { try { return katalogLesen(JSON.parse(t)); } catch (e) { throw e instanceof SyntaxError ? Error('Die Datei ist kein gültiges JSON.') : e; } }
  return katalogLesen(t.startsWith('<') ? bmecat(name, t) : csv(name, t));
}

const ZEICHEN: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const klartext = (t: string) => t.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1').replace(/&(?:#(\d{1,6})|#x([\da-f]{1,5})|(\w+));/gi, (m, d, x, n) => (d || x ? String.fromCodePoint(Math.min(0x10ffff, d ? +d : parseInt(x, 16))) : ZEICHEN[n] ?? m)).replace(/\s+/g, ' ').trim();
/** Inhalte aller Elemente eines Namens; verschachtelte gleichen Namens gibt es in BMEcat nicht */
function* elemente(t: string, name: string): Generator<string> {
  const auf = new RegExp(`<${name}(?:\\s[^>]*)?>`, 'g'), zu = `</${name}>`;
  for (let m = auf.exec(t); m; m = auf.exec(t)) {
    if (m[0].endsWith('/>')) continue;
    const ende = t.indexOf(zu, auf.lastIndex);
    if (ende < 0) return;
    yield t.slice(auf.lastIndex, ende);
    auf.lastIndex = ende + zu.length;
  }
}
const erstes = (t: string, ...namen: string[]) => { for (const n of namen) for (const x of elemente(t, n)) { const k = klartext(x); if (k) return k; } return ''; };
const zahlAus = (t: string) => { const v = parseFloat(t.replace(',', '.')); return Number.isFinite(v) ? v : undefined; };

/** ETIM-Klasse der Leitungsschutzschalter; weitere Klassen übernimmt die App erst, wenn ihre Merkmale gesichert sind */
const KLASSEN: Record<string, Produktart> = { EC000042: 'ls' };
function bmecat(name: string, t: string) {
  if (!/<BMECAT[\s>]/.test(t)) throw Error('Die XML-Datei ist kein BMEcat.');
  const produkte: Produkt[] = [], lieferant = erstes(t.slice(0, 20_000), 'SUPPLIER_NAME');
  for (const tag of ['PRODUCT', 'ARTICLE']) for (const a of elemente(t, tag)) {
    const art = KLASSEN[erstes(a, 'REFERENCE_FEATURE_GROUP_ID')];
    if (!art) continue;
    const merkmale = new Map([...elemente(a, 'FEATURE')].map((f) => [erstes(f, 'FNAME'), erstes(f, 'FVALUE')])), titel = erstes(a, 'DESCRIPTION_SHORT'), nr = erstes(a, 'MANUFACTURER_PID', 'MANUFACTURER_AID', 'SUPPLIER_PID', 'SUPPLIER_AID');
    // Die Kennlinie steht verlässlich nur im Text, etwa „B16“, „B 16A“ oder „16A B“
    const kurz = /\b([BCD])[- ]?(\d{1,3})\b/.exec(titel), kennlinie = (kurz?.[1] ?? /\b([BCD])(?:-Char|\b)/.exec(titel)?.[1]) as Kennlinie | undefined;
    const In = zahlAus(merkmale.get('EF000227') ?? '') ?? (kurz ? +kurz[2] : undefined), pole = zahlAus(merkmale.get('EF008618') ?? '') ?? zahlAus(/(\d)[- ]?(?:polig|P\b)/.exec(titel)?.[1] ?? ''), kA = zahlAus(/(\d+(?:,\d)?) ?kA/i.exec(titel)?.[1] ?? '');
    if (!In || !nr) continue;
    produkte.push({ h: (erstes(a, 'MANUFACTURER_NAME') || lieferant || 'Unbekannt').slice(0, 60), r: (erstes(a, 'MANUFACTURER_TYPE_DESCR') || /^[A-Z]{2,4}/.exec(nr)?.[0] || 'ohne Reihe').slice(0, 60), art, In, ...(kennlinie ? { kennlinie } : {}), ...(pole ? { pole } : {}), ...(kA ? { kA } : {}), nr: nr.slice(0, 60), ...(titel ? { name: titel.slice(0, 200) } : {}) });
  }
  if (!produkte.length) throw Error('In der BMEcat-Datei stehen keine Leitungsschutzschalter mit ETIM-Klasse EC000042.');
  return { quelle: `BMEcat ${name}`.slice(0, 200), produkte, tabellen: [] };
}

/** Kopfzeile: hersteller;reihe;art;in und wahlweise kennlinie;pole;ka;te;nr;name */
function csv(name: string, t: string) {
  const zeilen = t.split(/\r?\n/).filter((z) => z.trim()), trenner = zeilen[0]?.includes(';') ? ';' : ',', teile = (z: string) => [...z.matchAll(new RegExp(`(?:^|${trenner})(?:"((?:[^"]|"")*)"|([^${trenner}]*))`, 'g'))].map((m) => (m[1]?.replaceAll('""', '"') ?? m[2] ?? '').trim());
  const kopf = teile(zeilen[0] ?? '').map((k) => k.toLowerCase());
  if (!['hersteller', 'reihe', 'art', 'in'].every((k) => kopf.includes(k))) throw Error('Nicht erkannt. Möglich sind die Katalogdatei der App, BMEcat oder CSV mit den Spalten hersteller, reihe, art und in.');
  const produkte = zeilen.slice(1).map((z, i) => {
    const w = teile(z), g = (k: string) => w[kopf.indexOf(k)] ?? '', n = (k: string) => (g(k) ? zahlAus(g(k)) : undefined), In = n('in');
    if (In == null) throw Error(`Zeile ${i + 2}: Der Nennstrom ist keine Zahl.`);
    return { h: g('hersteller'), r: g('reihe'), art: g('art').toLowerCase(), In, ...(g('kennlinie') ? { kennlinie: g('kennlinie').toUpperCase() } : {}), pole: n('pole'), kA: n('ka'), te: n('te'), ...(g('nr') ? { nr: g('nr') } : {}), ...(g('name') ? { name: g('name') } : {}) };
  });
  return { quelle: `CSV ${name}`.slice(0, 200), produkte, tabellen: [] };
}
