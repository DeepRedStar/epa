/** Zeichenbausteine des Grundrisses in Metern, gemeinsam für Bildschirm und Ausdruck. */
import { bauformVon } from '../modell/bauform';
import { alsGeraet, FAMILIEN, familieVon, mitNetz, NETZ } from '../modell/netz';
import type { NetzArt } from '../modell/typen';
import type { Blick } from '../modell/bestand';
import type { Baustatus, Beschriftung, Geraet, Leitung, Projekt, Punkt, Raumart, Rechteck, Schaltgruppe, EnergieArt, Trasse } from '../modell/typen';
import { bereichFlaeche, type BadMasse, type BeckenMasse, type SaunaMasse, sonderFlaechen } from '../modell/raumarten';
import type { Weg } from '../modell/leitungswege';
import { TIEFE } from '../modell/trassen';
import { geschossVon, steigpunkte } from '../modell/geschosse';
import { abstand, anStelle, dicke, flaeche, richtung, WANDDICKE } from '../modell/geometrie';
import { gruppenVon, kennung, SCHALTER, schalterArt, type SchalterArt } from '../modell/schaltung';
import { einsaetze, geraet, GERAETE, wand } from '../modell/projekt';
import { ENERGIE } from '../modell/energie';
import { hoeheVon } from '../modell/hoehen';
import { esc, meter, zahl } from './hilfen';

/** Symbolmitte eines Geräts, vor die Wand gerückt */
export function symbolOrt(S: Projekt, d: Geraet, vor = 0.14): Punkt {
  if (d.t === 'lamp') return [d.x, d.y];
  const w = wand(S, d.w)!, u = richtung(w), p = anStelle(w, d.s);
  // Abzweigdosen liegen in der Wand, meist über einem Schalter
  if (d.t === 'dose') return p;
  const f = dicke(w) / 2 + vor;
  return [p[0] - u[1] * d.d * f, p[1] + u[0] * d.d * f];
}

export const SYMBOLE: Record<Geraet['t'], string> = {
  socket: '<path d="M-.13 .12a.13 .13 0 0 1 .26 0M0 -.01V-.1M-.1 -.1H.1"/>',
  switch: '<circle r=".07"/><path d="M.05 .05L.17 .2L.24 .15"/>',
  lamp: '<circle r=".17"/><path d="M-.12 -.12L.12 .12M.12 -.12L-.12 .12"/>',
  big: '<path d="M-.17 -.1H.17V.18H-.17zM.03 -.06L-.05 .05H.05L-.03 .14"/>',
  sub: '<path d="M-.22 -.12H.22V.12H-.22zM-.22 .12L.22 -.12"/>',
  dose: '<circle r=".075"/><circle r=".02"/>',
  board: '<path d="M-.28 -.12H.28V.12H-.28zM-.28 0H.28M-.09 -.12V0M.09 -.12V0"/>',
};

