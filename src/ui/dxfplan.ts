/**
 * Installationsplan eines Geschosses als DXF. Zeichen, Leitungswege und Beschriftung kommen aus denselben Bausteinen wie der Ausdruck,
 * damit beide dasselbe zeigen. Maßstäblich, mit Ebenen zum Ausblenden und Zeichen als Blöcken.
 */
import type { Geraet, Geschoss, Leitung, NetzArt, Netzfamilie, Projekt, Punkt, Wand } from '../modell/typen';
import { anStelle, dicke, richtung } from '../modell/geometrie';
import { blickSicht } from '../modell/bestand';
import { geschossSicht, steigpunkte } from '../modell/geschosse';
import { alsGeraet, FAMILIEN, familieVon, mitNetz, NETZ } from '../modell/netz';
import { einsaetze, wand } from '../modell/projekt';
import type { Weg } from '../modell/leitungswege';
import { wandumriss } from '../modell/umriss';
import { dxfSchreiben, type CadEbene, type Element, type Form } from '../rechnen/dxf';
import { ANTRIEB, fachOrt, geraetText, GESCHALTET, leitungsZuege, netzSymbol, QUELLEN, raumMass, SCHALTER_SYMBOLE, STEIG, SYMBOLE, symbol, symbolOrt, symbolWinkel, trassenText, zeichenliste } from './grundriss';
import { kurz } from './hilfen';

export interface Plandaten {
  wege: Map<number, Weg | null>;
  netzwege: Map<number, Weg | null>;
  vonGeraet: Map<number, number>;
  vonLeitung: Map<number, number>;
  ip?: Map<number, { ip?: string }>;
  kreise: { nr: number; A: number; In: number }[];
  hinweis: string;
  /** JJJJ-MM-TT */
  datum: string;
  version: string;
}

/** Farben nach dem AutoCAD-Farbindex, in derselben Reihenfolge wie `FARBEN` */
const KREISFARBEN = [150, 32, 92, 200, 10, 132, 42, 170];
const kreisFarbe = (nr?: number) => (nr == null ? undefined : KREISFARBEN[nr % KREISFARBEN.length]);
const NETZEBENEN: Record<Netzfamilie, string> = { haupt: 'NETZ_HAUSANSCHLUSS', daten: 'NETZ_DATEN', tv: 'NETZ_FERNSEHEN', sprech: 'NETZ_SPRECHANLAGE', bus: 'NETZ_BUS', melder: 'NETZ_MELDER' };
const GERAETEEBENEN: Record<Geraet['t'], string> = { socket: 'ELT_STECKDOSE', switch: 'ELT_SCHALTER', lamp: 'ELT_LEUCHTE', big: 'ELT_GERAET', board: 'ELT_VERTEILER', sub: 'ELT_VERTEILER', dose: 'ELT_DOSE' };
/** Nur ASCII, weil nicht jedes Programm Umlaute in Ebenennamen verträgt */
const EBENEN: Record<string, CadEbene> = {
  WAND: { farbe: 7, staerke: 35 }, WAND_TRAGEND: { farbe: 7, staerke: 50 }, WAND_NEU: { farbe: 1, staerke: 35 }, WAND_ABBRUCH: { farbe: 42, strich: 'GESTRICHELT', aus: true },
  TUER_FENSTER: { farbe: 8 }, EINBAU: { farbe: 8 }, RAUM: { farbe: 8 }, AUSSEN: { farbe: 92, strich: 'GESTRICHELT' }, GRABEN: { farbe: 32, strich: 'STRICHPUNKT' },
  ELT_STECKDOSE: { farbe: 7 }, ELT_SCHALTER: { farbe: 7 }, ELT_LEUCHTE: { farbe: 7 }, ELT_GERAET: { farbe: 7 }, ELT_VERTEILER: { farbe: 7 }, ELT_DOSE: { farbe: 7 },
  ELT_LEITUNG: { farbe: 8, staerke: 25 }, ELT_TEXT: { farbe: 7 }, ELT_KANAL: { farbe: 8, strich: 'GESTRICHELT' }, ELT_STEIGPUNKT: { farbe: 7 }, ELT_RUECKBAU: { farbe: 1, strich: 'GESTRICHELT', aus: true },
  NETZ_HAUSANSCHLUSS: { farbe: 8 }, NETZ_DATEN: { farbe: 150 }, NETZ_FERNSEHEN: { farbe: 200 }, NETZ_SPRECHANLAGE: { farbe: 32 }, NETZ_BUS: { farbe: 92 }, NETZ_MELDER: { farbe: 10 },
  LEGENDE: { farbe: 7 }, HINWEIS: { farbe: 1 },
};

