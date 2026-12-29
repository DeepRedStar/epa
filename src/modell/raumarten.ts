/** Raumarten, Schutzbereiche um Wanne und Dusche und Schutzart (IP) der Geräte. */
import type { Beschriftung, Einbau, Geraet, Projekt, Punkt, Raumart, Rechteck } from './typen';
import { anStelle, dicke, richtung, WANDDICKE } from './geometrie';
import { geschoss, geschossVon } from './geschosse';
import { hatFlaeche, imRaum, wand } from './projekt';
import { raumVon } from './raeume';

/** Ohne Angabe gilt ein Raum als trocken */
export const RAUMARTEN: Record<Raumart, string> = {
  bad: 'Bad oder Dusche', feucht: 'Feucht oder nass', keller: 'Keller', garage: 'Garage', werkstatt: 'Werkstatt', technik: 'Technikraum', aussen: 'Außenbereich', sauna: 'Sauna', schwimmbad: 'Schwimmbad',
};
export const EINBAUTEN: Record<Einbau['t'], { name: string; l: number; b: number; hoehe: number }> = { wanne: { name: 'Badewanne', l: 1.7, b: 0.75, hoehe: 0.55 }, dusche: { name: 'Dusche', l: 0.9, b: 0.9, hoehe: 0.1 }, becken: { name: 'Schwimmbecken', l: 6, b: 3, hoehe: 0.02 }, ofen: { name: 'Saunaofen', l: 0.5, b: 0.5, hoehe: 0.9 } };
const imBad = (e: Einbau) => e.t === 'wanne' || e.t === 'dusche';
/** Auswahl für neue Geräte; X steht für „nicht geprüft“ */
export const SCHUTZARTEN = ['20', '21', '23', '44', '54', '55', '65', '66', '67', '68'];

/** Fläche ohne Wände gibt es nur draußen */
export const wandRand = (l: Beschriftung) => (l.art === 'aussen' ? 0 : WANDDICKE);

/** Wo ein Gerät sitzt. An der Außenseite einer Wand ist auch ohne eingezeichneten Außenbereich draußen. */
export function umgebungVon(S: Projekt, d: Geraet): Raumart | undefined {
  const r = raumVon(S, d);
  if (r) return r.art;
  return d.t !== 'lamp' && raumVon(S, { ...d, d: d.d === 1 ? -1 : 1 }) ? 'aussen' : undefined;
}

export interface BadMasse { hoehe: number; breite: number; brause: number }
export type Bereich = 0 | 1 | 2;

/** Raum, in dem eine Wanne oder Dusche steht */
export const raumVonEinbau = (S: Projekt, e: Einbau) => S.labels.find((l) => l.g === e.g && hatFlaeche(l) && imRaum(l, [(e.r[0] + e.r[2]) / 2, (e.r[1] + e.r[3]) / 2]));
/** Umriss von Bereich 2, auf den Raum begrenzt; bei bodengleichen Duschen der Kreis um die Brause */
export function bereichFlaeche(S: Projekt, e: Einbau, m: BadMasse): Rechteck {
  const r = raumVonEinbau(S, e)?.r, [x0, y0, x1, y1] = e.r, v = m.breite, w = WANDDICKE / 2;
  return r ? [Math.max(r[0] + w, x0 - v), Math.max(r[1] + w, y0 - v), Math.min(r[2] - w, x1 + v), Math.min(r[3] - w, y1 + v)] : [x0 - v, y0 - v, x1 + v, y1 + v];
}

/** Ort vor der Wand und Höhe über dem Boden */
function lage(S: Projekt, d: Geraet): { p: Punkt; h: number } {
  if (d.t === 'lamp') return { p: [d.x, d.y], h: d.h ?? geschoss(S, d.g)!.H };
  const w = wand(S, d.w)!, u = richtung(w), q = anStelle(w, d.s), vor = d.d * (dicke(w) / 2 + 0.05);
  return { p: [q[0] - u[1] * vor, q[1] + u[0] * vor], h: d.h };
}