/** Schalter nach ihrer Aufgabe; ohne Zuordnung gilt das Zeichen des Ausschalters */
export const SCHALTER_SYMBOLE: Record<SchalterArt, string> = {
  aus: SYMBOLE.switch,
  serie: '<circle r=".07"/><path d="M.05 .05L.17 .2L.24 .15M-.05 .05L-.17 .2L-.24 .15"/>',
  wechsel: '<circle r=".07"/><path d="M.05 .05L.17 .2L.24 .15M-.05 -.05L-.17 -.2L-.24 -.15"/>',
  doppelwechsel: '<circle r=".07"/><path d="M.05 .05L.17 .2L.24 .15M-.05 -.05L-.17 -.2L-.24 -.15M.08 .02L.24 .08M-.08 -.02L-.24 -.08"/>',
  kreuz: '<circle r=".07"/><path d="M.05 .05L.17 .2L.24 .15M-.05 -.05L-.17 -.2L-.24 -.15M-.05 .05L-.17 .2L-.24 .15M.05 -.05L.17 -.2L.24 -.15"/>',
  taster: '<circle r=".1"/><circle r=".045"/>',
  doppeltaster: '<circle r=".1"/><circle r=".045"/><path d="M0 -.1V.1"/>',
  jalousie: '<circle r=".07"/><path d="M.05 .05L.17 .2L.24 .15M-.16 -.02V.16M-.21 .02L-.16 -.04L-.11 .02M-.21 .12L-.16 .18L-.11 .12"/>',
  bustaster: '<path d="M-.12 -.12H.12V.12H-.12z"/><circle r=".045"/>',
  dimmer: '<circle r=".07"/><path d="M.05 .05L.17 .2L.24 .15M-.2 .16H-.04L-.2 .02z"/>',
  melder: '<path d="M-.13 .1H.13L0 -.12z"/><path d="M.12 -.1A.1 .1 0 0 1 .12 .04M.19 -.15A.17 .17 0 0 1 .19 .08"/>',
  busmelder: '<path d="M-.12 -.12H.12V.12H-.12z"/><path d="M-.07 .06H.07L0 -.07z"/>',
  funktaster: '<path d="M-.12 -.12H.12V.12H-.12z"/><path d="M-.05 .05A.07 .07 0 0 1 .05 .05M-.08 0A.12 .12 0 0 1 .08 0"/>',
};
export const ANTRIEB = '<path d="M-.2 -.12H.2V-.04H-.2zM-.16 .03H.16M-.16 .09H.16M-.16 .15H.16"/>';
/** Erzeuger und Speicher heben sich von Verbrauchern ab */
export const QUELLEN: Partial<Record<EnergieArt, string>> = {
  pv: '<path d="M-.2 -.1H.2V.16H-.2zM-.2 .16L.2 -.1M-.14 0H-.04M.04 .1Q.07 .05 .1 .1T.16 .1"/>',
  speicher: '<path d="M-.2 -.08H.2V.16H-.2zM-.13 -.08V-.12H-.06V-.08M.06 -.08V-.12H.13V-.08M-.13 .04H-.05M.05 .04H.13M.09 0V.08"/>',
};
/** Zusatz an einer geschalteten Steckdose */
export const GESCHALTET = '<path d="M.04 .06L.2 -.1L.25 -.05"/>';
/** Zeichen eines Geräts nach Art, Aufgabe und Schaltung */
export const symbol = (S: Projekt, d: Geraet) => (d.t === 'switch' ? SCHALTER_SYMBOLE[schalterArt(S, d.id)?.art ?? 'aus']
  : d.t === 'big' && d.antrieb ? ANTRIEB : d.t === 'big' && d.energie && QUELLEN[d.energie.art] ? QUELLEN[d.energie.art]! : SYMBOLE[d.t] + (d.t === 'socket' && gruppenVon(S, d.id).length ? GESCHALTET : ''));

/** Was zusammengehört, gestrichelt verbunden und mit Kennbuchstaben. `S` darf nur ein Geschoss enthalten. */
export const schaltungenSvg = (S: Projekt, offen?: Schaltgruppe) => S.gruppen.map((g) => {
  const orte = (ids: number[]) => ids.flatMap((id) => { const d = geraet(S, id); return d ? [symbolOrt(S, d)] : []; });
  const stellen = orte(g.stellen), lasten = orte(g.lasten), an = g === offen, letzte = stellen.at(-1), c = an ? 'var(--acc)' : 'var(--mute)';
  const linien = [...stellen.slice(1).map((p, i) => [stellen[i], p]), ...(letzte ? lasten.map((p) => [letzte, p]) : [])].map(([a, b]) => `M${a}L${b}`).join('');
  return `<path d="${linien || 'M0 0'}" fill="none" stroke="${c}" stroke-width="${an ? 0.05 : 0.03}" stroke-dasharray=".1 .08" pointer-events="none"/>`
    + [...stellen, ...lasten].map(([x, y]) => `<text x="${x + 0.26}" y="${y - 0.14}" font-size=".26" font-weight="700" fill="${c}" stroke="var(--paper)" stroke-width=".06" paint-order="stroke" pointer-events="none">${kennung(S, g)}</text>`).join('');
}).join('');