/* Zeichen des Plans als Blöcke */

const zahlen = (t: string) => (t.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
const merkmal = (t: string, n: string) => +(new RegExp(` ${n}="([^"]*)"`).exec(t)?.[1] ?? 0);

/** Kreisbogen zwischen zwei Punkten nach den Regeln von SVG */
function bogen([x0, y0]: Punkt, r: number, gross: number, rechts: number, [x1, y1]: Punkt): Form {
  const dx = (x1 - x0) / 2, dy = (y1 - y0) / 2, h = Math.hypot(dx, dy), R = Math.max(r, h), k = (Math.sqrt(R * R - h * h) / h) * (gross === rechts ? -1 : 1);
  const m: Punkt = [x0 + dx - dy * k, y0 + dy + dx * k], w = ([x, y]: Punkt) => (Math.atan2(y - m[1], x - m[0]) * 180) / Math.PI, a = w([x0, y0]), b = w([x1, y1]);
  return { t: 'bogen', m, r: R, von: rechts ? a : b, bis: rechts ? b : a };
}
/** Übersetzt die Zeichen aus `grundriss.ts`. Kennt nur, was dort vorkommt, und meldet alles andere. */
export function formenAusSvg(svg: string): Form[] {
  const r: Form[] = [];
  for (const [ganz, art] of svg.matchAll(/<(\w+)[^>]*>(?:[^<]*<\/text>)?/g)) {
    if (art === 'circle') r.push({ t: 'kreis', m: [merkmal(ganz, 'cx'), merkmal(ganz, 'cy')], r: merkmal(ganz, 'r') });
    else if (art === 'rect') { const x = merkmal(ganz, 'x'), y = merkmal(ganz, 'y'), b = merkmal(ganz, 'width'), h = merkmal(ganz, 'height'); r.push({ t: 'linie', p: [[x, y], [x + b, y], [x + b, y + h], [x, y + h]], zu: true }); }
    else if (art === 'text') r.push({ t: 'text', p: [0, 0], h: merkmal(ganz, 'font-size') * 0.7, text: ganz.replace(/<[^>]*>/g, '') });
    else if (art === 'path') pfad(/ d="([^"]*)"/.exec(ganz)![1], r);
    else throw Error(`Zeichen mit <${art}>`);
  }
  return r;
}
function pfad(d: string, r: Form[]) {
  let p: Punkt = [0, 0], zug: Punkt[] = [], griff: Punkt = p;
  const ende = (zu = false) => { if (zug.length > 1) r.push({ t: 'linie', p: zug, ...(zu ? { zu } : {}) }); zug = []; };
  const nach = (q: Punkt) => { if (!zug.length) zug = [p]; zug.push(q); p = q; };
  for (const [, c, werte] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const w = zahlen(werte), rel = c !== c.toUpperCase(), C = c.toUpperCase(), um = (i: number): Punkt => [w[i] + (rel ? p[0] : 0), w[i + 1] + (rel ? p[1] : 0)];
    if (C === 'M') { ende(); p = um(0); } else if (C === 'L') for (let i = 0; i < w.length; i += 2) nach(um(i));
    else if (C === 'H') nach([w[0] + (rel ? p[0] : 0), p[1]]); else if (C === 'V') nach([p[0], w[0] + (rel ? p[1] : 0)]);
    else if (C === 'A') { const q = um(5); ende(); r.push(bogen(p, w[0], w[3], w[4], q)); p = q; }
    else if (C === 'Q' || C === 'T') {
      const a = p, g: Punkt = C === 'Q' ? um(0) : [2 * p[0] - griff[0], 2 * p[1] - griff[1]], b = um(C === 'Q' ? 2 : 0);
      for (let i = 1; i <= 6; i++) { const t = i / 6, s = 1 - t; nach([s * s * a[0] + 2 * s * t * g[0] + t * t * b[0], s * s * a[1] + 2 * s * t * g[1] + t * t * b[1]]); }
      griff = g;
    } else if (C === 'Z') { const anfang = zug[0]; ende(true); p = anfang ?? p; } else throw Error(`Zeichen mit Befehl ${c}`);
  }
  ende();
}

