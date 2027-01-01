/** Mengen für den Rohbau: Schlitze, Dosenlöcher und Strecken an der Decke. Reine Funktionen ohne Oberfläche. */
import { bauformVon } from '../modell/bauform';
import { istNeu } from '../modell/bestand';
import { auf, richtung } from '../modell/geometrie';
import { hoehenlagen, geschossVon, steigpunkte } from '../modell/geschosse';
import type { Weg } from '../modell/leitungswege';
import { einsaetzeIn } from '../modell/rahmen';
import type { Projekt, Punkt3, Wand } from '../modell/typen';

export interface Rohbau {
  g: number;
  name: string;
  /** Schlitze in der Wand in m; parallele Leitungen teilen sich einen */
  waagerecht: number;
  senkrecht: number;
  /** Davon in tragenden Wänden in m */
  tragend: number;
  /** Strecke an oder in der Decke in m */
  decke: number;
  /** Löcher für Geräte-, Anschluss- und Abzweigdosen */
  dosen: number;
  /** So viele Leitungen liegen höchstens nebeneinander in einem Schlitz */
  hoechstens: number;
}
type Strecke = [von: number, bis: number];

/** Gesamtlänge ohne doppelte Abschnitte und die größte Zahl gleichzeitig liegender Leitungen */
function vereinen(l: Strecke[]): { laenge: number; hoechstens: number } {
  const punkte = l.flatMap(([a, b]) => [[a, 1], [b, -1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let offen = 0, seit = 0, laenge = 0, hoechstens = 0;
  for (const [x, v] of punkte) {
    if (offen) laenge += x - seit;
    offen += v;
    seit = x;
    hoechstens = Math.max(hoechstens, offen);
  }
  return { laenge, hoechstens };
}

/** `wege` enthält Strom- und Datenleitungen. Kanäle und Rinnen auf der Wand brauchen keinen Schlitz. */
export function rohbauErmitteln(S: Projekt, wege: Map<number, Weg | null>): Rohbau[] {
  const lagen = hoehenlagen(S), steig = steigpunkte(S), neu = new Set([...S.cables, ...(S.netzleitungen ?? [])].filter(istNeu).map((c) => c.id));
  const schlitz = (x: Punkt3, y: Punkt3, l: Wand[]) => l.filter((w) => auf(w, [x[0], x[1]]).dist < 0.03 && auf(w, [y[0], y[1]]).dist < 0.03);
  const gleich = (a: number, b: number) => Math.abs(a - b) < 0.005;
  return S.geschosse.map((f) => {
    const boden = lagen.get(f.id)!, sammlung = { waagerecht: new Map<string, Strecke[]>(), senkrecht: new Map<string, Strecke[]>(), decke: new Map<string, Strecke[]>() };
    const waende = S.walls.filter((w) => w.g === f.id), aufputz = (S.kanaele ?? []).filter((k) => k.art !== 'rohr' && k.w != null);
    const dazu = (art: keyof typeof sammlung, key: string, a: number, b: number) => { if (b - a > 0.005) sammlung[art].set(key, [...(sammlung[art].get(key) ?? []), [a, b]]); };
    const tragendeSchluessel = new Set<string>();
    const imSchacht = (p: Punkt3) => steig.some((s) => gleich(s.x, p[0]) && gleich(s.y, p[1]));
    for (const [id, weg] of wege) {
      if (!weg || !neu.has(id)) continue;
      weg.pts.forEach((q, i) => {
        const p = weg.pts[i - 1];
        if (!p || weg.g[i] !== f.id || weg.g[i - 1] !== f.id || Math.min(p[2], q[2]) < boden - 0.005 || (imSchacht(p) && imSchacht(q))) return;
        if (gleich(p[0], q[0]) && gleich(p[1], q[1])) {
          // In der Ecke genügt eine Wand, in der man den Schlitz nicht braucht oder nicht in die tragende muss
          const l = schlitz(p, q, waende);
          if (l.some((w) => !bauformVon(w).schlitz)) return;
          const key = p[0].toFixed(2) + ',' + p[1].toFixed(2);
          if (l.length && l.every((w) => w.tragend)) tragendeSchluessel.add(key);
          return dazu('senkrecht', key, Math.min(p[2], q[2]), Math.max(p[2], q[2]));
        }
        // Gleiche Gerade, gleiche Höhe: gleicher Schlitz
        const w = schlitz(p, q, waende)[0], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        let u = w ? richtung(w) : ([(q[0] - p[0]) / l, (q[1] - p[1]) / l] as [number, number]);
        if (u[0] < -1e-6 || (Math.abs(u[0]) <= 1e-6 && u[1] < 0)) u = [-u[0], -u[1]];
        const s = (x: Punkt3 | [number, number]) => x[0] * u[0] + x[1] * u[1], key = [u[0].toFixed(2), u[1].toFixed(2), (p[0] * u[1] - p[1] * u[0]).toFixed(1), p[2].toFixed(2)].join(':').replaceAll('-0.0:', '0.0:');
        const a = Math.min(s(p), s(q)), b = Math.max(s(p), s(q));
        if (!w || p[2] > boden + f.H - 0.01) return dazu('decke', key, a, b);
        if (!bauformVon(w).schlitz) return;
        if (w.tragend) tragendeSchluessel.add(key + w.id);
        let rest: Strecke[] = [[a, b]];
        for (const k of aufputz) {
          const kw = S.walls.find((x) => x.id === k.w)!;
          if (kw !== w || !gleich(p[2], boden + (k.unten ? 0.3 : f.H - 0.3))) continue;
          const r = richtung(w), ende = [k.a!, k.b!].map((x) => s([w.a[0] + r[0] * x, w.a[1] + r[1] * x])), [ka, kb] = [Math.min(...ende), Math.max(...ende)];
          rest = rest.flatMap(([x, y]): Strecke[] => (kb <= x || ka >= y ? [[x, y]] : [[x, Math.max(x, ka)], [Math.min(y, kb), y]]));
        }
        for (const [x, y] of rest) dazu('waagerecht', key + w.id, x, y);
      });
    }
    const summe = (m: Map<string, Strecke[]>) => [...m.values()].map(vereinen), W = summe(sammlung.waagerecht), V = summe(sammlung.senkrecht);
    const laenge = (l: { laenge: number }[]) => l.reduce((s, x) => s + x.laenge, 0);
    const loch = (w: number) => bauformVon(S.walls.find((x) => x.id === w)).dose !== 'aufputz';
    const geraete = S.devs.filter((d) => istNeu(d) && geschossVon(S, d) === f.id), netz = (S.netz ?? []).filter((n) => istNeu(n) && S.walls.find((w) => w.id === n.w)?.g === f.id);
    return {
      g: f.id, name: f.name, waagerecht: laenge(W), senkrecht: laenge(V), tragend: laenge([...sammlung.waagerecht, ...sammlung.senkrecht].filter(([k]) => tragendeSchluessel.has(k)).map(([, l]) => vereinen(l))), decke: laenge(summe(sammlung.decke)),
      dosen: einsaetzeIn({ ...S, devs: geraete, netz }).filter((e) => loch(e.w)).reduce((s, e) => s + e.n, 0) + geraete.filter((d) => (d.t === 'dose' || d.t === 'big') && loch(d.w)).length,
      hoechstens: Math.max(0, ...W.map((x) => x.hoechstens), ...V.map((x) => x.hoechstens)),
    };
  }).filter((x) => x.waagerecht || x.senkrecht || x.decke || x.dosen);
}
export const rohbauSumme = (l: Rohbau[]) => l.reduce((s, x) => ({ schlitze: s.schlitze + x.waagerecht + x.senkrecht, dosen: s.dosen + x.dosen }), { schlitze: 0, dosen: 0 });
