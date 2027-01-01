/** Werkzeuge, Schritte und die Aktionen, die Plan und 3D-Ansicht gemeinsam nutzen. */
import { hoechste, hoeheVon } from '../modell/hoehen';
import { datenVorgabe } from '../modell/datennetz';
import { alsGeraet, istBustaster, knoten, NETZ, netzgeraet, netzVerboten } from '../modell/netz';
import type { Geraet, Leitung, Oeffnung, Punkt, WandGeraet, WandGeraetTyp } from '../modell/typen';
import { geschoss, geschossVon, steigAnschluss, steigVorhanden } from '../modell/geschosse';
import { ohneNetz } from '../modell/schaltung';
import { raumVon } from '../modell/raeume';
import { dosenHoehe } from '../modell/anschliessen';
import { anStelle, laenge, oeffnungHoehe, type Projektion } from '../modell/geometrie';
import { keinWegText, verbindungVerboten } from '../modell/leitungswege';
import { finden, geraet, geraetName, GERAETE, istGeraetTyp, neueId, verbunden, verteiler } from '../modell/projekt';
import { $, toast } from './hilfen';
import { aendern, aktuell, sicht, speichern, z, zeichnen, type Schritt, type Werkzeug } from './zustand';

interface WerkzeugInfo { name: string; bild: string; hinweis: string }
export const WERKZEUGE: Record<Werkzeug, WerkzeugInfo> = {
  select: { name: 'Auswählen', bild: '<path d="M6 3l12 9-6 1-3 6z"/>', hinweis: 'Antippen zum Bearbeiten, ziehen zum Verschieben' },
  room: { name: 'Raum', bild: '<path d="M4 5h16v14H4z"/>', hinweis: 'Raum als Rechteck aufziehen' },
  wall: { name: 'Wand', bild: '<path d="M4 19L20 5" stroke-width="4"/>', hinweis: 'Wand vom Anfang zum Ende ziehen' },
  name: { name: 'Raumname', bild: '<path d="M5 6h14M12 6v13"/>', hinweis: 'In den Raum tippen, um ihn zu benennen' },
  scale: { name: 'Maßstab', bild: '<path d="M3 15L15 3l6 6L9 21zM8 10l2 2M11 7l3 3"/>', hinweis: 'Zwei Punkte antippen, deren Abstand Sie kennen' },
  door: { name: 'Tür', bild: '<path d="M5 20V5a15 15 0 0 1 15 15M2 20h3"/>', hinweis: 'Auf eine Wand tippen' },
  window: { name: 'Fenster', bild: '<path d="M3 9h18v6H3zM3 12h18"/>', hinweis: 'Auf eine Wand tippen' },
  socket: { name: 'Steckdose', bild: '<path d="M5 16a7 7 0 0 1 14 0M12 9V4M7 4h10"/>', hinweis: 'Im Raum neben die Wand tippen' },
  switch: { name: 'Schalter', bild: '<circle cx="9" cy="16" r="4"/><path d="M12 13l7-9 3 2"/>', hinweis: 'Im Raum neben die Wand tippen' },
  lamp: { name: 'Leuchte', bild: '<circle cx="12" cy="12" r="8"/><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>', hinweis: 'In den Raum tippen, die Leuchte hängt an der Decke' },
  big: { name: 'Großgerät', bild: '<path d="M4 5h16v14H4zM13 7l-4 6h6l-4 5"/>', hinweis: 'Herd, Wallbox oder Ähnliches: auf die Wand tippen' },
  board: { name: 'Verteiler', bild: '<path d="M4 4h16v16H4zM4 12h16M9 4v8M14 4v8"/>', hinweis: 'Auf die Wand tippen; es gibt einen Hauptverteiler pro Projekt' },
  sub: { name: 'Unterverteiler', bild: '<path d="M4 7h16v10H4zM4 17L20 7"/>', hinweis: 'Auf die Wand tippen, zum Beispiel im Obergeschoss' },
  netz: { name: 'Daten, Melder', bild: '<path d="M4 10h16v9H4zM8 19v-4M12 19v-4M16 19v-4M12 10V5M8 5h8"/>', hinweis: 'Art rechts wählen, dann in den Raum tippen' },
  schalt: { name: 'Schaltung', bild: '<circle cx="5" cy="18" r="3"/><path d="M7 16L16 6l3 3"/><path d="M10 18h10" stroke-dasharray="2 2"/>', hinweis: 'Schalter und Leuchten nacheinander antippen' },
  dose: { name: 'Abzweigdose', bild: '<circle cx="12" cy="12" r="4"/><path d="M3 12h5M16 12h5M12 16v5"/>', hinweis: 'Auf die Wand tippen, die Dose sitzt 30 cm unter der Decke' },
  cable: { name: 'Leitung', bild: '<path d="M4 19c0-9 16-5 16-14"/><circle cx="4" cy="19" r="2"/><circle cx="20" cy="5" r="2"/>', hinweis: 'Erst das eine Gerät antippen, dann das andere oder den Verteiler' },
  wanne: { name: 'Wanne', bild: '<path d="M3 11h18v3a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM6 11V6a2 2 0 0 1 4 0"/>', hinweis: 'Badewanne im Raum als Rechteck aufziehen' },
  dusche: { name: 'Dusche', bild: '<path d="M4 4h16v16H4zM4 4l16 16M20 4L4 20"/>', hinweis: 'Dusche im Raum als Rechteck aufziehen' },
  becken: { name: 'Becken', bild: '<path d="M3 5h18v14H3z"/><path d="M6 11c2-2 4 2 6 0s4 2 6 0M6 15c2-2 4 2 6 0s4 2 6 0"/>', hinweis: 'Schwimmbecken als Rechteck aufziehen' },
  ofen: { name: 'Saunaofen', bild: '<path d="M5 9h14v11H5zM8 9V6M12 9V4M16 9V6"/>', hinweis: 'Saunaofen im Raum als Rechteck aufziehen' },
  aussen: { name: 'Außenbereich', bild: '<path d="M4 5h16v14H4z" stroke-dasharray="3 2"/><path d="M12 16v-6M9 12l3-3 3 3"/>', hinweis: 'Garten, Terrasse oder Hof als Rechteck aufziehen' },
  erd: { name: 'Erdtrasse', bild: '<path d="M3 8h18M5 8v8h14V8"/><path d="M8 12h8" stroke-dasharray="2 2"/>', hinweis: 'Von der Hauswand zum Ziel ziehen: andere Wand, Außenleuchte oder Trasse' },
  kanal: { name: 'Rohr, Kanal', bild: '<path d="M3 8h18v8H3zM6 10v4M10 10v4M14 10v4M18 10v4"/>', hinweis: 'An einer Wand entlang ziehen' },
  steig: { name: 'Steigpunkt', bild: '<circle cx="12" cy="12" r="9"/><path d="M12 17V7M8 11l4-4 4 4"/>', hinweis: 'An die Wand tippen, an der Leitungen in andere Geschosse laufen' },
};