/** Drehung des Zeichens in Grad im Uhrzeigersinn, sodass es von der Wand in den Raum zeigt */
export function symbolWinkel(S: Projekt, d: Geraet) {
  if (d.t === 'lamp') return 0;
  const u = richtung(wand(S, d.w)!);
  return (Math.atan2(u[0] * d.d, -u[1] * d.d) * 180) / Math.PI - 90;
}
export function geraetSvg(S: Projekt, d: Geraet, farbe: string, markiert = false) {
  const [x, y] = symbolOrt(S, d);
  return `<g transform="translate(${x} ${y}) rotate(${symbolWinkel(S, d)})" fill="var(--paper)" stroke="${farbe}" stroke-width=".035" stroke-linecap="round"><circle r=".25" stroke="none" fill="${markiert ? 'var(--acc)' : 'none'}" opacity=".2"/>${symbol(S, d)}</g>` + (einsaetze(d) > 1 ? fachText(S, d, farbe) : '');
}
/** Platz für die Anzahl neben dem Zeichen, längs der Wand versetzt */
export function fachOrt(S: Projekt, d: Geraet): Punkt {
  const [x, y] = symbolOrt(S, d, 0.2), u = d.t === 'lamp' ? [1, 0] : richtung(wand(S, d.w)!);
  return [x + Math.abs(u[0]) * 0.24, y + Math.abs(u[1]) * 0.24];
}
function fachText(S: Projekt, d: Geraet, farbe: string) {
  const [x, y] = fachOrt(S, d);
  return `<text x="${x}" y="${y + 0.06}" text-anchor="middle" font-size=".18" font-weight="700" fill="${farbe}" pointer-events="none">${einsaetze(d)}×</text>`;
}

/** Farbe und Strich nach Status. Wo nur Vorhandenes oder das Ergebnis zu sehen ist, bleiben die Farben der Stromkreise. */
export function statusStrich(s: Baustatus | undefined, blick: Blick): { farbe?: string; strich?: string } | null {
  if (!s) return null;
  if (s === 'rueckbau') return { farbe: '#b3202c', strich: '.1 .1' };
  const farbe = blick === 'bestand' || blick === 'ergebnis' ? {} : { farbe: '#7b878b' };
  return s === 'vermutet' ? { ...farbe, strich: '.03 .08' } : farbe;
}
/** Kreuz für Rückbau, Pfeil für Ersatz, Fragezeichen für Vermutetes */
export function statusZeichen(S: Projekt, d: Geraet) {
  if (!d.status || d.status === 'bestand') return '';
  const [x, y] = symbolOrt(S, d);
  if (d.status === 'rueckbau') return `<path d="M${x - 0.2} ${y - 0.2}l.4 .4M${x + 0.2} ${y - 0.2}l-.4 .4" stroke="#b3202c" stroke-width=".045" pointer-events="none"/>`;
  return `<text x="${x + 0.2}" y="${y - 0.12}" font-size=".28" font-weight="700" fill="${d.status === 'vermutet' ? '#8a5a00' : 'var(--ink)'}" stroke="var(--paper)" stroke-width=".06" paint-order="stroke" pointer-events="none">${d.status === 'vermutet' ? '?' : '↻'}</text>`;
}

/** Wie im Umbauplan üblich: Neues rot, Abbruch gelb */
export const BAUFARBE = { neu: '#d9776f', abbruch: '#e8c13a' } as const;
/** Wände mit Türen und Fenstern */
export function waendeSvg(S: Projekt, sel: number | null = null) {
  const waende = (c: string, t: number) => S.walls.map((v) =>
    `<path d="M${v.a}L${v.b}" stroke="${sel === v.id ? 'var(--acc)' : c}" stroke-width="${dicke(v) + t}" stroke-linecap="square"/>`).join('');
  let h = waende('var(--ink)', 0.05) + waende('var(--wall)', -0.01)
    // Tragend dunkel gefüllt, Hohlräume und Holzständer mit gestrichelter Mittellinie
    + S.walls.map((v) => (v.tragend ? `<path d="M${v.a}L${v.b}" stroke="var(--mute)" stroke-width="${dicke(v) - 0.01}" stroke-linecap="square" pointer-events="none"/>` : '') + (bauformVon(v).dose === 'hohlwand' ? `<path d="M${v.a}L${v.b}" stroke="var(--ink)" stroke-width=".02" stroke-dasharray=".12 .08" pointer-events="none"/>` : '')).join('')
    + S.walls.map((v) => (v.bau ? `<path d="M${v.a}L${v.b}" stroke="${BAUFARBE[v.bau]}" stroke-width="${dicke(v) - 0.01}"${v.bau === 'abbruch' ? ' stroke-dasharray=".18 .1"' : ' stroke-linecap="square"'}/>` : '')).join('');
  for (const o of S.opens) {
    const v = wand(S, o.w)!, u = richtung(v), a = anStelle(v, o.s - o.l / 2), b = anStelle(v, o.s + o.l / 2), c = sel === o.id ? 'var(--acc)' : 'var(--ink)';
    h += `<path d="M${a}L${b}" stroke="var(--paper)" stroke-width="${dicke(v) + 0.07}"/>`;
    h += o.t === 'door'
      ? `<path d="M${a}L${a[0] - u[1] * o.l} ${a[1] + u[0] * o.l}A${o.l} ${o.l} 0 0 0 ${b}" fill="none" stroke="${c}" stroke-width=".025"/>`
      : `<path d="M${a}L${b}" stroke="${c}" stroke-width="${dicke(v) + 0.05}"/><path d="M${a}L${b}" stroke="var(--paper)" stroke-width="${dicke(v) - 0.01}"/><path d="M${a}L${b}" stroke="${c}" stroke-width=".02"/>`;
  }
  return h;
}

