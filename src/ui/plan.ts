/** Grundriss als SVG: Darstellung und Eingabe. */
import type { Geraet, Punkt, Rechteck, Wand } from '../modell/typen';
import { abstand, anStelle, auf, dicke, richtung, WANDDICKE } from '../modell/geometrie';
import { aufraeumen, finden, freieSeiten, geraet, istGeraetTyp, naechsteWand, neueId, raumAnlegen, wand, wandAnlegen } from '../modell/projekt';
import type { Stufe } from '../rechnen/stromkreis';
import { $, esc, farbe, meter, toast, zahl } from './hilfen';
import { seitenleiste } from './seitenleiste';
import { ansichtAusrichten } from './ansicht3d';
import { leuchteSetzen, setzen, verbinden, werkzeugWaehlen } from './werkzeuge';
import { aendern, berechnen, schrittMerken, speichern, vorlagen, z, zeichnen } from './zustand';

const svg = $<SVGSVGElement>('plan');

/* Darstellung */

/** Symbolmitte eines Geräts, vor die Wand gerückt */
function symbolOrt(d: Geraet): Punkt {
  if (d.t === 'lamp') return [d.x, d.y];
  const w = wand(z.S, d.w)!, u = richtung(w), p = anStelle(w, d.s), f = dicke(w) / 2 + 0.14;
  return [p[0] - u[1] * d.d * f, p[1] + u[0] * d.d * f];
}

const SYMBOLE: Record<Geraet['t'], string> = {
  socket: '<path d="M-.13 .12a.13 .13 0 0 1 .26 0M0 -.01V-.1M-.1 -.1H.1"/>',
  switch: '<circle r=".07"/><path d="M.05 .05L.17 .2L.24 .15"/>',
  lamp: '<circle r=".17"/><path d="M-.12 -.12L.12 .12M.12 -.12L-.12 .12"/>',
  big: '<path d="M-.17 -.1H.17V.18H-.17zM.03 -.06L-.05 .05H.05L-.03 .14"/>',
  board: '<path d="M-.28 -.12H.28V.12H-.28zM-.28 0H.28M-.09 -.12V0M.09 -.12V0"/>',
};

function symbol(d: Geraet) {
  const [x, y] = symbolOrt(d), an = z.sel === d.id || z.from === d.id;
  const c = an ? 'var(--acc)' : farbe(z.kreise.vonGeraet.get(d.id), 'var(--ink)');
  let a = 0;
  if (d.t !== 'lamp') { const u = richtung(wand(z.S, d.w)!); a = (Math.atan2(u[0] * d.d, -u[1] * d.d) * 180) / Math.PI - 90; }
  return `<g transform="translate(${x} ${y}) rotate(${a})" fill="var(--paper)" stroke="${c}" stroke-width=".035" stroke-linecap="round"><circle r=".25" stroke="none" fill="${an ? 'var(--acc)' : 'none'}" opacity=".2"/>${SYMBOLE[d.t]}</g>`;
}

const ZEICHEN: Record<Stufe, [string, string]> = {
  ok: ['#1f7a3f', 'M-4 0L-1 3L4 -3'], pruefen: ['#8a5a00', 'M0 -5V1M0 4V4.1'], unzulaessig: ['#b3202c', 'M-3 -3L3 3M3 -3L-3 3'],
};
/** Prüfzeichen auf der Mitte einer Leitung; Form und Farbe unterscheiden sich */
function pruefzeichen(id: number, p: Punkt[]) {
  const e = z.pruefung?.leitungen.get(id);
  if (!e) return '';
  let rest = p.slice(1).reduce((s, q, i) => s + abstand(p[i], q), 0) / 2, ort = p[0];
  for (let i = 1; i < p.length; i++) {
    const l = abstand(p[i - 1], p[i]);
    if (rest <= l) { ort = l ? anStelle({ a: p[i - 1], b: p[i] }, rest) : p[i]; break; }
    rest -= l;
  }
  const [c, d] = ZEICHEN[e.stufe];
  return `<g data-id="${id}" transform="translate(${ort[0]} ${ort[1]}) scale(${1 / z.cam.k})" style="cursor:pointer"><title>${esc(e.meldungen.map((m) => m.text).join('\n'))}</title><circle r="10" fill="${c}" stroke="var(--paper)" stroke-width="2"/><path d="${d}" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" pointer-events="none"/></g>`;
}