export const SCHRITTE: Record<Schritt, { name: string; werkzeuge: Werkzeug[] }> = {
  import: { name: 'Vorlage', werkzeuge: ['select', 'scale'] },
  rooms: { name: 'Räume', werkzeuge: ['select', 'room', 'wall', 'name', 'wanne', 'dusche', 'becken', 'ofen', 'aussen'] },
  openings: { name: 'Türen und Fenster', werkzeuge: ['select', 'door', 'window'] },
  devices: { name: 'Geräte', werkzeuge: ['select', 'board', 'sub', 'socket', 'switch', 'lamp', 'big', 'netz', 'schalt'] },
  cables: { name: 'Leitungen', werkzeuge: ['select', 'cable', 'schalt', 'dose', 'kanal', 'erd', 'steig'] },
  verteiler: { name: 'Verteiler', werkzeuge: ['select'] },
  check: { name: 'Prüfen', werkzeuge: ['select'] },
  unterlagen: { name: 'Unterlagen', werkzeuge: [] },
  protokolle: { name: 'Protokolle', werkzeuge: [] },
};
export const schritte = () => (Object.keys(SCHRITTE) as Schritt[]).filter((k) => k !== 'import' || (aktuell().bg && aktuell().bg!.k !== 'ifc'));

/** Geschosse, in denen ein Element zu sehen ist */
function geschosseVon(id: number): number[] {
  const S = z.S, t = finden(S, id);
  if (!t) return [];
  if (t.k === 'walls' || t.k === 'labels' || t.k === 'einbauten' || t.k === 'trassen' || (t.k === 'netz' && t.o.w == null)) return [t.o.g!];
  if (t.k === 'opens') return [S.walls.find((w) => w.id === t.o.w)!.g];
  if (t.k === 'kanaele' && t.o.w != null) return [S.walls.find((w) => w.id === t.o.w)!.g];
  if (t.k === 'netz') return [geschossVon(S, alsGeraet(t.o))];
  if (t.k === 'netzleitungen') return z.netzwege.get(id)?.g ?? [t.o.a, t.o.b].map((d) => geschossVon(S, knoten(S, d)!));
  if (t.k === 'devs') return [geschossVon(S, t.o)];
  if (t.k === 'cables') return z.wege.get(id)?.g ?? [t.o.a, t.o.b].map((d) => geschossVon(S, geraet(S, d)!));
  return S.geschosse.map((g) => g.id);
}
/** Wählt aus und wechselt dafür nötigenfalls das Geschoss */
export function auswaehlen(id: number | null) {
  z.sel = id;
  const g = id == null ? [] : geschosseVon(id);
  if (g.length && !g.includes(z.g)) z.g = g[0];
  zeichnen();
}