const innenmass = (l: { r?: Rechteck; art?: Raumart }) => { const r = l.r!, t = l.art === 'aussen' ? 0 : WANDDICKE; return `${zahl(r[2] - r[0] - t)} × ${zahl(r[3] - r[1] - t)} m`; };

/** Maße oder Fläche eines Raums, leer wenn unbekannt */
export const raumMass = (l: Beschriftung) => (l.r ? innenmass(l) : l.p ? `${zahl(Math.abs(flaeche(l.p)), 1)} m²` : '');

/** Flächen im Freien; gehören unter die Wände */
export const aussenSvg = (S: Projekt) => S.labels.map((l) => (l.art === 'aussen' && l.r ? `<rect x="${l.r[0]}" y="${l.r[1]}" width="${l.r[2] - l.r[0]}" height="${l.r[3] - l.r[1]}" fill="#4c8a4f" fill-opacity=".08" stroke="#4c8a4f" stroke-width=".03" stroke-dasharray=".2 .12"/>` : '')).join('');

const rechteck = (r: Rechteck, mehr: string) => `<rect x="${r[0]}" y="${r[1]}" width="${Math.max(0, r[2] - r[0])}" height="${Math.max(0, r[3] - r[1])}" ${mehr}/>`;
/** Wannen und Duschen, auf Wunsch mit den Bereichen 1 und 2 */
export const einbautenSvg = (S: Projekt, u: { bad: BadMasse; becken?: BeckenMasse; sauna?: SaunaMasse } | undefined, sel: number | null = null) => (S.einbauten ?? []).map((e) => {
  const m = u?.bad;
  const [x0, y0, x1, y1] = e.r, mx = (x0 + x1) / 2, my = (y0 + y1) / 2, b = Math.min(x1 - x0, y1 - y0), c = sel === e.id ? 'var(--acc)' : 'var(--ink)';
  if (e.t === 'becken' || e.t === 'ofen') {
    const w = e.t === 'becken' ? '#2d86c9' : '#c9480a', d = Math.min(0.15, b * 0.2);
    return `${(u ? sonderFlaechen(S, e, u) : []).reverse().map((r) => rechteck(r, `fill="${w}" fill-opacity=".08" stroke="${w}" stroke-width=".02" stroke-dasharray=".08 .05"`)).join('')}<g fill="none" stroke="${c}" stroke-width=".03">${rechteck(e.r, `data-id="${e.id}" fill="${e.t === 'becken' ? '#9fd0ee' : 'var(--paper)'}" fill-opacity=".6"`)}${rechteck([x0 + d, y0 + d, x1 - d, y1 - d], 'stroke-width=".015" pointer-events="none"')}</g>`;
  }
  const zone = m ? (e.offen ? `<circle cx="${mx}" cy="${my}" r="${m.brause}" fill="#2d86c9" fill-opacity=".1" stroke="#2d86c9" stroke-width=".02" stroke-dasharray=".08 .05"/>`
    : rechteck(bereichFlaeche(S, e, m), 'fill="#2d86c9" fill-opacity=".1" stroke="#2d86c9" stroke-width=".02" stroke-dasharray=".08 .05"') + rechteck(e.r, 'fill="#2d86c9" fill-opacity=".18"')) : '';
  return `${zone}<g fill="none" stroke="${c}" stroke-width=".03">${rechteck(e.r, `data-id="${e.id}" fill="var(--paper)" fill-opacity=".6"`)}${e.t === 'wanne' ? rechteck([x0 + b * 0.1, y0 + b * 0.1, x1 - b * 0.1, y1 - b * 0.1], `rx="${b * 0.3}" pointer-events="none"`) : `<path d="M${x0} ${y0}L${x1} ${y1}M${x1} ${y0}L${x0} ${y1}" pointer-events="none" stroke-width=".015"/><circle cx="${mx}" cy="${my}" r=".06" fill="var(--paper)" pointer-events="none"/>`}</g>`;
}).join('');