export function vorlageZeichnen() {
  const b = z.S.bg, f = b && vorlagen[b.id];
  let h = '';
  if (b?.on && f) {
    if ('src' in f) h = `<image href="${esc(f.src)}" width="${b.w * b.s}" height="${b.h * b.s}" opacity=".6" preserveAspectRatio="none"/>`;
    else {
      const d = Object.entries(f.layers).filter(([n]) => !b.off.includes(n)).flatMap((x) => x[1]).map((l) => `M${+l[0]} ${+l[1]}L${+l[2]} ${+l[3]}`).join('');
      h = `<path transform="scale(${b.s})" vector-effect="non-scaling-stroke" fill="none" stroke="var(--mute)" stroke-width="1" d="${d}"/>`;
    }
  }
  $('gb').innerHTML = h;
}

export function einpassen() {
  const p = z.S.walls.flatMap((w) => [w.a, w.b]), b = z.S.bg;
  if (b?.on) p.push([0, 0], [b.w * b.s, b.h * b.s]);
  if (!p.length) p.push([0, 0], [8, 6]);
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  z.cam = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 - 0.1, k: Math.max(4, Math.min(160, svg.clientWidth / (x1 - x0 + 3), svg.clientHeight / (y1 - y0 + 3.4))) };
  planZeichnen();
}

const innenmass = (r: Rechteck) => `${zahl(r[2] - r[0] - WANDDICKE)} × ${zahl(r[3] - r[1] - WANDDICKE)} m`;

