/** Grundriss als SVG: Darstellung und Eingabe. */
import { wegAnfassen, wegPunkte, wegZiehen } from './wandart';
import { ebenenSicht, zeigt } from './ebenen';
import { KANALMASS } from '../modell/kabel';
import { kanaeleSvg } from './grundriss';
import { knoten, mitNetz, NETZ } from '../modell/netz';
import { netzSvg } from './grundriss';
import { deckeSetzen } from './netz';
import type { Einbau, Geraet, Punkt, Rechteck, Wand } from '../modell/typen';
import { abstand, anStelle, auf, dicke, WANDDICKE } from '../modell/geometrie';
import { raumVonEinbau } from '../modell/raumarten';
import { trasseFangen } from '../modell/trassen';
import { aufraeumen, aussenAnlegen, finden, freieSeiten, imRaum, istGeraetTyp, naechsteWand, neueId, raumAnlegen, wand, wandAnlegen } from '../modell/projekt';
import type { Stufe } from '../rechnen/stromkreis';
import { offeneGruppe, schalten } from './schaltleiste';
import { $, esc, farbe, meter, toast } from './hilfen';
import { aussenSvg, einbautenSvg, trassenSvg, statusStrich, statusZeichen, geraetSvg, leitungsZuege, raeumeSvg, steigSvg, symbolOrt, waendeSvg, schaltungenSvg } from './grundriss';
import { seitenleiste } from './seitenleiste';
import { ansichtAusrichten } from './ansicht3d';
import { leuchteSetzen, setzen, verbinden, werkzeugWaehlen } from './werkzeuge';
import { aendern, aktuell, berechnen, planSicht, schrittMerken, sicht, speichern, vorlagen, z, zeichnen } from './zustand';

const svg = $<SVGSVGElement>('plan');

/* Darstellung */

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
  const b = aktuell().bg, f = b && vorlagen[b.id];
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
  const p = [...sicht().walls.flatMap((w) => [w.a, w.b]), ...sicht().labels.flatMap((l): Punkt[] => (l.r ? [[l.r[0], l.r[1]], [l.r[2], l.r[3]]] : []))], b = aktuell().bg;
  // Ein leeres Geschoss zeigt denselben Ausschnitt wie das übrige Haus
  if (!p.length && !b?.on) p.push(...z.S.walls.flatMap((w) => [w.a, w.b]));
  if (b?.on) p.push([0, 0], [b.w * b.s, b.h * b.s]);
  if (!p.length) p.push([0, 0], [8, 6]);
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  z.cam = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 - 0.1, k: Math.max(4, Math.min(160, svg.clientWidth / (x1 - x0 + 3), svg.clientHeight / (y1 - y0 + 3.4))) };
  planZeichnen();
}

