/** Bauform der Wände, Steckdosen mit eigenem Stromkreis und Leitungen, die von Hand geführt sind. */
import { eigenerKreis, einsatzAbtrennen } from '../modell/anschliessen';
import { BAUFORMEN, bauformVon } from '../modell/bauform';
import { abstand, anStelle, auf } from '../modell/geometrie';
import { aussenwaende, hoehenlagen } from '../modell/geschosse';
import { einsaetze, finden, geraet, geraetName, naechsteWand, wand } from '../modell/projekt';
import { einsaetzeIn, rahmen } from '../modell/rahmen';
import type { Bauform, Leitung, Punkt, Wand, WandGeraet } from '../modell/typen';
import { esc, toast } from './hilfen';
import { aendern, z, zeichnen } from './zustand';
import { hinweisZeigen, werkzeugWaehlen } from './werkzeuge';

const haken = (k: string, titel: string, an: boolean) => `<label class="chk"><input type="checkbox" id="w-${k}" data-wandart="${k}"${an ? ' checked' : ''}>${titel}</label>`;
const knopf = (k: string, titel: string, mehr = '') => `<button class="wide" data-wandact="${k}"${mehr}>${titel}</button>`;

export const wandFelder = (w: Wand) => `<label>Bauform<select id="w-bauform" data-wandart="bauform">${(Object.keys(BAUFORMEN) as Bauform[]).map((k) => `<option value="${k}"${k === (w.bauform ?? 'mauer') ? ' selected' : ''}>${BAUFORMEN[k].name}</option>`).join('')}</select></label>`
  + haken('tragend', 'Tragende Wand', !!w.tragend)
  + (w.tragend && bauformVon(w).schlitz ? '<div class="stufe pruefen"><span>Schlitze und Durchbrüche vorher mit der Tragwerksplanung klären.</span></div>' : '')
  + `<p class="note">${bauformVon(w).schlitz ? 'Leitungen brauchen Schlitze.' : 'Keine Schlitze nötig.'} Voreingestellte Verlegeart ${bauformVon(w).verlegeart}.</p>`
  + `<details><summary>Für weitere Wände übernehmen</summary>${knopf('aussen', 'Alle Außenwände')}${knopf('innen', 'Alle Innenwände')}${knopf('alle', 'Alle Wände im Geschoss')}</details>`;

export function steckdosenFelder(d: WandGeraet): string {
  const nachbarn = rahmen(einsaetzeIn(z.S)).find((r) => r.ids.includes(d.id))?.ids.filter((id) => id !== d.id) ?? [];
  return (einsaetze(d) > 1 ? '<p class="note">Die Steckdosen im Rahmen sind gebrückt und zählen als ein Anschluss.</p>' + (d.status ? '' : '<h3>Eine davon getrennt versorgen</h3><div class="two">' + knopf('links', 'Linke abtrennen') + knopf('rechts', 'Rechte abtrennen') + '</div>') : '')
    + haken('eigen', 'Eigener Stromkreis, zum Beispiel für die Waschmaschine', !!d.eigen)
    + (nachbarn.length ? '<h3>Im selben Rahmen</h3>' + nachbarn.map((id) => { const g = geraet(z.S, id), t = finden(z.S, id); return t ? `<button class="row" data-sel="${id}"><span>${esc(g ? geraetName(g) : 'Datendose')}${g?.t === 'socket' && g.eigen ? '<small>eigener Stromkreis</small>' : ''}</span><b>zeigen</b></button>` : ''; }).join('') : '');
}

/* Leitungen von Hand */

export function wegFelder(c: Leitung): string {
  const an = z.umhaengen?.id === c.id ? z.umhaengen.ende : '', name = (id: number) => esc(geraetName(geraet(z.S, id)!));
  const ende = (e: 'a' | 'b') => knopf('ende', an === e ? 'Jetzt neues Gerät antippen …' : `Ende „${name(c[e])}“ umhängen`, ` data-ende="${e}" aria-pressed="${an === e}"`);
  return '<h3>Verlauf</h3><p class="note">Leitung im Plan anfassen und an eine andere Wand ziehen. Punkte lassen sich weiter verschieben.</p>'
    + (z.wege.get(c.id)?.ohneVia ? '<p class="warn">Der gezogene Weg ist nicht mehr möglich, gezeigt wird der kürzeste.</p>' : '')
    + (c.via ?? []).map((v, i) => `<div class="two"><label>Punkt ${i + 1}<select id="w-via${i}" data-wandart="via" data-i="${i}"><option value="o"${v.z === 'o' ? ' selected' : ''}>oben an der Wand</option><option value="u"${v.z === 'u' ? ' selected' : ''}>unten an der Wand</option></select></label>${knopf('viaweg', 'Entfernen', ` data-i="${i}"`)}</div>`).join('')
    + (c.via ? knopf('auto', 'Wieder selbsttätig führen') : '') + ende('a') + ende('b');
}