export function geschossWaehlen(g: number) {
  z.g = g;
  // Eine angefangene Leitung bleibt: Sie darf in ein anderes Geschoss führen
  z.sel = z.drag = z.ptr = null;
  z.cal = [];
  zeichnen();
}

export const offeneGeraete = () => z.E.devs.filter((d) => d.t !== 'board' && !ohneNetz(z.E, d) && !z.kreise.vonGeraet.has(d.id));

const verteilerOk = () => !!z.pruefung?.verteiler.every((v) => v.stufe === 'ok');

export const FERTIG: Record<Schritt, () => boolean> = {
  import: () => sicht().walls.length > 0,
  rooms: () => z.S.walls.length > 0,
  openings: () => z.S.opens.length > 0,
  devices: () => !!verteiler(z.E) && z.S.devs.length > 1,
  cables: () => z.S.cables.length > 0 && !offeneGeraete().length,
  verteiler: () => !!z.pruefung?.verteiler[0].gruppen.length && verteilerOk(),
  check: () => !offeneGeraete().length && !!z.pruefung?.kreise.length && z.pruefung.kreise.every((k) => k.stufe === 'ok') && z.pruefung.schaltungen.every((x) => x.stufe === 'ok') && (z.pruefung.anschluss?.stufe ?? 'ok') === 'ok' && z.pruefung.netz.stufe === 'ok' && z.kabel?.stufe === 'ok' && (z.pruefung.schutz?.stufe ?? 'ok') === 'ok' && (z.pruefung.einheiten?.stufe ?? 'ok') === 'ok' && ![...z.pruefung.umgebung.values()].some((u) => u.meldungen.some((m) => m.stufe !== 'ok')) && verteilerOk(),
  unterlagen: () => false,
  protokolle: () => false,
};

export function hinweisZeigen() {
  $('hint').textContent = z.umhaengen ? 'Neues Gerät für dieses Ende antippen' : z.tool === 'cable' && z.from ? `Von ${geraetName(knoten(z.S, z.from)!)} zu …` : z.nurLesen ? 'Antippen zum Auswählen' : WERKZEUGE[z.tool].hinweis;
  for (const b of $('tools').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.t === z.tool));
}

export function werkzeugWaehlen(t: Werkzeug) {
  z.tool = t;
  z.from = z.ptr = z.gruppe = z.umhaengen = null;
  if (t === 'schalt') z.sel = null;
  z.cal = [];
  hinweisZeigen();
  zeichnen();
}