/** Gräben für Erdkabel */
export const trassenSvg = (S: Projekt, sel: number | null = null) => (S.trassen ?? []).map((t) => `<path data-id="${t.id}" d="M${t.a}L${t.b}" stroke="transparent" stroke-width=".3" fill="none"/><path d="M${t.a}L${t.b}" stroke="${sel === t.id ? 'var(--acc)' : '#8a5a35'}" stroke-width=".14" stroke-opacity=".35" stroke-linecap="round" pointer-events="none"/><path d="M${t.a}L${t.b}" stroke="${sel === t.id ? 'var(--acc)' : '#8a5a35'}" stroke-width=".02" stroke-dasharray=".25 .1 .05 .1" pointer-events="none"/>`).join('');

export const raeumeSvg = (S: Projekt, sel: number | null = null) => S.labels.map((l) =>
  `<text data-id="${l.id}" x="${l.x}" y="${l.y}" text-anchor="middle" font-size=".3" font-weight="600" fill="${sel === l.id ? 'var(--acc)' : 'var(--mute)'}">${esc(l.name)}</text>`
  + (raumMass(l) && `<text x="${l.x}" y="${l.y + 0.32}" text-anchor="middle" font-size=".21" fill="var(--mute)" pointer-events="none">${raumMass(l)}</text>`)).join('');

interface Planpunkt { p: Punkt; g: number }
const nah = (a: Punkt, b: Punkt) => abstand(a, b) < 0.005;

/**
 * Verlauf einer Leitung im Plan; Stromkreise leicht versetzt, damit parallele Leitungen sichtbar bleiben. Vom Symbol zur versetzten
 * Linie geht es im rechten Winkel, nie schräg.
 */
function leitungsPunkte(S: Projekt, c: Leitung, weg: Weg | null | undefined, kreis: number | undefined, versatz: number): Planpunkt[] {
  const A = geraet(S, c.a)!, B = geraet(S, c.b)!, a: Planpunkt = { p: symbolOrt(S, A), g: geschossVon(S, A) }, b: Planpunkt = { p: symbolOrt(S, B), g: geschossVon(S, B) };
  if (!weg) return [a, b];
  const v = (((kreis ?? 0) % 4) - 1.5) * versatz, mitte: Planpunkt[] = [];
  weg.pts.slice(1, -1).forEach(([x, y], i) => {
    const q: Planpunkt = { p: [x + v, y + v], g: weg.g[i + 1] }, vor = mitte.at(-1);
    if (!vor || vor.g !== q.g || !nah(vor.p, q.p)) mitte.push(q);
  });
  /** Knick zwischen dem Symbol am Ende `e` und dem ersten versetzten Punkt */
  const knick = (d: Geraet, e: Planpunkt, liste: Planpunkt[]): Planpunkt[] => {
    const erst = liste[0]?.p, dann = liste[1]?.p;
    if (!erst || liste[0].g !== e.g) return [];
    // Vom Wandgerät aus geht es quer zur Wand, von der Leuchte aus so, wie die Leitung beginnt
    const echt: Punkt = [erst[0] - v, erst[1] - v];
    const u: Punkt = d.t !== 'lamp' ? quer(richtung(wand(S, d.w)!)) : !nah(echt, e.p) ? richtung({ a: e.p, b: echt }) : dann && !nah(dann, erst) ? quer(richtung({ a: erst, b: dann })) : [1, 0];
    const s = (erst[0] - e.p[0]) * u[0] + (erst[1] - e.p[1]) * u[1];
    return [{ p: [e.p[0] + u[0] * s, e.p[1] + u[1] * s], g: e.g }];
  };
  const vorn = knick(A, a, mitte), hinten = knick(B, b, [...mitte].reverse());
  return [a, ...vorn, ...mitte, ...hinten, b];
}
const quer = (u: Punkt): Punkt => [-u[1], u[0]];