/** Ziehpunkte der gewählten Leitung */
export function wegPunkte(g: number): string {
  const t = finden(z.S, z.sel);
  return t?.k !== 'cables' || z.nurLesen ? '' : (t.o.via ?? []).map((v) => { const w = wand(z.S, v.w); if (!w || w.g !== g) return ''; const p = anStelle(w, v.s); return `<circle cx="${p[0]}" cy="${p[1]}" r="${Math.max(0.09, 7 / z.cam.k)}" fill="var(--paper)" stroke="var(--acc)" stroke-width=".04" pointer-events="none"/>`; }).join('');
}
/** Merkt beim Anfassen, welcher Punkt bewegt wird oder wo ein neuer dazwischenkommt */
export function wegAnfassen(c: Leitung, p: Punkt): { i: number; neu: boolean; zone: 'o' | 'u' } {
  const via = c.via ?? [], ort = (i: number) => anStelle(wand(z.S, via[i].w)!, via[i].s), nah = via.findIndex((v, i) => wand(z.S, v.w)?.g === z.g && abstand(ort(i), p) < Math.max(0.25, 14 / z.cam.k));
  if (nah >= 0) return { i: nah, neu: false, zone: via[nah].z };
  const weg = z.wege.get(c.id);
  if (!weg) return { i: via.length, neu: true, zone: 'o' };
  let beste = { l: Infinity, k: 0 };
  weg.pts.forEach((q, k) => {
    const v = weg.pts[k - 1];
    if (!v || weg.g[k] !== z.g || weg.g[k - 1] !== z.g || Math.hypot(q[0] - v[0], q[1] - v[1]) < 0.01) return;
    const l = auf({ a: [v[0], v[1]], b: [q[0], q[1]] } as Wand, p).dist;
    if (l < beste.l - 1e-6) beste = { l, k };
  });
  // Punkte, die auf dem Weg vor der angefassten Stelle liegen, bleiben davor
  let i = 0, ab = 0;
  for (const v of via) { const q = anStelle(wand(z.S, v.w)!, v.s), k = weg.pts.findIndex((x, n) => n >= ab && Math.hypot(x[0] - q[0], x[1] - q[1]) < 0.02); if (k < 0 || k >= beste.k) break; ab = k; i++; }
  const f = z.S.geschosse.find((x) => x.id === z.g)!, h = (weg.pts[beste.k]?.[2] ?? 0) - hoehenlagen(z.S).get(z.g)!;
  return { i, neu: true, zone: h > f.H / 2 ? 'o' : 'u' };
}
export function wegZiehen(c: Leitung, griff: { i: number; neu: boolean; zone: 'o' | 'u' }, p: Punkt) {
  const n = naechsteWand(z.S, z.g, p);
  if (!n || n.dist > 0.8) return;
  const v = { w: n.w.id, s: Math.round(n.s * 20) / 20, z: griff.zone };
  c.via ??= [];
  if (griff.neu) { c.via.splice(griff.i, 0, v); griff.neu = false; } else c.via[griff.i] = v;
}

/* Eingaben */

export function wandartEingabe(el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) {
  const k = el.dataset.wandart!, t = finden(z.S, z.sel), an = el instanceof HTMLInputElement && el.checked;
  if (!t) return;
  if (k === 'eigen' && t.k === 'devs' && t.o.t === 'socket') {
    const id = t.o.id;
    let ok = true;
    aendern(() => { if (an) ok = eigenerKreis(z.S, id); else delete (geraet(z.S, id) as WandGeraet).eigen; });
    if (!ok) toast('Hier liegen vorhandene Leitungen. Bitte erst entscheiden, ob sie zurückgebaut werden.', 7000);
    else if (!an) toast('Die Leitung zum Verteiler bleibt. Zum Brücken die Leitung löschen und neu verbinden.', 7000);
    return zeichnen();
  }
  aendern(() => {
    if (t.k === 'walls' && k === 'bauform') { if (el.value === 'mauer') delete t.o.bauform; else t.o.bauform = el.value as Bauform; }
    else if (t.k === 'walls' && k === 'tragend') { if (an) t.o.tragend = true; else delete t.o.tragend; }
    else if (t.k === 'cables' && k === 'via') t.o.via![+el.dataset.i!].z = el.value as 'o' | 'u';
  });
}
export function wandartKlick(el: HTMLElement) {
  const k = el.dataset.wandact!, t = finden(z.S, z.sel);
  if (!t) return;
  if (t.k === 'walls') {
    const im = z.S.walls.filter((w) => w.g === t.o.g), aussen = new Set(aussenwaende(im)), ziel = im.filter((w) => w !== t.o && (k === 'alle' || aussen.has(w) === (k === 'aussen')));
    aendern(() => { for (const w of ziel) { if (t.o.bauform) w.bauform = t.o.bauform; else delete w.bauform; if (t.o.tragend) w.tragend = true; else delete w.tragend; } });
    return toast(`Für ${ziel.length} ${ziel.length === 1 ? 'weitere Wand' : 'weitere Wände'} übernommen.`);
  }
  if (t.k === 'devs' && (k === 'links' || k === 'rechts')) return aendern(() => { z.sel = einsatzAbtrennen(z.S, t.o.id, k) ?? z.sel; });
  if (t.k !== 'cables') return;
  if (k === 'auto') return aendern(() => { delete t.o.via; });
  if (k === 'viaweg') return aendern(() => { t.o.via!.splice(+el.dataset.i!, 1); if (!t.o.via!.length) delete t.o.via; });
  if (k === 'ende') {
    const ende = el.dataset.ende as 'a' | 'b', c = t.o;
    if (c.status) return toast('Vorhandene Leitungen bleiben, wie sie sind.');
    if (z.umhaengen?.id === c.id && z.umhaengen.ende === ende) return werkzeugWaehlen('select');
    werkzeugWaehlen('cable');
    z.sel = c.id;
    z.umhaengen = { id: c.id, ende };
    z.from = ende === 'a' ? c.b : c.a;
    hinweisZeigen();
    zeichnen();
  }
}