export function planZeichnen() {
  const { cam, sel, drag, ptr, tool } = z, S = ebenenSicht(planSicht()), g0 = aktuell().id, k = cam.k;
  const bw = (svg.clientWidth || 1) / k, bh = (svg.clientHeight || 1) / k;
  svg.setAttribute('viewBox', `${cam.x - bw / 2} ${cam.y - bh / 2} ${bw} ${bh}`);
  let h = '', g = '';

  const x0 = Math.floor(cam.x - bw / 2), y0 = Math.floor(cam.y - bh / 2);
  for (let x = x0; x < x0 + bw + 2; x++) g += `M${x} ${y0}v${bh + 2}`;
  for (let y = y0; y < y0 + bh + 2; y++) g += `M${x0} ${y}h${bw + 2}`;
  h += `<path d="${g}" stroke="var(--grid)" stroke-width="${1 / k}"/>`;

  // Beim Anlegen der Räume scheint das Nachbargeschoss durch
  if (z.step === 'rooms' || z.step === 'import') {
    const i = z.S.geschosse.findIndex((x) => x.id === g0), nachbar = z.S.geschosse[i - 1] ?? z.S.geschosse[i + 1];
    if (nachbar) h += `<g opacity=".22" pointer-events="none">${z.S.walls.filter((w) => w.g === nachbar.id).map((w) => `<path d="M${w.a}L${w.b}" stroke="var(--ink)" stroke-width="${dicke(w)}" stroke-linecap="square"/>`).join('')}</g>`;
  }
  for (const l of S.labels) if (l.r && sel === l.id) h += `<rect x="${l.r[0]}" y="${l.r[1]}" width="${l.r[2] - l.r[0]}" height="${l.r[3] - l.r[1]}" fill="var(--acc)" opacity=".14"/>`;
    else if (l.p && sel === l.id) h += `<path d="M${l.p.join('L')}Z" fill="var(--acc)" opacity=".14"/>`;
  h = h + aussenSvg(S) + waendeSvg(S, sel) + einbautenSvg(S, ['rooms', 'devices', 'check'].includes(z.step) ? z.regeln?.umgebung : undefined, sel);
  if (z.step !== 'openings' && z.step !== 'import') h += trassenSvg(S, sel) + (z.step === 'rooms' ? '' : kanaeleSvg(S, sel));

  let zeichen = '';
  for (const c of S.cables) {
    const weg = z.wege.get(c.id), nr = z.kreise.vonLeitung.get(c.id), zuege = leitungsZuege(z.S, g0, c, weg, nr), d = zuege.map((p) => 'M' + p.join('L')).join('');
    if (!d) continue;
    const st = statusStrich(c.status, z.blick), art = st?.strich ? ` stroke-dasharray="${st.strich}"` : weg ? '' : ' stroke-dasharray=".12 .12"';
    // Beim Bearbeiten von Wänden und Öffnungen liegen Leitungen nur im Weg
    if (z.step !== 'rooms' && z.step !== 'openings') h += `<path data-id="${c.id}" d="${d}" fill="none" stroke="transparent" stroke-width=".2"/>`;
    h += `<path d="${d}" fill="none" stroke="${st?.farbe ?? farbe(nr, '#7b878b')}" stroke-width="${sel === c.id ? 0.08 : 0.04}" stroke-linejoin="round" pointer-events="none"${art}/>`;
    if (zeigt('zeichen') && (z.step === 'cables' || z.step === 'check')) zeichen += pruefzeichen(c.id, zuege[0]);
  }

  if (zeigt('namen')) h += raeumeSvg(S, sel);
  if (z.S.geschosse.length > 1 && z.step !== 'rooms' && z.step !== 'openings') h += steigSvg(z.S, sel);
  const offen = offeneGruppe(), inGruppe = offen && [...offen.stellen, ...offen.lasten];
  if (tool === 'schalt') h += schaltungenSvg(S, offen);
  h += S.devs.map((d) => {
    const an = sel === d.id || z.from === d.id || !!inGruppe?.includes(d.id);
    return geraetSvg(S, d, an ? 'var(--acc)' : statusStrich(d.status, z.blick)?.farbe ?? farbe(z.kreise.vonGeraet.get(d.id), 'var(--ink)'), an) + statusZeichen(S, d);
  }).join('') + netzSvg(z.S, S, z.netzwege, g0, sel, z.from) + zeichen + wegPunkte(g0);

  const start = z.from && knoten(S, z.from), von = start && symbolOrt(S, start);
  const fs = 13 / k;
  const mass = (a: Punkt, b: Punkt) => `<text x="${(a[0] + b[0]) / 2}" y="${(a[1] + b[1]) / 2 - 0.2}" text-anchor="middle" font-size="${fs * 1.15}" font-weight="700" fill="var(--acc)" stroke="var(--paper)" stroke-width="${fs * 0.25}" paint-order="stroke">${meter(abstand(a, b))}</text>`;
  const gewaehlt = finden(S, sel); // nur im gezeigten Geschoss
  if (gewaehlt?.k === 'walls') h += mass(gewaehlt.o.a, gewaehlt.o.b);

  if (drag && 'p' in drag) {
    const { p: a, q: b } = drag;
    h += drag.k === 'room'
      ? `<path d="M${a}H${b[0]}V${b[1]}H${a[0]}Z" fill="var(--acc)" fill-opacity=".12" stroke="var(--acc)" stroke-width=".06"/>` + mass(a, [b[0], a[1]]) + mass([b[0], a[1]], b)
      : `<path d="M${a}L${b}" stroke="var(--acc)" stroke-width="${WANDDICKE}"/>` + mass(a, b);
  } else if (ptr && tool === 'cable' && von) {
    h += `<path d="M${von}L${ptr}" stroke="var(--acc)" stroke-width=".04" stroke-dasharray=".12 .08"/>`;
  } else if (ptr && (istGeraetTyp(tool) || tool === 'netz' || tool === 'door' || tool === 'window' || tool === 'steig')) {
    const n = naechsteWand(S, g0, ptr), q = tool === 'lamp' || netzDecke() ? ptr : n && n.dist < 0.6 ? n.q : null;
    if (q) h += `<circle cx="${q[0]}" cy="${q[1]}" r=".16" fill="var(--acc)" opacity=".55"/>`;
  }

  for (const q of z.cal) h += `<circle cx="${q[0]}" cy="${q[1]}" r="${7 / k}" fill="var(--acc)"/>`;
  if (z.cal[1]) h += `<path d="M${z.cal[0]}L${z.cal[1]}" stroke="var(--acc)" stroke-width="${3 / k}"/>`;

  if (z.step === 'rooms' && tool === 'select' && gewaehlt?.k === 'labels' && gewaehlt.o.r && gewaehlt.o.art !== 'aussen') {
    const r = gewaehlt.o.r, mx = (r[0] + r[2]) / 2, my = (r[1] + r[3]) / 2, q = 9 / k;
    const orte = { r: [r[2] + 30 / k, my], l: [r[0] - 30 / k, my], d: [mx, r[3] + 30 / k], u: [mx, r[1] - 30 / k] };
    for (const [seite] of freieSeiten(S, g0, r)) {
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
/** Fängt Wandenden, auch die der anderen Geschosse, sonst ein Raster von 10 cm */
function fangen(p: Punkt): Punkt {
  const nah = (walls: Wand[]) => walls.flatMap((w) => [w.a, w.b]).find((q) => abstand(p, q) < 0.2);
  const S = sicht(), q = nah(S.walls) ?? nah(z.S.walls);
  if (q) return [...q];
  return [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10];
}
const netzDecke = () => z.tool === 'netz' && !!NETZ[z.netzArt].decke;
function geraetBei(p: Punkt, netz = false): Geraet | undefined {
  const S = ebenenSicht(planSicht());
  return (netz ? mitNetz(S) : S).devs.map((d) => ({ d, l: abstand(p, symbolOrt(z.S, d)) })).filter((x) => x.l < Math.max(0.28, 18 / z.cam.k)).sort((a, b) => a.l - b.l)[0]?.d;
}
function treffer(e: PointerEvent, p: Punkt): number | null {
  const ziel = (e.target as Element).closest<SVGElement>('[data-id]'), id = ziel && +ziel.dataset.id!;
  if (id && ziel.tagName === 'g') return id;
  const d = geraetBei(p, true);
  if (d) return d.id;
  if (id) return id;
  const S = sicht(), n = naechsteWand(S, z.g, p);
  if (n && n.dist < Math.max(0.12, 10 / z.cam.k)) return S.opens.find((o) => o.w === n.w.id && Math.abs(o.s - n.s) < o.l / 2)?.id ?? n.w.id;
  const da = S.labels.filter((l) => imRaum(l, p));
  return (da.find((l) => l.art !== 'aussen') ?? da[0])?.id ?? null;
}

/** Wand, an der gerade ein Kanal gezogen wird */
let kanalWand = 0;
function druecken(e: PointerEvent) {
  if (e.button) return;
  const p = planPunkt(e), { tool, S } = z;
  z.ptr = null;
  const plus = (e.target as Element).closest<SVGElement>('[data-add]'), raum = finden(S, z.sel);
  if (plus) {
    if (raum?.k !== 'labels' || !raum.o.r) return;
    const platz = freieSeiten(S, z.g, raum.o.r).find((x) => x[0] === plus.dataset.add);
    if (platz) { aendern(() => { z.sel = raumAnlegen(S, z.g, platz[1]).id; }); einpassen(); ansichtAusrichten(); }
    return;
  }
  try { svg.setPointerCapture(e.pointerId); } catch { /* Zeiger schon losgelassen */ }
  if (tool === 'kanal') {
    const n = naechsteWand(S, z.g, p);
    if (!n || n.dist > 0.5) return toast('Bitte an einer Wand beginnen.');
    kanalWand = n.w.id;
    z.drag = { k: 'wall', p: anStelle(n.w, n.s), q: anStelle(n.w, n.s) };
    return;
  }
  if (tool === 'room' || tool === 'wall' || tool === 'erd' || tool === 'wanne' || tool === 'dusche' || tool === 'becken' || tool === 'ofen' || tool === 'aussen') {
    const q = tool === 'erd' ? trasseFangen(S, z.g, p) : fangen(p);
    z.drag = { k: tool === 'wall' || tool === 'erd' ? 'wall' : 'room', p: q, q: [...q] };
    return;
  }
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
      S.labels.push({ id: z.sel, g: z.g, x: p[0], y: p[1], name: 'Raum ' + (S.labels.length + 1) });
    });
    werkzeugWaehlen('select');
    $('f-name')?.focus();
    return;
  }
  if (tool === 'schalt') return schalten(geraetBei(p));
  if (tool === 'cable') {
    // Prüfzeichen bleiben auch beim Leitungziehen antippbar
    const g = geraetBei(p, true), hinweis = (e.target as Element).closest<SVGElement>('g[data-id]');
    if (!g && hinweis && !z.from) { z.sel = +hinweis.dataset.id!; return zeichnen(); }
    return verbinden(g);
  }
  // Eine Abzweigdose darf dicht über einem Schalter sitzen
  const nah = tool === 'netz' ? geraetBei(p, true) : istGeraetTyp(tool) ? geraetBei(p) : undefined, vorhanden = tool === 'dose' && nah?.t !== 'dose' ? undefined : nah;
  if (tool === 'select' || vorhanden) {
    z.sel = vorhanden ? vorhanden.id : treffer(e, p);
    const t = finden(S, z.sel), beweglich = !z.nurLesen && t && (t.k === 'opens' || t.k === 'devs' || t.k === 'netz' || t.k === 'steig' || t.k === 'einbauten' || (t.k === 'cables' && !t.o.status && z.step === 'cables') || (t.k === 'labels' && !t.o.r));
    z.drag = beweglich
      ? { k: 'move', id: t.o.id, s0: JSON.stringify(S), x: e.clientX, y: e.clientY, ...(t.k === 'cables' ? { griff: wegAnfassen(t.o, p) } : {}) }
      : { k: 'pan', x: e.clientX, y: e.clientY, cx: z.cam.x, cy: z.cam.y };
    planZeichnen();
    seitenleiste();
    return;
  }
  if (tool === 'lamp') return leuchteSetzen(p);
  if (netzDecke()) return deckeSetzen(p);
  const n = naechsteWand(S, z.g, p);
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
    if (t?.k === 'cables') wegZiehen(t.o, d.griff!, p);
    else if (t?.k === 'opens') t.o.s = auf(wand(z.S, t.o.w)!, p).s;
    else if ((t?.k === 'devs' && t.o.t !== 'lamp') || (t?.k === 'netz' && t.o.w != null)) {
      const n = naechsteWand(z.S, z.g, p);
      if (n.dist < 1) Object.assign(t.o, { w: n.w.id, s: raster(n.s), d: n.d });
    } else if (t?.k === 'steig') {
      const n = naechsteWand(z.S, z.g, p);
      if (n?.dist < 1) [t.o.x, t.o.y] = anStelle(n.w, raster(n.s));
    } else if (t?.k === 'einbauten') {
      const r = t.o.r, x = raster(p[0] - (r[2] - r[0]) / 2), y = raster(p[1] - (r[3] - r[1]) / 2);
      t.o.r = [x, y, x + r[2] - r[0], y + r[3] - r[1]];
    } else if (t?.k === 'devs' || t?.k === 'labels' || t?.k === 'netz') Object.assign(t.o, { x: raster(p[0]), y: raster(p[1]) });
    aufraeumen(z.S);
    berechnen();
  } else {
    d.q = z.tool === 'kanal' ? (() => { const w = wand(z.S, kanalWand)!; return anStelle(w, auf(w, p).s); })() : z.tool === 'erd' ? trasseFangen(z.S, z.g, p) : fangen(p);
    if (d.k === 'wall' && z.tool !== 'erd' && z.tool !== 'kanal') {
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
  if (d.k === 'move' && d.on && d.griff && z.wege.get(d.id)?.ohneVia) {
    z.S = JSON.parse(d.s0);
    berechnen();
    zeichnen();
    return toast('Dorthin führt kein Weg. Die Leitung bleibt, wie sie war.');
  }
  if (d.k === 'move' && d.on) { schrittMerken(d.s0); speichern(); return zeichnen(); }
  if (e.type === 'pointercancel') return planZeichnen();
  if (d.k === 'room') {
    const { p: a, q: b } = d;
    const klein = z.tool === 'ofen' ? 0.2 : 0.5;
    if (Math.abs(a[0] - b[0]) < klein || Math.abs(a[1] - b[1]) < klein) { planZeichnen(); return toast('Bitte ein größeres Rechteck aufziehen.'); }
    const r: Rechteck = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])], t = z.tool;
    aendern(() => {
      if (t === 'aussen') z.sel = aussenAnlegen(z.S, z.g, r).id;
      else if (t === 'wanne' || t === 'dusche' || t === 'becken' || t === 'ofen') {
        const e: Einbau = { id: neueId(z.S), g: z.g, t, r }, raum = raumVonEinbau(z.S, e);
        (z.S.einbauten ??= []).push(e);
        // Wer eine Wanne einzeichnet, meint ein Bad
        if (raum && !raum.art) raum.art = t === 'becken' ? 'schwimmbad' : t === 'ofen' ? 'sauna' : 'bad';
        z.sel = e.id;
      } else z.sel = raumAnlegen(z.S, z.g, r).id;
    });
    werkzeugWaehlen('select');
  } else if (d.k === 'wall') {
    if (abstand(d.p, d.q) < 0.2) return planZeichnen();
    if (z.tool === 'kanal') {
      const w = wand(z.S, kanalWand)!, [a, b] = [auf(w, d.p).s, auf(w, d.q).s].sort((x, y) => x - y);
      return aendern(() => { z.sel = neueId(z.S); (z.S.kanaele ??= []).push({ id: z.sel, art: 'kanal', m: [...KANALMASS.kanal], w: w.id, a, b }); });
    }
    if (z.tool === 'erd') { aendern(() => { z.sel = neueId(z.S); (z.S.trassen ??= []).push({ id: z.sel, g: z.g, a: d.p, b: d.q }); }); return; }
    aendern(() => { wandAnlegen(z.S, z.g, d.p, d.q); z.sel = (z.S.walls.at(-1) as Wand | undefined)?.id ?? null; });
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