/** Die Stücke einer Leitung, die im Geschoss g liegen. Ohne Weg bleibt über Geschosse hinweg nur der Punkt am Gerät. */
export function leitungsZuege(S: Projekt, g: number, c: Leitung, weg: Weg | null | undefined, kreis: number | undefined, versatz = 0.045): Punkt[][] {
  const zuege: Punkt[][] = [];
  leitungsPunkte(S, c, weg, kreis, versatz).forEach(({ p: q, g: ort }, i, alle) => {
    if (ort !== g) return;
    if (i && alle[i - 1].g === g) zuege.at(-1)!.push(q); else zuege.push([q]);
  });
  // Senkrecht durchlaufende Leitungen sind im Plan nur der Steigpunkt
  return weg ? zuege.filter((z) => z.some((q) => abstand(q, z[0]) > 0.01)) : zuege;
}

/** Steigpunkte; der Vorschlag der App ist gestrichelt */
export const steigSvg = (S: Projekt, sel: number | null = null) => steigpunkte(S).map((s) =>
  `<g${s.id ? ` data-id="${s.id}"` : ''} transform="translate(${s.x} ${s.y})" fill="var(--paper)" stroke="${sel === s.id && s.id ? 'var(--acc)' : 'var(--ink)'}" stroke-width=".035" stroke-linecap="round" stroke-linejoin="round"><circle r=".17"${s.id ? '' : ' stroke-dasharray=".07 .06"'}/>${STEIG}</g>`).join('');
export const STEIG = '<path d="M0 .1V-.1M-.06 -.04L0 -.1L.06 -.04" fill="none"/>';

/** Teile und Leitungen von Datennetz, Sprechanlage, Bus und Meldern; `S` ist der gezeigte Ausschnitt von `P` */
export function netzSvg(P: Projekt, S: Projekt, wege: Map<number, Weg | null>, g: number, sel: number | null = null, from: number | null = null): string {
  const T = mitNetz(P);
  const linien = (S.netzleitungen ?? []).map((l, i) => {
    const d = leitungsZuege(T, g, l, wege.get(l.id), (Object.keys(FAMILIEN).indexOf(familieVon(P, l)) + i) % 4).map((p) => 'M' + p.join('L')).join('');
    return d && `<path data-id="${l.id}" d="${d}" fill="none" stroke="transparent" stroke-width=".2"/><path d="${d}" fill="none" stroke="${sel === l.id ? 'var(--acc)' : FAMILIEN[familieVon(P, l)].farbe}" stroke-width="${sel === l.id ? 0.07 : 0.03}" stroke-dasharray=".16 .05 .03 .05" stroke-linejoin="round" pointer-events="none"/>`;
  }).join('');
  return linien + (S.netz ?? []).map((n) => {
    const d = alsGeraet(n), [x, y] = symbolOrt(P, d, 0.16), c = sel === n.id || from === n.id ? 'var(--acc)' : FAMILIEN[NETZ[n.k].familie].farbe;
    return `<g data-id="${n.id}" transform="translate(${x} ${y})" style="cursor:pointer">${netzSymbol(n.k, c)}</g>` + statusZeichen(P, d);
  }).join('');
}
/** Kürzel im Kasten, an der Decke im Kreis */
export const netzSymbol = (k: NetzArt, c: string) => (NETZ[k].decke ? '<circle r=".17"' : '<rect x="-.17" y="-.13" width=".34" height=".26" rx=".03"') + ` fill="var(--paper)" stroke="${c}" stroke-width=".03"/><text y=".055" text-anchor="middle" font-size=".16" font-weight="700" stroke="none" fill="${c}">${NETZ[k].zeichen}</text>`;

/* Beschriftung und Legende, gemeinsam für Ausdruck und DXF */

