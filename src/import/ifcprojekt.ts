/** Macht aus den Bauteilen eines IFC-Modells ein Projekt mit Geschossen, Wänden, Öffnungen, Räumen und Geräten. */
import type { Geraet, Oeffnung, Projekt, Punkt, Vorlage, Wand } from '../modell/typen';
import { abstand, auf, dicke, flaeche, imVieleck, laenge, richtung } from '../modell/geometrie';
import { aufraeumen, leeresProjekt, naechsteWand, neueId } from '../modell/projekt';
import type { Ebenen, Linie } from './dxf';
import { grenzen, mitte, normale, umriss, type Gebaeude, type IfcGeschoss, type Netz } from './ifc';
import { endenAnschliessen, type ErkannteWand } from './waende';

export interface IfcErgebnis {
  S: Projekt;
  /** Vorlage je Geschoss-ID, noch ohne ID */
  vorlagen: { g: number; ebenen: Ebenen; vorlage: Omit<Vorlage, 'id'> }[];
  /** Was übernommen wurde, zum Anzeigen */
  zahlen: [string, number][];
  hinweise: string[];
}

/** Dickere Bauteile sind keine Wände mehr, sondern etwa Kamine */
const MAX_DICKE = 0.9;
const runden = (v: number) => +v.toFixed(3);
const median = (l: number[]) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];

/** Wandachsen mit Dicke. Gerade Wände ergeben ein Stück, runde und abgewinkelte mehrere. */
export function wandAchsen(n: Netz): ErkannteWand[] {
  interface Seite { n: Punkt; c: number; lo: number; hi: number }
  const seiten: Seite[] = [], entlang = (s: Seite, p: ArrayLike<number>) => -s.n[1] * p[0] + s.n[0] * p[1];
  for (const [i, j, k] of n.d) {
    const e = [n.p[i], n.p[j], n.p[k]], f = normale(e[0], e[1], e[2]);
    if (!f || Math.abs(f[2]) > 0.02) continue;
    const l = Math.hypot(f[0], f[1]), v: Punkt = [f[0] / l, f[1] / l], c = v[0] * e[0][0] + v[1] * e[0][1];
    let s = seiten.find((x) => x.n[0] * v[0] + x.n[1] * v[1] > 0.9998 && Math.abs(x.n[0] * e[0][0] + x.n[1] * e[0][1] - x.c) < 0.003);
    if (!s) seiten.push((s = { n: v, c, lo: Infinity, hi: -Infinity }));
    for (const p of e) { const t = entlang(s, p); s.lo = Math.min(s.lo, t); s.hi = Math.max(s.hi, t); }
  }
  seiten.sort((a, b) => b.hi - b.lo - (a.hi - a.lo));
  const lang = seiten[0];
  if (!lang) return [];
  const stueck = (s: Seite, quer: number, lo: number, hi: number, t: number): ErkannteWand => {
    const p = (x: number): Punkt => [s.n[0] * quer - s.n[1] * x, s.n[1] * quer + s.n[0] * x];
    return { a: p(lo), b: p(hi), t: runden(t) };
  };
  const [q0, q1] = grenzen(n.p.map((p) => lang.n[0] * p[0] + lang.n[1] * p[1])), [l0, l1] = grenzen(n.p.map((p) => entlang(lang, p)));
  if (q1 - q0 <= MAX_DICKE && lang.hi - lang.lo >= 0.6 * (l1 - l0)) return q1 - q0 < 0.01 || l1 - l0 < 0.1 ? [] : [stueck(lang, (q0 + q1) / 2, l0, l1, q1 - q0)];

  // Gegenüberliegende Seiten zu Wandstücken zusammenfassen
  const stuecke: ErkannteWand[] = [], benutzt = new Set<Seite>();
  for (const s of seiten) {
    if (benutzt.has(s)) continue;
    const gegen = seiten.flatMap((o) => {
      const t = s.c + o.c, lo = Math.max(s.lo, -o.hi), hi = Math.min(s.hi, -o.lo);
      return !benutzt.has(o) && s.n[0] * o.n[0] + s.n[1] * o.n[1] < -0.999 && t > 0.03 && t <= MAX_DICKE && hi - lo > 0.05 ? [{ o, t, lo, hi }] : [];
    }).sort((a, b) => a.t - b.t)[0];
    if (!gegen || gegen.hi - gegen.lo < gegen.t * 0.3) continue;
    benutzt.add(s).add(gegen.o);
    stuecke.push(stueck(s, s.c - gegen.t / 2, gegen.lo, gegen.hi, gegen.t));
  }
  return bogenGlaetten(stuecke);
}