export function planZeichnen() {
  const { S, cam, sel, drag, ptr, tool } = z, k = cam.k;
  const bw = (svg.clientWidth || 1) / k, bh = (svg.clientHeight || 1) / k;
  svg.setAttribute('viewBox', `${cam.x - bw / 2} ${cam.y - bh / 2} ${bw} ${bh}`);
  let h = '', g = '';

  const x0 = Math.floor(cam.x - bw / 2), y0 = Math.floor(cam.y - bh / 2);
  for (let x = x0; x < x0 + bw + 2; x++) g += `M${x} ${y0}v${bh + 2}`;
  for (let y = y0; y < y0 + bh + 2; y++) g += `M${x0} ${y}h${bw + 2}`;
  h += `<path d="${g}" stroke="var(--grid)" stroke-width="${1 / k}"/>`;

  for (const l of S.labels) if (l.r && sel === l.id) h += `<rect x="${l.r[0]}" y="${l.r[1]}" width="${l.r[2] - l.r[0]}" height="${l.r[3] - l.r[1]}" fill="var(--acc)" opacity=".14"/>`;
  const waende = (c: string, t: number) => S.walls.map((v) =>
    `<path d="M${v.a}L${v.b}" stroke="${sel === v.id ? 'var(--acc)' : c}" stroke-width="${dicke(v) + t}" stroke-linecap="square"/>`).join('');
  h += waende('var(--ink)', 0.05) + waende('var(--wall)', -0.01);

  for (const o of S.opens) {
    const v = wand(S, o.w)!, u = richtung(v), a = anStelle(v, o.s - o.l / 2), b = anStelle(v, o.s + o.l / 2), c = sel === o.id ? 'var(--acc)' : 'var(--ink)';
    h += `<path d="M${a}L${b}" stroke="var(--paper)" stroke-width="${dicke(v) + 0.07}"/>`;
    h += o.t === 'door'
      ? `<path d="M${a}L${a[0] - u[1] * o.l} ${a[1] + u[0] * o.l}A${o.l} ${o.l} 0 0 0 ${b}" fill="none" stroke="${c}" stroke-width=".025"/>`
      : `<path d="M${a}L${b}" stroke="${c}" stroke-width="${dicke(v) + 0.05}"/><path d="M${a}L${b}" stroke="var(--paper)" stroke-width="${dicke(v) - 0.01}"/><path d="M${a}L${b}" stroke="${c}" stroke-width=".02"/>`;
  }

  let zeichen = '';
  for (const c of S.cables) {
    const weg = z.wege.get(c.id), A = symbolOrt(geraet(S, c.a)!), B = symbolOrt(geraet(S, c.b)!);
    // Stromkreise leicht versetzt, damit parallele Leitungen sichtbar bleiben
    const nr = z.kreise.vonLeitung.get(c.id), v = (((nr ?? 0) % 4) - 1.5) * 0.045;
    const p: Punkt[] = weg ? [A, ...weg.pts.slice(1, -1).map((q): Punkt => [q[0] + v, q[1] + v]), B] : [A, B];
    const art = weg ? '' : ' stroke-dasharray=".12 .12"';
    h += `<path data-id="${c.id}" d="M${p.join('L')}" fill="none" stroke="transparent" stroke-width=".2"/><path d="M${p.join('L')}" fill="none" stroke="${farbe(nr, '#7b878b')}" stroke-width="${sel === c.id ? 0.08 : 0.04}" stroke-linejoin="round" pointer-events="none"${art}/>`;
    if (z.step === 'cables' || z.step === 'check') zeichen += pruefzeichen(c.id, p);
  }

  for (const l of S.labels) {
    h += `<text data-id="${l.id}" x="${l.x}" y="${l.y}" text-anchor="middle" font-size=".3" font-weight="600" fill="${sel === l.id ? 'var(--acc)' : 'var(--mute)'}">${esc(l.name)}</text>`;
    if (l.r) h += `<text x="${l.x}" y="${l.y + 0.32}" text-anchor="middle" font-size=".21" fill="var(--mute)" pointer-events="none">${innenmass(l.r)}</text>`;
  }
  h += S.devs.map(symbol).join('') + zeichen;

  const fs = 13 / k;
  const mass = (a: Punkt, b: Punkt) => `<text x="${(a[0] + b[0]) / 2}" y="${(a[1] + b[1]) / 2 - 0.2}" text-anchor="middle" font-size="${fs * 1.15}" font-weight="700" fill="var(--acc)" stroke="var(--paper)" stroke-width="${fs * 0.25}" paint-order="stroke">${meter(abstand(a, b))}</text>`;
  const gewaehlt = finden(S, sel);
  if (gewaehlt?.k === 'walls') h += mass(gewaehlt.o.a, gewaehlt.o.b);

  if (drag && 'p' in drag) {
    const { p: a, q: b } = drag;
    h += drag.k === 'room'
      ? `<path d="M${a}H${b[0]}V${b[1]}H${a[0]}Z" fill="var(--acc)" fill-opacity=".12" stroke="var(--acc)" stroke-width=".06"/>` + mass(a, [b[0], a[1]]) + mass([b[0], a[1]], b)
      : `<path d="M${a}L${b}" stroke="var(--acc)" stroke-width="${WANDDICKE}"/>` + mass(a, b);
  } else if (ptr && tool === 'cable' && z.from) {
    h += `<path d="M${symbolOrt(geraet(S, z.from)!)}L${ptr}" stroke="var(--acc)" stroke-width=".04" stroke-dasharray=".12 .08"/>`;
  } else if (ptr && (istGeraetTyp(tool) || tool === 'door' || tool === 'window')) {
    const n = naechsteWand(S, ptr), q = tool === 'lamp' ? ptr : n && n.dist < 0.6 ? n.q : null;
    if (q) h += `<circle cx="${q[0]}" cy="${q[1]}" r=".16" fill="var(--acc)" opacity=".55"/>`;
  }

  for (const q of z.cal) h += `<circle cx="${q[0]}" cy="${q[1]}" r="${7 / k}" fill="var(--acc)"/>`;
  if (z.cal[1]) h += `<path d="M${z.cal[0]}L${z.cal[1]}" stroke="var(--acc)" stroke-width="${3 / k}"/>`;

  if (z.step === 'rooms' && tool === 'select' && gewaehlt?.k === 'labels' && gewaehlt.o.r) {
    const r = gewaehlt.o.r, mx = (r[0] + r[2]) / 2, my = (r[1] + r[3]) / 2, q = 9 / k;
    const orte = { r: [r[2] + 30 / k, my], l: [r[0] - 30 / k, my], d: [mx, r[3] + 30 / k], u: [mx, r[1] - 30 / k] };
    for (const [seite] of freieSeiten(S, r)) {
      const [x, y] = orte[seite];
      h += `<g class="add" data-add="${seite}"><circle cx="${x}" cy="${y}" r="${21 / k}" fill="var(--acc)"/><path d="M${x - q} ${y}h${2 * q}M${x} ${y - q}v${2 * q}" stroke="var(--on)" stroke-width="${3 / k}"/></g>`;
    }
  }
  $('gd').innerHTML = h;
  svg.style.cursor = tool === 'select' ? 'default' : 'crosshair';
}

