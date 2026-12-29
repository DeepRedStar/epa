/** Geschosse eines Projekts: Zugriff, Anlegen, Löschen und Steigpunkte. */
import type { Geraet, Geschoss, Projekt, Punkt, Steigpunkt, Vorlage, Wand } from './typen';
import { abstand, anStelle, laenge, richtung, type Projektion } from './geometrie';
import { aufraeumen, naechsteWand, neueId, verteiler, wand } from './projekt';

export const geschoss = (S: Projekt, id: number) => S.geschosse.find((g) => g.id === id);
export const geschossVon = (S: Projekt, d: Geraet) => (d.t === 'lamp' ? d.g : wand(S, d.w)!.g);

/** Ausschnitt mit nur einem Geschoss. Die Elemente sind dieselben Objekte, die Listen sind neu: zum Ändern der Listen immer das ganze Projekt nehmen. */
export function geschossSicht(S: Projekt, g: number): Projekt {
  const walls = S.walls.filter((w) => w.g === g), ids = new Set(walls.map((w) => w.id));
  return {
    ...S, walls, opens: S.opens.filter((o) => ids.has(o.w)), labels: S.labels.filter((l) => l.g === g),
    devs: S.devs.filter((d) => (d.t === 'lamp' ? d.g === g : ids.has(d.w))),
    ...(S.kanaele ? { kanaele: S.kanaele.filter((k) => k.w != null && ids.has(k.w)) } : {}),
    ...(S.netz ? { netz: S.netz.filter((n) => (n.w == null ? n.g === g : ids.has(n.w))) } : {}),
    ...(S.einbauten ? { einbauten: S.einbauten.filter((e) => e.g === g) } : {}), ...(S.trassen ? { trassen: S.trassen.filter((t) => t.g === g) } : {}),
  };
}

/** Höhe des Fußbodens je Geschoss, das unterste liegt auf 0 */
export function hoehenlagen(S: Projekt): Map<number, number> {
  const r = new Map<number, number>();
  let z = 0;
  for (const g of S.geschosse) { r.set(g.id, z); z += g.H + g.decke; }
  return r;
}

/** Geschoss, mit dem ein Projekt aufgeht: das mit dem Verteiler, sonst das unterste mit Wänden */
export function startGeschoss(S: Projekt): number {
  const b = verteiler(S);
  return b ? geschossVon(S, b) : (S.geschosse.find((g) => S.walls.some((w) => w.g === g.id)) ?? S.geschosse[0]).id;
}

/* Steigpunkte */

/** So weit darf eine Wand vom Steigpunkt entfernt sein, damit er das Geschoss erreicht */
const FANG = 0.5;

/** Eigene Steigpunkte, sonst ein Vorschlag am Verteiler mit der ID 0 */
export function steigpunkte(S: Projekt): Steigpunkt[] {
  if (S.steig.length || S.geschosse.length < 2) return S.steig;
  const b = verteiler(S);
  if (!b || b.t === 'lamp') return [];
  const [x, y] = anStelle(wand(S, b.w)!, b.s);
  return [{ id: 0, x, y }];
}

/** Stelle an der Wand, an der ein Steigpunkt das Geschoss erreicht; in Türen und Fenstern geht das nicht. */
export function steigAnschluss(S: Projekt, p: Steigpunkt, g: number): Projektion | null {
  const n = naechsteWand(S, g, [p.x, p.y]);
  return n && n.dist <= FANG && !S.opens.some((o) => o.w === n.w.id && Math.abs(o.s - n.s) < o.l / 2) ? n : null;
}

/* Anlegen und löschen */

/** Üblicher Name nach der Lage zum Erdgeschoss */
function vorschlagName(S: Projekt, stelle: number) {
  const eg = S.geschosse.findIndex((g) => g.name === 'Erdgeschoss'), n = stelle <= eg ? stelle - eg - 1 : stelle - eg;
  let name = eg < 0 ? `Geschoss ${S.geschosse.length + 1}` : n > 0 ? `${n}. Obergeschoss` : n === -1 ? 'Kellergeschoss' : `${-n}. Untergeschoss`;
  for (let i = 2; S.geschosse.some((g) => g.name === name); i++) name = `Geschoss ${i}`;
  return name;
}

export type Uebernahme = 'leer' | 'aussen' | 'alles';