export function schrittWaehlen(k: Schritt) {
  if (!z.S.walls.length && k !== 'import' && k !== 'rooms') return toast('Legen Sie zuerst einen Raum an.');
  z.step = k;
  z.sel = k === 'rooms' ? sicht().labels.filter((l) => l.r).pop()?.id ?? null : null;
  $('tools').innerHTML = SCHRITTE[k].werkzeuge.filter((t) => (!z.nurLesen || t === 'select') && (t !== 'steig' || z.S.geschosse.length > 1)).map((t) =>
    `<button data-t="${t}"><svg viewBox="0 0 24 24" aria-hidden="true">${WERKZEUGE[t].bild}</svg>${WERKZEUGE[t].name}</button>`).join('');
  const start: Partial<Record<Schritt, Werkzeug>> = { openings: 'door', devices: verteiler(z.E) ? 'socket' : 'board', cables: 'cable' };
  speichern();
  werkzeugWaehlen(z.nurLesen ? 'select' : k === 'import' && aktuell().bg?.k === 'img' ? 'scale' : start[k] ?? 'select');
  $('panel').scrollTop = 0;
}

/** Leitung ziehen: erstes Gerät merken, beim zweiten verbinden */
export function verbinden(d?: Geraet) {
  if (!d) return toast('Bitte ein Gerät oder den Verteiler antippen.');
  const a = z.from, um = z.umhaengen;
  if (um && a != null) return umhaengen(um, a, d);
  if (a == null || a === d.id) z.from = a == null ? d.id : null;
  else {
    z.from = null;
    if (netzgeraet(z.S, a) || netzgeraet(z.S, d.id) || [a, d.id].some((id) => { const g = geraet(z.E, id); return g && istBustaster(z.E, g); })) {
      const nein = !knoten(z.E, a) || !knoten(z.E, d.id) ? 'Eines der beiden Geräte wird zurückgebaut.' : netzVerboten(z.E, a, d.id);
      if (nein) toast(nein, 6000);
      else aendern(() => { z.sel = neueId(z.S); (z.S.netzleitungen ??= []).push({ id: z.sel, a, b: d.id }); });
      zeichnen();
      return hinweisZeigen();
    }
    const verboten = verbindungVerboten(z.E, a, d.id);
    if (!geraet(z.E, a) || !geraet(z.E, d.id)) toast('Eines der beiden Geräte wird zurückgebaut.');
    else if (verbunden(z.E, a, d.id)) toast('Diese beiden sind bereits verbunden.');
    else if (verboten) toast(verboten, 6000);
    else {
      aendern(() => {
        const id = neueId(z.S);
        z.S.cables.push({ id, a, b: d.id });
        z.sel = id;
      });
      if (!z.wege.get(z.sel!)) toast(keinWegText(z.S, finden(z.S, z.sel)!.o as Leitung), 6000);
      return hinweisZeigen();
    }
  }
  zeichnen();
  hinweisZeigen();
}

/** Hängt das Ende einer Leitung an ein anderes Gerät; Nummer und Vorgaben bleiben */
function umhaengen({ id, ende }: { id: number; ende: 'a' | 'b' }, fest: number, d: Geraet) {
  const c = z.S.cables.find((x) => x.id === id), E = { ...z.E, cables: z.E.cables.filter((x) => x.id !== id) };
  const nein = !c || netzgeraet(z.S, d.id) || !geraet(z.E, d.id) ? 'Hier lässt sich die Leitung nicht anschließen.' : d.id === fest ? 'Das ist schon das andere Ende dieser Leitung.'
    : verbunden(E, fest, d.id) ? 'Diese beiden sind bereits verbunden.' : verbindungVerboten(E, fest, d.id);
  if (nein) return toast(nein, 6000);
  aendern(() => { c![ende] = d.id; delete c!.via; });
  werkzeugWaehlen('select');
  z.sel = id;
  zeichnen();
}

