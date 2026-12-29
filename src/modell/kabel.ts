/** Kabelnummern, Rohre und Kanäle: was wo liegt. */
import { portsFestschreiben } from './datennetz';
import type { Kanal, Leitung, Netzfamilie, Netzleitung, Projekt, Punkt } from './typen';
import { auf, laenge } from './geometrie';
import { geschoss, hoehenlagen } from './geschosse';
import type { Stromkreise, Weg } from './leitungswege';
import { familieVon } from './netz';
import { wand } from './projekt';

export const KANALARTEN: Record<Kanal['art'], string> = { rohr: 'Installationsrohr', kanal: 'Kabelkanal', rinne: 'Kabelrinne' };
/** Übliche Vorgabe beim Anlegen, lichte Maße in mm */
export const KANALMASS: Record<Kanal['art'], number[]> = { rohr: [20], kanal: [60, 40], rinne: [100, 60] };
const BUCHSTABE: Record<Netzfamilie, string> = { daten: 'D', tv: 'A', sprech: 'S', bus: 'B', melder: 'M', haupt: 'H' };

/** Nummer je Leitung: W mit Stromkreis, sonst ein Buchstabe je Netz. Festgeschriebene Nummern gehen vor. */
export function kabelnummern(S: Projekt, kreise: Stromkreise): Map<number, string> {
  const alle: (Leitung | Netzleitung)[] = [...S.cables, ...(S.netzleitungen ?? [])], r = new Map<number, string>(), belegt = new Set(alle.flatMap((c) => (c.nr ? [c.nr] : [])));
  const vergeben = (c: Leitung | Netzleitung, wunsch: string, naechste: (i: number) => string) => {
    let n = c.nr ?? wunsch;
    if (!c.nr) { for (let i = 1; belegt.has(n); i++) n = naechste(i); belegt.add(n); }
    r.set(c.id, n);
  };
  for (const k of kreise.liste) k.abschnitte.forEach((a, i) => {
    const c = S.cables.find((x) => x.id === a.leitung)!, W = `W${k.nr + 1}`;
    vergeben(c, k.abschnitte.length > 1 ? `${W}.${i + 1}` : W, (j) => `${W}.${k.abschnitte.length + j}`);
  });
  for (const c of S.cables) if (!r.has(c.id)) vergeben(c, 'WX1', (j) => `WX${j + 1}`);
  for (const l of S.netzleitungen ?? []) { const b = BUCHSTABE[familieVon(S, l)]; vergeben(l, b + '1', (j) => b + (j + 1)); }
  return r;
}
/** Hält die heutigen Nummern fest, damit sie bei späteren Änderungen bleiben */
export function nummernFestschreiben(S: Projekt, nummern: Map<number, string>) {
  for (const c of [...S.cables, ...(S.netzleitungen ?? [])]) { const n = nummern.get(c.id); if (n) c.nr = n; }
  portsFestschreiben(S);
}
export function nummernFreigeben(S: Projekt) { for (const c of [...S.cables, ...(S.netzleitungen ?? [])]) delete c.nr; for (const l of S.netzleitungen ?? []) delete l.port; }

/** Leitungen, die in einem Rohr oder Kanal liegen: gleiche Wand, gleiche Höhe, mindestens 10 cm gemeinsam. Im Schacht alle am Steigpunkt. */
export function imKanal(S: Projekt, k: Kanal, wege: Map<number, Weg | null>): number[] {
  if (k.steig != null) return [...wege].filter(([, w]) => w?.kanten.some((e) => deckeVon(e.id)?.steig === k.steig)).map(([id]) => id);
  const w = wand(S, k.w!), f = w && geschoss(S, w.g);
  if (!w || !f) return [];
  const hoehe = hoehenlagen(S).get(f.id)! + (k.unten ? 0.3 : f.H - 0.3);
  return [...wege].filter(([, weg]) => weg?.pts.some((p, i) => {
    const q = weg.pts[i - 1];
    if (!q || Math.abs(p[2] - hoehe) > 0.05 || Math.abs(q[2] - hoehe) > 0.05) return false;
    const A = auf(w, [p[0], p[1]]), B = auf(w, [q[0], q[1]]);
    return A.dist < 0.03 && B.dist < 0.03 && Math.min(Math.max(A.s, B.s), k.b!) - Math.max(Math.min(A.s, B.s), k.a!) > 0.1;
  })).map(([id]) => id);
}
export const kanalLaenge = (S: Projekt, k: Kanal) => (k.steig == null ? k.b! - k.a! : S.geschosse.reduce((s, g) => s + g.H + g.decke, 0) - (S.geschosse.at(-1)?.decke ?? 0));

/** Kante zwischen zwei Geschossen am Steigpunkt, `g` ist das untere */
export function deckeVon(kante: string): { steig: number; g: number } | null {
  const m = kante.split('|').map((x) => /^S(\d+):(\d+)([UL])$/.exec(x));
  if (!m[0] || !m[1] || m[0][2] === m[1][2]) return null;
  return { steig: +m[0][1], g: +(m[0][3] === 'U' ? m[0] : m[1])[2] };
}
/** Leitungen in oder an einer Wand, auch solche, die sie nur kreuzen */
export function anWand(S: Projekt, id: number, wege: Map<number, Weg | null>): number[] {
  const w = wand(S, id);
  if (!w) return [];
  const L = laenge(w), da = (p: Punkt) => { const q = auf(w, p); return q.dist < 0.03 && q.s > 0.05 && q.s < L - 0.05; };
  return [...wege].filter(([, x]) => x?.pts.some((p, i) => x.g[i] === w.g && da([p[0], p[1]]))).map(([k]) => k);
}