/** Kleinste Bereichsnummer, in der ein Gerät liegt. Wände begrenzen die Bereiche, deshalb zählt nur derselbe Raum. */
export function bereichVon(S: Projekt, d: Geraet, m: BadMasse): Bereich | undefined {
  const raum = raumVon(S, d), g = geschossVon(S, d), { p, h } = lage(S, d);
  let bester: Bereich | undefined;
  for (const e of S.einbauten ?? []) {
    if (!imBad(e) || e.g !== g || !raum || raumVonEinbau(S, e) !== raum || h > m.hoehe) continue;
    const [x0, y0, x1, y1] = e.r, dx = Math.max(x0 - p[0], 0, p[0] - x1), dy = Math.max(y0 - p[1], 0, p[1] - y1), innen = !dx && !dy;
    const b: Bereich | undefined = e.offen ? (Math.hypot(p[0] - (x0 + x1) / 2, p[1] - (y0 + y1) / 2) <= m.brause ? 1 : undefined)
      : innen ? (h < EINBAUTEN[e.t].hoehe ? 0 : 1) : Math.hypot(dx, dy) <= m.breite ? 2 : undefined;
    if (b != null && (bester == null || b < bester)) bester = b;
  }
  return bester;
}

export interface BeckenMasse { hoehe: number; breite1: number; breite2: number }
export interface SaunaMasse { abstand: number; hoehe: number }
/** Flächen um Becken oder Ofen, von innen nach außen, auf den Raum begrenzt */
export function sonderFlaechen(S: Projekt, e: Einbau, m: { becken?: BeckenMasse; sauna?: SaunaMasse }): Rechteck[] {
  const breiten = e.t === 'becken' && m.becken ? [m.becken.breite1, m.becken.breite1 + m.becken.breite2] : e.t === 'ofen' && m.sauna ? [m.sauna.abstand] : [], l = raumVonEinbau(S, e), rand = l ? wandRand(l) / 2 : 0, [x0, y0, x1, y1] = e.r, r = l?.r;
  return breiten.map((v) => (r ? [Math.max(r[0] + rand, x0 - v), Math.max(r[1] + rand, y0 - v), Math.min(r[2] - rand, x1 + v), Math.min(r[3] - rand, y1 + v)] : [x0 - v, y0 - v, x1 + v, y1 + v]));
}
/** Bereich an Schwimmbecken (0 bis 2) oder in der Sauna (1 am Ofen, 2 unten, 3 oben) */
export function sonderBereich(S: Projekt, d: Geraet, m: { becken?: BeckenMasse; sauna?: SaunaMasse }): { art: 'becken' | 'sauna'; nr: 0 | 1 | 2 | 3 } | undefined {
  const raum = raumVon(S, d), g = geschossVon(S, d), { p, h } = lage(S, d);
  if (!raum) return undefined;
  const hier = (S.einbauten ?? []).filter((e) => e.g === g && raumVonEinbau(S, e) === raum), weit = (e: Einbau) => Math.hypot(Math.max(e.r[0] - p[0], 0, p[0] - e.r[2]), Math.max(e.r[1] - p[1], 0, p[1] - e.r[3]));
  const b = m.becken;
  if (b) {
    const n = Math.min(Infinity, ...hier.filter((e) => e.t === 'becken').map(weit));
    if (n === 0 && h <= 0) return { art: 'becken', nr: 0 };
    if (h <= b.hoehe && n <= b.breite1 + b.breite2) return { art: 'becken', nr: n <= b.breite1 ? 1 : 2 };
  }
  const oefen = hier.filter((e) => e.t === 'ofen');
  if (m.sauna && raum.art === 'sauna' && oefen.length) return { art: 'sauna', nr: oefen.some((e) => weit(e) <= m.sauna!.abstand) ? 1 : h <= m.sauna.hoehe ? 2 : 3 };
  return undefined;
}

const ziffer = (c: string) => (c === 'X' ? 0 : +c);
/** Erfüllt die Schutzart `ist` die verlangte? Beide Ziffern zählen für sich. */
export const ipReicht = (ist: string, soll: string) => ziffer(ist[0]) >= ziffer(soll[0]) && ziffer(ist[1]) >= ziffer(soll[1]);
/** Verbindet zwei Anforderungen zur strengeren */
export const ipStrenger = (a: string | undefined, b: string | undefined) => (!a || !b ? a ?? b : [0, 1].map((i) => (ziffer(a[i]) >= ziffer(b[i]) ? a[i] : b[i])).join(''));