export function leuchteSetzen(p: Punkt, g = z.g) {
  aendern(() => {
    z.sel = neueId(z.S);
    const d: Geraet = { id: z.sel, t: 'lamp', g, x: Math.round(p[0] * 10) / 10, y: Math.round(p[1] * 10) / 10 };
    // Draußen gibt es keine Decke
    if (raumVon(z.S, d)?.art === 'aussen') d.h = 0.8;
    z.S.devs.push(d);
  });
}

/** Name mit dem Geschoss, bei mehreren mit Nummer */
function unterName(g: number) {
  const basis = 'Unterverteiler' + (z.S.geschosse.length > 1 ? ' ' + geschoss(z.S, g)!.name : ''), namen = new Set(z.S.devs.map((d) => d.name));
  let name = basis;
  for (let i = 2; namen.has(name); i++) name = `${basis} ${i}`;
  return name.slice(0, 40);
}

const inOeffnung = (n: Projektion, s: number, h: number) => z.S.opens.some((o) => {
  const [u, ob] = oeffnungHoehe(o, geschoss(z.S, n.w.g)!.H);
  return o.w === n.w.id && Math.abs(o.s - s) < o.l / 2 && h > u && h < ob;
});

/** Tür, Fenster oder Wandgerät an die getroffene Stelle setzen */
export function setzen(n: Projektion) {
  const s = Math.round(n.s * 20) / 20, t = z.tool;
  if (t === 'door' || t === 'window') {
    const l = t === 'door' ? 0.9 : 1.2;
    if (laenge(n.w) < l + 0.1) return toast('Die Wand ist dafür zu kurz.');
    const belegt = z.S.opens.find((o) => o.w === n.w.id && Math.abs(o.s - s) < (o.l + l) / 2);
    if (belegt) { z.sel = belegt.id; return zeichnen(); }
    return aendern(() => {
      const o: Oeffnung = { id: neueId(z.S), t, w: n.w.id, s, l };
      z.S.opens.push(o);
      z.sel = o.id;
    });
  }
  if (t === 'steig') {
    const [x, y] = anStelle(n.w, s), da = steigVorhanden(z.S, [x, y]);
    if (da) { z.sel = da.id; return zeichnen(); }
    if (!steigAnschluss(z.S, { id: 0, x, y }, n.w.g)) return toast('Hier ist eine Tür oder ein Fenster.');
    aendern(() => { z.sel = neueId(z.S); z.S.steig.push({ id: z.sel, x, y }); });
    return werkzeugWaehlen('cable');
  }
  if (t === 'netz') {
    const h = Math.min(NETZ[z.netzArt].h, geschoss(z.S, n.w.g)!.H - 0.1);
    if (inOeffnung(n, s, h)) return toast('Hier ist eine Tür oder ein Fenster.');
    return aendern(() => { z.sel = neueId(z.S); const vorgabe = datenVorgabe(z.S, z.netzArt); (z.S.netz ??= []).push({ id: z.sel, k: z.netzArt, w: n.w.id, s, d: n.d, h, ...vorgabe }); });
  }
  if (!istGeraetTyp(t) || t === 'lamp') return;
  const typ: WandGeraetTyp = t, h = typ === 'dose' ? dosenHoehe(geschoss(z.S, n.w.g)!.H) : typ === 'socket' || typ === 'switch' ? Math.min(hoeheVon(z.S, typ === 'switch' ? 'schalter' : z.steckdosenlage), hoechste(z.S, n.w.g)) : GERAETE[typ].hoehe;
  if (inOeffnung(n, s, h)) return toast('Hier ist eine Tür oder ein Fenster.');
  aendern(() => {
    const da = typ === 'board' ? verteiler(z.E) : undefined, vorhanden = da && (geraet(z.S, da.id) as WandGeraet), lage = { w: n.w.id, s, d: n.d, h };
    if (vorhanden) { Object.assign(vorhanden, lage); z.sel = vorhanden.id; return; }
    const d: WandGeraet = { id: neueId(z.S), t: typ, ...lage, ...(typ === 'sub' ? { name: unterName(n.w.g) } : {}) };
    z.S.devs.push(d);
    z.sel = d.id;
  });
  if (typ === 'board' || typ === 'sub') werkzeugWaehlen('socket');
}