/** Verkettet kurze Stücke einer Rundung und fasst sie zu möglichst wenigen geraden Stücken zusammen, Abweichung höchstens 2 cm. */
function bogenGlaetten(alle: ErkannteWand[]): ErkannteWand[] {
  const offen = [...alle], r: ErkannteWand[] = [];
  while (offen.length) {
    const erste = offen.shift()!, kette: Punkt[] = [erste.a, erste.b];
    for (let weiter = true; weiter;) {
      weiter = false;
      for (const vorn of [false, true]) {
        const ende = vorn ? kette[0] : kette[kette.length - 1], davor = vorn ? kette[1] : kette[kette.length - 2], u = richtung({ a: davor, b: ende });
        const i = offen.findIndex((w) => {
          const [nah, fern] = abstand(w.a, ende) < abstand(w.b, ende) ? [w.a, w.b] : [w.b, w.a], v = richtung({ a: nah, b: fern });
          return abstand(nah, ende) < 0.15 && u[0] * v[0] + u[1] * v[1] > 0.85 && Math.abs((w.t ?? 0) - (erste.t ?? 0)) < 0.03;
        });
        if (i < 0) continue;
        const [w] = offen.splice(i, 1), [nah, fern] = abstand(w.a, ende) < abstand(w.b, ende) ? [w.a, w.b] : [w.b, w.a];
        const naht: Punkt = [(nah[0] + ende[0]) / 2, (nah[1] + ende[1]) / 2];
        if (vorn) { kette[0] = naht; kette.unshift(fern); } else { kette[kette.length - 1] = naht; kette.push(fern); }
        weiter = true;
      }
    }
    const teilen = (p: Punkt[]): Punkt[] => {
      const s = { a: p[0], b: p[p.length - 1] };
      if (p.length < 3 || laenge(s) < 1e-6) return p;
      let weit = 0, k = 0;
      p.forEach((q, i) => { const d = auf(s, q).dist; if (d > weit) { weit = d; k = i; } });
      return weit <= 0.02 ? [s.a, s.b] : [...teilen(p.slice(0, k + 1)).slice(0, -1), ...teilen(p.slice(k))];
    };
    const p = teilen(kette);
    for (let i = 1; i < p.length; i++) if (abstand(p[i - 1], p[i]) > 0.02) r.push({ a: p[i - 1], b: p[i], t: erste.t });
  }
  return r;
}

/** Drehung in Grad, mit der die meisten Wände waagerecht oder senkrecht liegen */
function hauptrichtung(ws: ErkannteWand[]) {
  const winkel = ws.map((w) => { const u = richtung(w); return { l: laenge(w), w: (((Math.atan2(u[1], u[0]) * 180) / Math.PI) % 90 + 90) % 90 }; });
  const nah = (a: number, b: number) => ((a - b + 135) % 90) - 45;
  let bester = 0, summe = -1;
  for (const { w } of winkel) {
    const s = winkel.reduce((x, y) => x + (Math.abs(nah(y.w, w)) < 1 ? y.l : 0), 0);
    if (s > summe + 1e-9) { summe = s; bester = w; }
  }
  const gruppe = winkel.filter((x) => Math.abs(nah(x.w, bester)) < 1), l = gruppe.reduce((s, x) => s + x.l, 0);
  const w = bester + (l ? gruppe.reduce((s, x) => s + nah(x.w, bester) * x.l, 0) / l : 0);
  return w > 45 ? w - 90 : w;
}

/** Punkt im Raum mit möglichst viel Abstand zum Rand, für die Beschriftung */
function innenpunkt(p: Punkt[]): Punkt {
  const [x0, x1] = grenzen(p.map((q) => q[0])), [y0, y1] = grenzen(p.map((q) => q[1])), seiten = p.map((a, i) => ({ a, b: p[(i + 1) % p.length] })).filter((s) => laenge(s) > 1e-6);
  let bester: Punkt = [(x0 + x1) / 2, (y0 + y1) / 2], weit = -1;
  for (const [i, j] of [[10, 10], ...Array.from({ length: 361 }, (_, k) => [1 + (k % 19), 1 + Math.floor(k / 19)])]) {
    const q: Punkt = [x0 + ((x1 - x0) * i) / 20, y0 + ((y1 - y0) * j) / 20];
    if (!imVieleck(q, p)) continue;
    const d = Math.min(...seiten.map((s) => auf(s, q).dist));
    if (d > weit + 0.05) { weit = d; bester = q; }
  }
  return bester;
}