/* Eingabe */

const planPunkt = (e: MouseEvent): Punkt => {
  const r = svg.getBoundingClientRect();
  return [z.cam.x + (e.clientX - r.left - r.width / 2) / z.cam.k, z.cam.y + (e.clientY - r.top - r.height / 2) / z.cam.k];
};
/** Fängt Wandenden, sonst ein Raster von 10 cm */
function fangen(p: Punkt): Punkt {
  for (const w of z.S.walls) for (const q of [w.a, w.b]) if (abstand(p, q) < 0.2) return [...q];
  return [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10];
}
function geraetBei(p: Punkt): Geraet | undefined {
  return z.S.devs.map((d) => ({ d, l: abstand(p, symbolOrt(d)) })).filter((x) => x.l < Math.max(0.28, 18 / z.cam.k)).sort((a, b) => a.l - b.l)[0]?.d;
}
function treffer(e: PointerEvent, p: Punkt): number | null {
  const ziel = (e.target as Element).closest<SVGElement>('[data-id]'), id = ziel && +ziel.dataset.id!;
  if (id && ziel.tagName === 'g') return id;
  const d = geraetBei(p);
  if (d) return d.id;
  if (id) return id;
  const n = naechsteWand(z.S, p);
  if (n && n.dist < Math.max(0.12, 10 / z.cam.k)) return z.S.opens.find((o) => o.w === n.w.id && Math.abs(o.s - n.s) < o.l / 2)?.id ?? n.w.id;
  return z.S.labels.find(({ r }) => r && p[0] > r[0] && p[0] < r[2] && p[1] > r[1] && p[1] < r[3])?.id ?? null;
}

function druecken(e: PointerEvent) {
  if (e.button) return;
  const p = planPunkt(e), { tool, S } = z;
  z.ptr = null;
  const plus = (e.target as Element).closest<SVGElement>('[data-add]'), raum = finden(S, z.sel);
  if (plus) {
    if (raum?.k !== 'labels' || !raum.o.r) return;
    const platz = freieSeiten(S, raum.o.r).find((x) => x[0] === plus.dataset.add);
    if (platz) { aendern(() => { z.sel = raumAnlegen(S, platz[1]).id; }); einpassen(); ansichtAusrichten(); }
    return;
  }
  try { svg.setPointerCapture(e.pointerId); } catch { /* Zeiger schon losgelassen */ }
  if (tool === 'room' || tool === 'wall') { z.drag = { k: tool, p: fangen(p), q: fangen(p) }; return; }
  if (tool === 'scale') {
    if (z.cal.length > 1) z.cal = [];
    z.cal.push(p);
    planZeichnen();
    if (z.cal.length === 2) { seitenleiste(); $('f-cal')?.focus(); }
    return;
  }
  if (tool === 'name') {
    aendern(() => {
      z.sel = neueId(S);
      S.labels.push({ id: z.sel, x: p[0], y: p[1], name: 'Raum ' + (S.labels.length + 1) });
    });
    werkzeugWaehlen('select');
    $('f-name')?.focus();
    return;
  }
  if (tool === 'cable') {
    // Prüfzeichen bleiben auch beim Leitungziehen antippbar
    const g = geraetBei(p), hinweis = (e.target as Element).closest<SVGElement>('g[data-id]');
    if (!g && hinweis && !z.from) { z.sel = +hinweis.dataset.id!; return zeichnen(); }
    return verbinden(g);
  }
  const vorhanden = istGeraetTyp(tool) ? geraetBei(p) : undefined;
  if (tool === 'select' || vorhanden) {
    z.sel = vorhanden ? vorhanden.id : treffer(e, p);
    const t = finden(S, z.sel), beweglich = t && (t.k === 'opens' || t.k === 'devs' || (t.k === 'labels' && !t.o.r));
    z.drag = beweglich
      ? { k: 'move', id: t.o.id, s0: JSON.stringify(S), x: e.clientX, y: e.clientY }
      : { k: 'pan', x: e.clientX, y: e.clientY, cx: z.cam.x, cy: z.cam.y };
    planZeichnen();
    seitenleiste();
    return;
  }
  if (tool === 'lamp') return leuchteSetzen(p);
  const n = naechsteWand(S, p);
  if (!n || n.dist > 0.8) return toast('Bitte näher an eine Wand tippen.');
  setzen(n);
}