/** Höhe, die in der Legende steht; nur Abweichungen stehen am Gerät */
const ueblich = (S: Projekt, t: Geraet['t']) => (t === 'socket' ? hoeheVon(S, 'normal') : t === 'switch' ? hoeheVon(S, 'schalter') : GERAETE[t].hoehe);
/** Stromkreis, Schaltung, abweichende Höhe und Schutzart an einem Gerät */
export const geraetText = (S: Projekt, d: Geraet, kreis?: number, ip?: string) => [
  kreis == null || d.t === 'dose' ? '' : String(kreis + 1), gruppenVon(S, d.id).map((g) => kennung(S, g)).join(' '),
  d.t !== 'lamp' && d.t !== 'dose' && Math.abs(d.h - ueblich(S, d.t)) > 0.005 ? meter(d.h) : '', ip && ip !== '20' ? 'IP' + ip : '',
].filter(Boolean).join(' · ');

export interface Legendenzeichen { bild: string; name: string }
/** Zeichen, die im Ausschnitt `S` von `P` vorkommen, mit ihrer üblichen Einbauhöhe */
export function zeichenliste(P: Projekt, S: Projekt, netz: boolean): Legendenzeichen[] {
  const mit = (name: string, h: number) => (h ? `${name}, ${meter(h)}` : name), gross = S.devs.flatMap((d) => (d.t === 'big' ? [d] : []));
  const schalter = new Set(S.devs.filter((d) => d.t === 'switch').map((d) => schalterArt(S, d.id)?.art ?? 'aus'));
  return [
    ...(['pv', 'speicher'] as const).filter((a) => gross.some((d) => d.energie?.art === a)).map((a) => ({ bild: QUELLEN[a]!, name: ENERGIE[a] })),
    ...(gross.some((d) => d.antrieb) ? [{ bild: ANTRIEB, name: 'Antrieb für Rollladen oder Sonnenschutz' }] : []),
    ...(Object.keys(GERAETE) as Geraet['t'][]).filter((t) => S.devs.some((d) => d.t === t)).flatMap((t) => (t === 'switch'
      ? (Object.keys(SCHALTER) as SchalterArt[]).filter((a) => schalter.has(a)).map((a) => ({ bild: SCHALTER_SYMBOLE[a], name: mit(SCHALTER[a], ueblich(P, t)) }))
      : [{ bild: SYMBOLE[t], name: mit(GERAETE[t].name, ueblich(P, t)) }, ...(t === 'socket' && S.devs.some((d) => d.t === t && gruppenVon(S, d.id).length) ? [{ bild: SYMBOLE.socket + GESCHALTET, name: 'Steckdose, geschaltet' }] : [])])),
    ...(P.geschosse.length > 1 && steigpunkte(P).length ? [{ bild: `<circle r=".17"/>${STEIG}`, name: 'Steigpunkt in andere Geschosse' }] : []),
    ...(netz ? (Object.keys(NETZ) as NetzArt[]).filter((k) => S.netz?.some((n) => n.k === k)).map((k) => {
      const hoehen = [...new Set(S.netz!.flatMap((n) => (n.k === k && n.h != null ? [meter(n.h)] : [])))];
      return { bild: netzSymbol(k, FAMILIEN[NETZ[k].familie].farbe), name: NETZ[k].name + (hoehen.length ? ', ' + hoehen.join(' und ') : '') };
    }) : []),
  ];
}
export const trassenText = (t: Trasse) => `${meter(abstand(t.a, t.b))}, ${meter(t.tiefe ?? TIEFE)} tief${t.rohr ? ', Rohr' : ''}`;

/** Rohre und Kanäle als breites Band auf der Wand */
export const kanaeleSvg = (S: Projekt, sel: number | null = null) => (S.kanaele ?? []).map((k) => {
  const w = wand(S, k.w!);
  if (!w) return '';
  const d = `M${anStelle(w, k.a!)}L${anStelle(w, k.b!)}`, c = sel === k.id ? 'var(--acc)' : 'var(--mute)';
  return `<path data-id="${k.id}" d="${d}" stroke="${c}" stroke-opacity=".45" stroke-width=".2" fill="none"${k.art === 'rohr' ? ' stroke-linecap="round"' : ''}/>`;
}).join('');