const STEIGZEICHEN = `<circle r=".17"/>${STEIG}`, FARBLOS = '#000';
/** Feste Blocknamen, damit ein Betrieb die Zeichen im CAD durch seine eigenen ersetzen kann */
export const BLOECKE = new Map<string, string>([
  [SYMBOLE.socket, 'ELT_STECKDOSE'], [SYMBOLE.socket + GESCHALTET, 'ELT_STECKDOSE_GESCHALTET'], [SYMBOLE.lamp, 'ELT_LEUCHTE'], [SYMBOLE.big, 'ELT_GERAET'], [SYMBOLE.dose, 'ELT_ABZWEIGDOSE'],
  [SYMBOLE.board, 'ELT_HAUPTVERTEILER'], [SYMBOLE.sub, 'ELT_UNTERVERTEILER'], [ANTRIEB, 'ELT_ANTRIEB'], [QUELLEN.pv!, 'ELT_PHOTOVOLTAIK'], [QUELLEN.speicher!, 'ELT_SPEICHER'], [STEIGZEICHEN, 'ELT_STEIGPUNKT'],
  ...Object.entries(SCHALTER_SYMBOLE).map(([k, v]): [string, string] => [v, 'ELT_SCHALTER_' + k.toUpperCase()]),
  ...(Object.keys(NETZ) as NetzArt[]).map((k): [string, string] => [netzSymbol(k, FARBLOS), 'NETZ_' + k.toUpperCase()]),
]);
/** Die Netzzeichen tragen ihre Farbe im Bild, im CAD kommt sie von der Ebene */
const blockName = (bild: string) => BLOECKE.get(bild) ?? BLOECKE.get(bild.replace(/#[\da-f]{6}/gi, FARBLOS))!;

/* Plan */

/** Enger als auf dem Bildschirm, damit die Leitungen zwischen den Kanten einer dünnen Wand bleiben */
const VERSATZ = 0.03;
const EINHEITEN: [number, number][] = [[0.0254, 1], [0.001, 4], [0.01, 5], [1, 6]];

export function dxfPlan(P: Projekt, f: Geschoss, d: Plandaten): Uint8Array<ArrayBuffer> {
  const G = geschossSicht(P, f.id), S = blickSicht(G, 'ergebnis'), weg = blickSicht(G, 'rueckbau'), T = mitNetz(P), l: Element[] = [];
  const linie = (e: string, p: Punkt[], mehr: Partial<Element> = {}) => { if (p.length > 1) l.push({ t: 'linie', p, e, ...mehr } as Element); };
  const text = (e: string, p: Punkt, h: number, t: string, mehr: Partial<Element> = {}) => { if (t) l.push({ t: 'text', p, h, text: t, e, ...mehr } as Element); };
  const zeichen = (e: string, bild: string, p: Punkt, dreh = 0, farbe?: number) => l.push({ t: 'zeichen', name: blockName(bild), p, dreh, e, ...(farbe ? { farbe } : {}) });
  const kasten = ([x0, y0, x1, y1]: number[]): Punkt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

  const waende = (A: Projekt, ebene: (w: Wand) => string) => {
    for (const k of wandumriss(A)) linie(ebene(k.w), [k.a, k.b]);
    for (const o of A.opens) {
      const w = wand(A, o.w)!, u = richtung(w), h = dicke(w) / 2, a = anStelle(w, o.s - o.l / 2), b = anStelle(w, o.s + o.l / 2), winkel = (Math.atan2(u[1], u[0]) * 180) / Math.PI, e = ebene(w) === 'WAND_ABBRUCH' ? 'WAND_ABBRUCH' : 'TUER_FENSTER';
      if (o.t === 'door') { linie(e, [a, [a[0] - u[1] * o.l, a[1] + u[0] * o.l]]); l.push({ t: 'bogen', m: a, r: o.l, von: winkel, bis: winkel + 90, e }); }
      else for (const v of [-h, 0, h]) linie(e, [[a[0] - u[1] * v, a[1] + u[0] * v], [b[0] - u[1] * v, b[1] + u[0] * v]]);
    }
  };
  waende(S, (w) => (w.bau === 'neu' ? 'WAND_NEU' : w.tragend ? 'WAND_TRAGEND' : 'WAND'));
  const abbruch = new Set(G.walls.filter((w) => w.bau === 'abbruch').map((w) => w.id));
  waende({ ...G, walls: G.walls.filter((w) => abbruch.has(w.id)), opens: G.opens.filter((o) => abbruch.has(o.w)) }, () => 'WAND_ABBRUCH');

  for (const e of S.einbauten ?? []) {
    const [x0, y0, x1, y1] = e.r;
    linie('EINBAU', kasten(e.r), { zu: true });
    if (e.t === 'dusche') { linie('EINBAU', [[x0, y0], [x1, y1]]); linie('EINBAU', [[x1, y0], [x0, y1]]); }
  }
  for (const r of S.labels) {
    if (r.art === 'aussen' && r.r) linie('AUSSEN', kasten(r.r), { zu: true });
    text('RAUM', [r.x, r.y - 0.1], 0.2, r.name);
    text('RAUM', [r.x, r.y + 0.24], 0.14, raumMass(r));
  }
  for (const t of S.trassen ?? []) { linie('GRABEN', [t.a, t.b]); text('GRABEN', [(t.a[0] + t.b[0]) / 2, (t.a[1] + t.b[1]) / 2 - 0.15], 0.12, trassenText(t)); }
  for (const k of S.kanaele ?? []) {
    const w = wand(S, k.w!);
    if (!w) continue;
    const u = richtung(w), a = anStelle(w, k.a!), b = anStelle(w, k.b!), um = (p: Punkt, v: number): Punkt => [p[0] - u[1] * v, p[1] + u[0] * v];
    linie('ELT_KANAL', [um(a, 0.1), um(b, 0.1), um(b, -0.1), um(a, -0.1)], { zu: true });
  }

  const leitungen = (liste: Leitung[], stil: (c: Leitung) => Omit<Element, 't'>) => {
    for (const c of liste) for (const p of leitungsZuege(P, f.id, c, d.wege.get(c.id), d.vonLeitung.get(c.id), VERSATZ)) { const { e, ...mehr } = stil(c); linie(e, p, mehr as Partial<Element>); }
  };
  leitungen(S.cables, (c) => ({ e: 'ELT_LEITUNG', farbe: kreisFarbe(d.vonLeitung.get(c.id)), ...(c.status === 'vermutet' ? { strich: 'PUNKTIERT' } : d.wege.get(c.id) ? {} : { strich: 'GESTRICHELT' }) }));
  leitungen(weg.cables, () => ({ e: 'ELT_RUECKBAU' }));

  const geraete = (A: Projekt, raus = false) => {
    for (const x of A.devs) {
      const nr = raus ? undefined : d.vonGeraet.get(x.id), farbe = kreisFarbe(nr), p = symbolOrt(A, x), e = raus ? 'ELT_RUECKBAU' : 'ELT_TEXT';
      zeichen(raus ? 'ELT_RUECKBAU' : GERAETEEBENEN[x.t], symbol(A, x), p, symbolWinkel(A, x), farbe);
      if (raus) { linie(e, [[p[0] - 0.2, p[1] - 0.2], [p[0] + 0.2, p[1] + 0.2]]); linie(e, [[p[0] + 0.2, p[1] - 0.2], [p[0] - 0.2, p[1] + 0.2]]); continue; }
      if (einsaetze(x) > 1) text(e, fachOrt(A, x), 0.12, `${einsaetze(x)}×`, { farbe });
      if (x.status === 'vermutet') text(e, [p[0] + 0.28, p[1] - 0.2], 0.18, '?');
      // Neben senkrechten Wänden rückt der Text um seine halbe Breite weiter und etwas nach oben, damit er weder im Zeichen noch auf der Leitung steht
      const t = geraetText(A, x, nr, x.ip ?? d.ip?.get(x.id)?.ip), u = x.t === 'lamp' ? null : richtung(wand(A, x.w)!);
      const q: Punkt = u ? symbolOrt(A, x, 0.45 + Math.abs(u[1]) * t.length * 0.04) : [p[0], p[1] + 0.33];
      text(e, [q[0], q[1] - (u ? Math.abs(u[1]) * 0.1 : 0)], 0.1, t, { farbe });
    }
  };
  geraete(S);
  geraete(weg, true);
  if (P.geschosse.length > 1) for (const s of steigpunkte(P)) zeichen('ELT_STEIGPUNKT', STEIGZEICHEN, [s.x, s.y]);

  for (const [A, raus] of [[S, false], [weg, true]] as const) {
    (A.netzleitungen ?? []).forEach((n, i) => {
      const k = familieVon(P, n);
      for (const p of leitungsZuege(T, f.id, n, d.netzwege.get(n.id), (Object.keys(FAMILIEN).indexOf(k) + i) % 4, VERSATZ)) linie(raus ? 'ELT_RUECKBAU' : NETZEBENEN[k], p, raus ? {} : { strich: 'STRICHPUNKT' });
    });
    for (const n of A.netz ?? []) zeichen(raus ? 'ELT_RUECKBAU' : NETZEBENEN[NETZ[n.k].familie], netzSymbol(n.k, FARBLOS), symbolOrt(P, alsGeraet(n), 0.16));
  }

  legende();
  const bg = f.bg, lage = bg?.k === 'dxf' && bg.o && bg.s > 0 ? { o: bg.o, s: bg.s } : undefined;
  const gebraucht = new Set(l.map((x) => x.e)), bloecke = new Set(l.flatMap((x) => (x.t === 'zeichen' ? [x.name] : [])));
  return dxfSchreiben({
    ebenen: Object.fromEntries(Object.entries(EBENEN).filter(([n]) => gebraucht.has(n))),
    bloecke: Object.fromEntries([...BLOECKE].filter(([, n]) => bloecke.has(n)).map(([bild, n]) => [n, formenAusSvg(bild)])),
    elemente: l, je: lage ? 1 / lage.s : 1000, ursprung: lage?.o ?? [0, 0],
    einheit: lage ? EINHEITEN.find(([s]) => Math.abs(lage.s / s - 1) < 0.05)?.[1] ?? 0 : 4,
  });

  /** Rechts neben dem Plan: Titel, Zeichen, Stromkreise, Leitungsarten */
  function legende() {
    const ecken = [...S.walls.flatMap((w) => [w.a, w.b]), ...S.labels.flatMap((r): Punkt[] => (r.art === 'aussen' && r.r ? [[r.r[0], r.r[1]], [r.r[2], r.r[3]]] : [])), ...(S.trassen ?? []).flatMap((t) => [t.a, t.b])];
    const x = Math.max(0, ...ecken.map((p) => p[0])) + 1.5;
    let y = ecken.length ? Math.min(...ecken.map((p) => p[1])) : 0;
    const zeile = (e: string, h: number, t: string, ab = 0) => { text(e, [x + ab, y], h, t, { links: true } as Partial<Element>); };
    zeile('LEGENDE', 0.25, P.name); y += 0.45;
    zeile('LEGENDE', 0.18, `Installationsplan ${f.name}`); y += 0.35;
    zeile('LEGENDE', 0.1, `Erstellt am ${d.datum.split('-').reverse().join('.')} mit Elektroplaner ${d.version}. Raumhöhe ${kurz(f.H)} m`); y += 0.25;
    for (const t of d.hinweis.match(/[^.]+\./g) ?? [d.hinweis]) { zeile('HINWEIS', 0.12, t); y += 0.25; }
    y += 0.3;
    for (const z of zeichenliste(P, S, true)) { zeichen('LEGENDE', z.bild, [x + 0.3, y]); zeile('LEGENDE', 0.12, z.name, 0.8); y += 0.55; }
    const hier = new Set(l.flatMap((n) => (n.e === 'ELT_LEITUNG' && n.farbe ? [n.farbe] : []))), da = new Set(S.cables.flatMap((c) => (leitungsZuege(P, f.id, c, d.wege.get(c.id), 0).length ? [d.vonLeitung.get(c.id)] : [])));
    for (const k of hier.size ? d.kreise.filter((q) => da.has(q.nr)) : []) { linie('LEGENDE', [[x, y], [x + 0.6, y]], { farbe: kreisFarbe(k.nr) }); zeile('LEGENDE', 0.12, `Stromkreis ${k.nr + 1}: ${kurz(k.A)} mm², ${kurz(k.In)} A`, 0.8); y += 0.3; }
    for (const k of new Set((S.netzleitungen ?? []).map((n) => familieVon(P, n)))) { linie('LEGENDE', [[x, y], [x + 0.6, y]], { farbe: EBENEN[NETZEBENEN[k]].farbe, strich: 'STRICHPUNKT' }); zeile('LEGENDE', 0.12, FAMILIEN[k].leitung, 0.8); y += 0.3; }
  }
}