export function projektAusIfc(G: Gebaeude): IfcErgebnis | null {
  const hinweise = [...G.hinweise], S = leeresProjekt(G.name || undefined);
  const achsen = G.waende.map((w) => ({ w, teile: wandAchsen(w.netz) })), ohne = achsen.filter((a) => !a.teile.length).length;
  if (ohne === achsen.length) return null;
  if (ohne) hinweise.push(`${ohne} ${ohne === 1 ? 'Wand hat eine Form' : 'Wände haben eine Form'}, die die App nicht lesen kann, zum Beispiel schräg. Bitte im Plan ergänzen.`);

  // Geschosse: nur die mit Wänden; fast gleich hohe werden zusammengelegt
  const zUnten = (n: Netz) => grenzen(n.p.map((p) => p[2]))[0], mitWand = new Set(achsen.filter((a) => a.teile.length).map((a) => a.w.g));
  let stufen: IfcGeschoss[] = G.geschosse.filter((g) => mitWand.has(g.id));
  if (!stufen.length) stufen = [{ id: -1, name: 'Erdgeschoss', z: Math.min(...achsen.filter((a) => a.teile.length).map((a) => zUnten(a.w.netz))) }];
  stufen = stufen.filter((g, i) => !i || g.z - stufen[i - 1].z >= 0.3);
  /** Geschoss eines Bauteils; ohne Angabe oder in einem ausgelassenen Geschoss nach der Höhe */
  const stufe = (g: number | null, z: number) => stufen.find((s) => s.id === g) ?? [...stufen].reverse().find((s) => s.z <= z + 0.3) ?? stufen[0];
  const weg = G.geschosse.filter((g) => !mitWand.has(g.id));
  if (weg.length) hinweise.push(`Ohne Wände, deshalb nicht als Geschoss angelegt: ${weg.map((g) => g.name || 'ohne Namen').join(', ')}.`);

  // Das Haus gerade ausrichten und in den Nullpunkt schieben
  const grad = hauptrichtung(achsen.flatMap((a) => a.teile)), w0 = (-grad * Math.PI) / 180, [co, si] = [Math.cos(w0), Math.sin(w0)];
  const drehen = (p: ArrayLike<number>): Punkt => [p[0] * co - p[1] * si, p[0] * si + p[1] * co];
  const ecken = achsen.flatMap((a) => a.teile.flatMap((t) => [drehen(t.a), drehen(t.b)])), [x0, x1] = grenzen(ecken.map((p) => p[0])), [y0, y1] = grenzen(ecken.map((p) => p[1]));
  const RAND = 1, lage = (p: ArrayLike<number>): Punkt => { const q = drehen(p); return [q[0] - x0 + RAND, q[1] - y0 + RAND]; };
  const breite = x1 - x0 + 2 * RAND, tiefe = y1 - y0 + 2 * RAND;
  const lageNetz = (n: Netz): Netz => ({ d: n.d, p: n.p.map((p) => [...lage(p), p[2]] as [number, number, number]) });
  if (Math.abs(grad) > 0.1) hinweise.push(`Das Gebäude war um ${Math.abs(grad).toFixed(0)}° gedreht und liegt im Plan jetzt gerade.`);

  // Raumhöhen aus den Räumen, sonst aus dem Abstand der Geschosse
  const neu = new Map<IfcGeschoss, number>(), namen = new Set<string>();
  S.geschosse = stufen.map((g, i) => {
    const hoehen = G.raeume.filter((r) => stufe(r.g, zUnten(r.netz)) === g).map((r) => { const [a, b] = grenzen(r.netz.p.map((p) => p[2])); return b - a; }).filter((h) => h > 1.5);
    const wandhoehen = achsen.filter((a) => a.teile.length && stufe(a.w.g, zUnten(a.w.netz)) === g).map((a) => { const [u, o] = grenzen(a.w.netz.p.map((p) => p[2])); return o - u; });
    const ab = i + 1 < stufen.length ? stufen[i + 1].z - g.z : null;
    let H = hoehen.length ? median(hoehen) : ab != null ? Math.min(ab - 0.2, median(wandhoehen)) : median(wandhoehen);
    if (ab != null) H = Math.min(H, ab);
    H = Math.max(1, Math.min(20, H));
    let name = (g.name || `Geschoss ${i + 1}`).slice(0, 40);
    for (let k = 2; namen.has(name); k++) name = `${(g.name || 'Geschoss').slice(0, 34)} ${k}`;
    namen.add(name);
    const id = neueId(S);
    neu.set(g, id);
    return { id, name, H: runden(H), decke: runden(ab == null ? 0.3 : Math.max(0, Math.min(5, ab - H))) };
  });

  // Wände je Geschoss, Enden an querende Wände anschließen
  const teileVon = new Map<number, Wand[]>();
  for (const g of stufen) {
    const liste = achsen.filter((a) => stufe(a.w.g, zUnten(a.w.netz)) === g).flatMap((a) => a.teile.map((t) => ({ von: a.w.id, t: { a: lage(t.a), b: lage(t.b), t: t.t } })));
    endenAnschliessen(liste.map((x) => x.t));
    for (const { von, t } of liste) {
      if (laenge(t) < 0.05) continue;
      const w: Wand = { id: neueId(S), g: neu.get(g)!, a: t.a, b: t.b, t: t.t };
      S.walls.push(w);
      teileVon.set(von, [...(teileVon.get(von) ?? []), w]);
    }
  }

  // Öffnungen
  let durchgang = 0, verloren = 0;
  for (const o of G.oeffnungen) {
    const n = lageNetz(o.netz), [mx, my] = mitte(n), [u, ob] = grenzen(n.p.map((p) => p[2])), g = stufe(o.wand == null ? o.g : G.waende.find((w) => w.id === o.wand)!.g, u), G2 = neu.get(g)!;
    const nah = (o.wand == null ? S.walls.filter((w) => w.g === G2) : teileVon.get(o.wand) ?? []).map((w) => auf(w, [mx, my])).sort((a, b) => a.dist - b.dist)[0];
    if (!nah || nah.dist > 0.6) { if (o.art) verloren++; continue; }
    const r = richtung(nah.w), [lo, hi] = grenzen(n.p.map((p) => (p[0] - nah.w.a[0]) * r[0] + (p[1] - nah.w.a[1]) * r[1]));
    const [q0, q1] = grenzen(n.p.map((p) => -(p[0] - nah.w.a[0]) * r[1] + (p[1] - nah.w.a[1]) * r[0])), t = dicke(nah.w) / 2 - 0.02;
    const unten = Math.max(0, u - g.z), oben = ob - g.z;
    if (!o.art) {
      // Leere Öffnungen: bis zum Boden ist es ein Durchgang, sonst Nische oder Aussparung
      if (q0 > -t || q1 < t || unten > 0.3 || oben < 1.8 || hi - lo < 0.5) continue;
      durchgang++;
    }
    const L = laenge(nah.w), l = Math.min(L, hi - lo), hoch = S.geschosse.find((x) => x.id === G2)!.H;
    if (l < 0.1 || oben <= unten || unten >= hoch) { if (o.art) verloren++; continue; }
    S.opens.push({ id: neueId(S), t: o.art ?? 'door', w: nah.w.id, s: runden(Math.max(l / 2, Math.min(L - l / 2, (lo + hi) / 2))), l: runden(l), z: [runden(unten), runden(oben)] } satisfies Oeffnung);
  }
  if (durchgang) hinweise.push(`${durchgang} ${durchgang === 1 ? 'Durchgang ohne Türblatt ist' : 'Durchgänge ohne Türblatt sind'} als Tür eingetragen.`);
  if (verloren) hinweise.push(`${verloren} ${verloren === 1 ? 'Tür oder Fenster liegt' : 'Türen oder Fenster liegen'} an keiner erkannten Wand und ${verloren === 1 ? 'fehlt' : 'fehlen'}, zum Beispiel in einer Glasfassade.`);

  // Räume; Sammelflächen, die andere Räume enthalten, bleiben weg
  const raeume = G.raeume.map((r) => { const n = lageNetz(r.netz), p = umriss(n), [x, y] = p ? innenpunkt(p) : mitte(n); return { r, p, x, y, g: neu.get(stufe(r.g, zUnten(r.netz)))! }; });
  const einzeln = raeume.filter((a) => !a.p || raeume.filter((b) => b !== a && b.g === a.g && b.p && Math.abs(flaeche(b.p)) < Math.abs(flaeche(a.p!)) && imVieleck([b.x, b.y], a.p!)).length < 2);
  for (const { r, p, x, y, g } of einzeln) S.labels.push({ id: neueId(S), g, x: runden(x), y: runden(y), name: (r.name || 'Raum').slice(0, 40), ...(p && p.length <= 1000 ? { p: p.map((q): Punkt => [runden(q[0]), runden(q[1])]) } : {}) });
  const formlos = einzeln.filter((x) => !x.p).length;
  if (formlos) hinweise.push(`Bei ${formlos} ${formlos === 1 ? 'Raum' : 'Räumen'} ließ sich die Fläche nicht bestimmen, nur der Name ist da.`);

  // Elektrogeräte
  const frei: string[] = [];
  const verteiler = G.geraete.filter((d) => d.art === 'board').sort((a, b) => +/haupt|\bhv\b|z(ä|ae)hler/i.test(b.name) - +/haupt|\bhv\b|z(ä|ae)hler/i.test(a.name) || a.ort[2] - b.ort[2]);
  let geraten = 0;
  for (const d of [...verteiler, ...G.geraete.filter((x) => x.art !== 'board')]) {
    const g = stufe(d.g, d.ort[2]), id = neu.get(g)!, [x, y] = lage(d.ort), H = S.geschosse.find((q) => q.id === id)!.H;
    if (d.art === 'lamp') S.devs.push({ id: neueId(S), t: 'lamp', g: id, x: runden(x), y: runden(y) });
    else {
      const n = naechsteWand(S, id, [x, y]);
      if (!n || n.dist - dicke(n.w) / 2 > 0.3) { frei.push(d.name || 'ohne Namen'); continue; }
      const haupt = d.art === 'board' && !S.devs.some((q) => q.t === 'board');
      S.devs.push({
        id: neueId(S), t: d.art === 'board' && !haupt ? 'sub' : d.art, w: n.w.id, s: runden(n.s), d: n.d, h: runden(Math.max(0.05, Math.min(H - 0.1, d.ort[2] - g.z))),
        ...(d.name && (d.art === 'big' || d.art === 'board') ? { name: d.name } : {}),
      } satisfies Geraet);
    }
    if (d.geraten) geraten++;
  }
  if (geraten) hinweise.push(`${geraten} ${geraten === 1 ? 'Elektrogerät' : 'Elektrogeräte'} nur am Namen erkannt. Bitte prüfen.`);
  if (frei.length) hinweise.push(`${frei.length} ${frei.length === 1 ? 'Gerät hängt' : 'Geräte hängen'} an keiner Wand und ${frei.length === 1 ? 'fehlt' : 'fehlen'}: ${[...new Set(frei)].slice(0, 5).join(', ')}.`);
  if (S.devs.some((d) => d.t === 'big')) hinweise.push('Die Leistung der Großverbraucher steht nicht im Modell. Bitte am Gerät eintragen.');

  // Übrige Bauteile als Vorlage; was weit außerhalb liegt, etwa Gelände, bleibt weg
  const ebenen = new Map<number, Ebenen>();
  for (const v of G.vorlage) {
    const e = ebenen.get(neu.get(stufe(v.g, v.z))!) ?? {};
    const drin = ([a, b]: Punkt) => a > 0 && b > 0 && a < breite && b < tiefe;
    const l = v.linien.map((k): [Punkt, Punkt] => [lage([k[0], k[1]]), lage([k[2], k[3]])]).filter(([a, b]) => drin(a) && drin(b)).map(([a, b]): Linie => [runden(a[0]), runden(a[1]), runden(b[0]), runden(b[1])]);
    if (l.length) (e[v.ebene] ??= []).push(...l);
    ebenen.set(neu.get(stufe(v.g, v.z))!, e);
  }
  const vorlagen = [...ebenen].filter(([, e]) => Object.keys(e).length).map(([g, e]) => ({ g, ebenen: e, vorlage: { k: 'ifc' as const, w: runden(breite), h: runden(tiefe), s: 1, on: true, off: [] } }));

  aufraeumen(S);
  const zahl = (t: string) => S.devs.filter((d) => d.t === t).length;
  const zahlen = ([
    ['Geschosse', S.geschosse.length], ['Wände', S.walls.length], ['Türen', S.opens.filter((o) => o.t === 'door').length], ['Fenster', S.opens.filter((o) => o.t === 'window').length], ['Räume', S.labels.length],
    ['Verteiler', zahl('board') + zahl('sub')], ['Steckdosen', zahl('socket')], ['Schalter', zahl('switch')], ['Leuchten', zahl('lamp')], ['Großverbraucher', zahl('big')],
  ] as [string, number][]).filter((x, i) => i < 5 || x[1]);
  return { S, vorlagen, zahlen, hinweise };
}