function bewegen(e: PointerEvent) {
  const p = planPunkt(e), d = z.drag;
  if (!d) {
    if (e.pointerType === 'mouse' && z.tool !== 'select') { z.ptr = p; planZeichnen(); }
    return;
  }
  if (d.k === 'pan') {
    z.cam.x = d.cx - (e.clientX - d.x) / z.cam.k;
    z.cam.y = d.cy - (e.clientY - d.y) / z.cam.k;
  } else if (d.k === 'move') {
    if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
    d.on = true;
    const t = finden(z.S, d.id), raster = (v: number) => Math.round(v * 20) / 20;
    if (t?.k === 'opens') t.o.s = auf(wand(z.S, t.o.w)!, p).s;
    else if (t?.k === 'devs' && t.o.t !== 'lamp') {
      const n = naechsteWand(z.S, p);
      if (n.dist < 1) Object.assign(t.o, { w: n.w.id, s: raster(n.s), d: n.d });
    } else if (t?.k === 'devs' || t?.k === 'labels') Object.assign(t.o, { x: raster(p[0]), y: raster(p[1]) });
    aufraeumen(z.S);
    berechnen();
  } else {
    d.q = fangen(p);
    if (d.k === 'wall') {
      // Fast waagerechte und senkrechte Wände gerade ziehen
      const x = Math.abs(d.q[0] - d.p[0]), y = Math.abs(d.q[1] - d.p[1]);
      if (y < x * 0.18) d.q[1] = d.p[1]; else if (x < y * 0.18) d.q[0] = d.p[0];
    }
  }
  planZeichnen();
}

function loslassen(e: PointerEvent) {
  const d = z.drag;
  z.drag = null;
  if (!d) return;
  if (d.k === 'move' && d.on) { schrittMerken(d.s0); speichern(); return zeichnen(); }
  if (e.type === 'pointercancel') return planZeichnen();
  if (d.k === 'room') {
    const { p: a, q: b } = d;
    if (Math.abs(a[0] - b[0]) < 0.5 || Math.abs(a[1] - b[1]) < 0.5) { planZeichnen(); return toast('Bitte ein größeres Rechteck aufziehen.'); }
    aendern(() => { z.sel = raumAnlegen(z.S, [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]).id; });
    werkzeugWaehlen('select');
  } else if (d.k === 'wall') {
    if (abstand(d.p, d.q) < 0.2) return planZeichnen();
    aendern(() => { wandAnlegen(z.S, d.p, d.q); z.sel = (z.S.walls.at(-1) as Wand | undefined)?.id ?? null; });
  }
}

const zoomen = (f: number) => { z.cam.k = Math.max(4, Math.min(300, z.cam.k * f)); };

export function planStarten() {
  svg.addEventListener('pointerdown', druecken);
  svg.addEventListener('pointermove', bewegen);
  svg.addEventListener('pointerup', loslassen);
  svg.addEventListener('pointercancel', loslassen);
  svg.addEventListener('pointerleave', () => { if (z.ptr && !z.drag) { z.ptr = null; planZeichnen(); } });
  svg.addEventListener('wheel', (e) => {
    e.preventDefault();
    const a = planPunkt(e);
    zoomen(Math.exp(-e.deltaY * 0.0015));
    const b = planPunkt(e);
    z.cam.x += a[0] - b[0];
    z.cam.y += a[1] - b[1];
    planZeichnen();
  }, { passive: false });
  $('zi').onclick = () => { zoomen(1.25); planZeichnen(); };
  $('zo').onclick = () => { zoomen(0.8); planZeichnen(); };
  $('fit').onclick = einpassen;
}