/** Legt ein Geschoss über oder unter `von` an und übernimmt auf Wunsch dessen Wände. Geräte und Öffnungen nie. */
export function geschossAnlegen(S: Projekt, von: number, lage: 'oben' | 'unten', was: Uebernahme): Geschoss {
  const i = S.geschosse.findIndex((g) => g.id === von), vorlage = S.geschosse[i], stelle = lage === 'oben' ? i + 1 : i;
  const neu: Geschoss = { id: neueId(S), name: vorschlagName(S, stelle), H: vorlage.H, decke: vorlage.decke };
  const V = geschossSicht(S, von), waende = was === 'alles' ? V.walls : was === 'aussen' ? aussenwaende(V.walls) : [];
  S.walls.push(...waende.map((w): Wand => ({ ...w, id: neueId(S), g: neu.id, a: [...w.a], b: [...w.b] })));
  if (was === 'alles') S.labels.push(...V.labels.filter((l) => l.art !== 'aussen').map(({ max, ...l }) => ({ ...structuredClone(l), id: neueId(S), g: neu.id })));
  S.geschosse.splice(stelle, 0, neu);
  return neu;
}

export function geschossLoeschen(S: Projekt, id: number) {
  if (S.geschosse.length < 2) return;
  S.geschosse = S.geschosse.filter((g) => g.id !== id);
  S.walls = S.walls.filter((w) => w.g !== id);
  S.labels = S.labels.filter((l) => l.g !== id);
  S.einbauten = S.einbauten?.filter((e) => e.g !== id);
  S.trassen = S.trassen?.filter((t) => t.g !== id);
  S.devs = S.devs.filter((d) => d.t !== 'lamp' || d.g !== id);
  S.netz = S.netz?.filter((n) => n.g !== id);
  aufraeumen(S);
}

/** Wände, an die man von außen herankommt: flutet ein Raster von außerhalb des Grundrisses. */
export function aussenwaende(walls: Wand[]): Wand[] {
  if (!walls.length) return [];
  const p = walls.flatMap((w) => [w.a, w.b]), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), b = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
  const zelle = Math.max(0.1, Math.max(b, h) / 600), rand = 3, nx = Math.ceil(b / zelle) + 2 * rand + 1, ny = Math.ceil(h / zelle) + 2 * rand + 1;
  const feld = ([x, y]: Punkt) => (Math.round((y - y0) / zelle) + rand) * nx + Math.round((x - x0) / zelle) + rand;
  /** 1: Wand, 2: außen */
  const raster = new Uint8Array(nx * ny);
  for (const w of walls) {
    const L = laenge(w), n = Math.ceil(L / (zelle / 2));
    for (let i = 0; i <= n; i++) raster[feld(anStelle(w, (L * i) / n))] = 1;
  }
  const offen = [0];
  raster[0] = 2;
  while (offen.length) {
    const i = offen.pop()!, x = i % nx;
    for (const j of [x > 0 ? i - 1 : -1, x < nx - 1 ? i + 1 : -1, i - nx, i + nx]) {
      if (j >= 0 && j < raster.length && !raster[j]) { raster[j] = 2; offen.push(j); }
    }
  }
  return walls.filter((w) => {
    const L = laenge(w), u = richtung(w);
    return [0.1, 0.3, 0.5, 0.7, 0.9].some((f) => [2 * zelle, -2 * zelle].some((v) => {
      const q = anStelle(w, L * f);
      return raster[feld([q[0] - u[1] * v, q[1] + u[0] * v])] === 2;
    }));
  });
}

/* Ältere Projekte */

/** Projekte bis Version 0.8 kannten nur ein Geschoss, bis 0.12 keine Schaltgruppen. Unbekanntes bleibt unverändert, geprüft wird in pruefen.ts. */
export function aufNeuenStand(x: unknown): Projekt {
  const o = x as Projekt & { H?: number; bg?: Vorlage };
  if (!o || typeof o !== 'object' || Array.isArray(o) || (o.geschosse && o.gruppen)) return o;
  if (o.geschosse) return { ...o, gruppen: [] };
  const { H, bg, ...rest } = o, id = o.n + 1;
  const mit = <T>(l: T[]) => (Array.isArray(l) ? l.map((e) => ({ ...e, g: id })) : l);
  return {
    ...rest, n: id, geschosse: [{ id, name: 'Erdgeschoss', H: H!, decke: 0.3, ...(bg ? { bg } : {}) }], steig: [],
    gruppen: [], walls: mit(o.walls), labels: mit(o.labels),
    devs: Array.isArray(o.devs) ? o.devs.map((d) => (d?.t === 'lamp' ? { ...d, g: id } : d)) : o.devs,
  };
}

/** Liegen zwei Steigpunkte praktisch aufeinander? */
export const steigVorhanden = (S: Projekt, p: Punkt) => S.steig.find((s) => abstand([s.x, s.y], p) < 0.3);
