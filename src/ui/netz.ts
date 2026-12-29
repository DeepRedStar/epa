/** Bedienung für Daten, Fernsehen, Sprechanlage, Bus und Melder. */
import { netzOffeneVerbinden } from '../modell/bestand';
import { geschoss } from '../modell/geschosse';
import { anDerDecke, FAMILIEN, familieVon, knoten, NETZ, netzOffen, NUTZUNGEN, nutzungVon } from '../modell/netz';
import { finden, geraetName, neueId } from '../modell/projekt';
import type { Beschriftung, Netzfamilie, Netzgeraet, Netzleitung, NetzArt, Raumnutzung } from '../modell/typen';
import { netzText } from '../rechnen/netz';
import { schlimmste, type Meldung } from '../rechnen/stromkreis';
import { esc, meter, STUFEN, toast } from './hilfen';
import { aendern, aktuell, z, zeichnen } from './zustand';

type Zeigen = (ms: Meldung[]) => string;
const FAM = Object.keys(FAMILIEN) as Netzfamilie[], ARTEN = Object.keys(NETZ) as NetzArt[];
const haken = (k: string, titel: string, an?: boolean) => `<label class="chk"><input type="checkbox" id="nz-${k}" data-netz="${k}"${an ? ' checked' : ''}>${titel}</label>`;
const zahlfeld = (k: string, titel: string, wert: number, min: number, max: number) => `<label>${titel}<input id="nz-${k}" data-netz="${k}" type="number" inputmode="decimal" min="${min}" max="${max}" step="0.01" value="${+wert.toFixed(2)}"></label>`;
const artWahl = (k: string, titel: string, wert: NetzArt, nur: (a: NetzArt) => boolean = () => true) => `<label>${titel}<select id="nz-${k}" data-netz="${k}">${FAM.map((f) => {
  const l = ARTEN.filter((a) => NETZ[a].familie === f && nur(a));
  return l.length ? `<optgroup label="${FAMILIEN[f].name}">${l.map((a) => `<option value="${a}"${a === wert ? ' selected' : ''}>${NETZ[a].name}</option>`).join('')}</optgroup>` : '';
}).join('')}</select></label>`;

/** Auswahl beim Setzen */
export const netzWahl = () => (z.tool === 'netz' ? '<h3 style="margin-top:0">Daten und Melder</h3>' + artWahl('neu', 'Was wird gesetzt?', z.netzArt)
  + `<p class="note">${NETZ[z.netzArt].decke ? 'In den Raum tippen, das Teil sitzt an der Decke.' : 'Im Raum neben die Wand tippen.'}</p>` : '');

export function netzFelder(n: Netzgeraet, meldungen: Zeigen) {
  const decke = anDerDecke(n), H = n.w == null ? 0 : geschoss(z.S, z.S.walls.find((w) => w.id === n.w)!.g)!.H, an = (z.S.netzleitungen ?? []).filter((l) => l.a === n.id || l.b === n.id).length;
  return artWahl('k', 'Art', n.k, (a) => !!NETZ[a].decke === decke) + `<label>Bezeichnung<input id="nz-name" data-netz="name" maxlength="40" value="${esc(n.name ?? '')}" placeholder="${NETZ[n.k].name}"></label>`
    + (decke ? '' : `<div class="two">${zahlfeld('h', 'Höhe in m', n.h!, 0.05, H - 0.1)}${zahlfeld('s', 'Ab Wandanfang in m', n.s!, 0, 1000)}</div>`)
    + (n.k === 'aussenstelle' ? haken('kamera', 'Mit Kamera', n.kamera) : '') + (n.k === 'kamera' || n.kamera ? haken('geklaert', 'Bildbereich ist geklärt, nur eigenes Grundstück', n.geklaert) : '')
    + meldungen(z.pruefung?.netz.je.get(n.id) ?? []) + (NETZ[n.k].ohneLeitung && !an ? '<p class="note">Batteriebetrieb oder Funk, keine Leitung nötig.</p>' : `<p class="note">${an ? `${an} ${an === 1 ? 'Leitung' : 'Leitungen'} angeschlossen` : 'Noch nicht angeschlossen'}</p>`);
}
export function netzleitungFelder(l: Netzleitung, meldungen: Zeigen) {
  const weg = z.netzwege.get(l.id), name = (id: number) => esc(geraetName(knoten(z.S, id)!));
  return `<p class="note">${name(l.a)} bis ${name(l.b)}</p>` + (weg ? `<p class="big">${meter(weg.l)}</p><p class="note">Reine Weglänge ohne Zuschlag</p>` : '<p class="warn">Kein Weg gefunden. Die Wände müssen zusammenhängen, über Geschosse braucht es einen Steigpunkt.</p>')
    + meldungen((z.pruefung?.netz.je.get(l.id) ?? []));
}
export const netzTitel = (id: number) => netzText(z.S, id);

export function nutzungFeld(l: Beschriftung) {
  const v = nutzungVon({ ...l, nutzung: undefined });
  return `<label>Nutzung<select id="nz-nutzung" data-netz="nutzung"><option value="">${v ? `Vorschlag: ${NUTZUNGEN[v]}` : 'Keine Angabe'}</option>${Object.entries(NUTZUNGEN).map(([k, t]) => `<option value="${k}"${k === l.nutzung ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
}

/** Leitungen und Längen im Schritt „Leitungen“ */
export function netzLeitungsliste() {
  const S = z.S, offen = netzOffen(z.E), l = z.E.netzleitungen ?? [];
  if (!offen.length && !l.length) return '';
  const f = 1 + S.waste / 100;
  return '<h3>Daten, Bus und Melder</h3>' + (offen.some((x) => x.zentrale) ? `<button class="wide" data-netzact="auto">${offen.length === 1 ? 'Offenes Teil' : `${offen.length} offene Teile`} verbinden</button>` : '')
    + FAM.map((k) => { const q = l.filter((x) => familieVon(z.E, x) === k); return q.length ? `<div class="row"><i style="background:${FAMILIEN[k].farbe}"></i>${FAMILIEN[k].leitung}<b>${meter(q.reduce((s, x) => s + (z.netzwege.get(x.id)?.l ?? 0), 0) * f, 1)}</b></div>` : ''; }).join('')
    + haken('getrennt', 'Getrennt von Stromleitungen verlegen (eigener Kanal, Trennsteg oder Abstand)', S.netzGetrennt);
}
/** Auffälligkeiten im Schritt „Prüfen“ */
export function netzPruefliste(meldungen: Zeigen) {
  const n = z.pruefung?.netz, S = z.E;
  if (!n || (!S.netz?.length && !S.netzleitungen?.length && !netzOffen(S).length)) return melderKnopf();
  const je = [...n.je].map(([id, ms]) => ({ id, ms: ms.filter((m) => m.stufe !== 'ok') })).filter((x) => x.ms.length);
  return `<h3>Daten, Bus und Melder</h3><div class="stufe ${n.stufe}"><span><b>${STUFEN[n.stufe]}</b></span></div>` + meldungen(n.meldungen)
    + je.map(({ id, ms }) => `<button class="row" data-sel="${id}"><span>${esc(finden(S, id)?.k === 'devs' ? geraetName(knoten(S, id)!) : netzTitel(id))}<div class="stufe ${schlimmste(ms.map((m) => m.stufe))}"><span>${ms.map((m) => esc(m.text)).join(' ')}</span></div></span><b>zeigen</b></button>`).join('') + melderKnopf();
}
const melderKnopf = () => {
  const n = z.pruefung?.netz.ohneMelder.length ?? 0;
  return n ? `<button class="wide" data-netzact="rauch">Rauchwarnmelder in ${n} ${n === 1 ? 'Raum' : 'Räumen'} vorschlagen</button>` : '';
};

export function netzEingabe(el: HTMLInputElement | HTMLSelectElement) {
  const k = el.dataset.netz!, w = el.value.trim(), an = (el as HTMLInputElement).checked, t = finden(z.S, z.sel);
  if (k === 'neu') { z.netzArt = w as NetzArt; return zeichnen(); }
  if (k === 'getrennt') return aendern(() => { if (an) z.S.netzGetrennt = true; else delete z.S.netzGetrennt; });
  if (t?.k === 'labels' && k === 'nutzung') return aendern(() => { if (w) t.o.nutzung = w as Raumnutzung; else delete t.o.nutzung; });
  if (t?.k !== 'netz') return;
  const n = t.o, v = parseFloat(w);
  if ((k === 'h' || k === 's') && !Number.isFinite(v)) return zeichnen();
  aendern(() => {
    if (k === 'k') { n.k = w as NetzArt; if (n.k !== 'aussenstelle') delete n.kamera; if (n.k !== 'kamera' && !n.kamera) delete n.geklaert; }
    else if (k === 'name') { if (w) n.name = w; else delete n.name; }
    else if (k === 'h' || k === 's') n[k] = Math.max(+(el as HTMLInputElement).min, Math.min(+(el as HTMLInputElement).max, v));
    else if (k === 'kamera' || k === 'geklaert') { if (an) n[k] = true; else delete n[k]; }
  });
}

export function netzKlick(act: string) {
  if (act === 'auto') {
    const vorher = netzOffen(z.E).length;
    aendern(() => netzOffeneVerbinden(z.S));
    const offen = netzOffen(z.E).length;
    toast(offen ? `${vorher - offen} verbunden. ${offen} ${offen === 1 ? 'Teil hat' : 'Teile haben'} noch keine Zentrale.` : 'Alles verbunden.');
  } else if (act === 'rauch') {
    const ids = z.pruefung?.netz.ohneMelder ?? [];
    aendern(() => {
      for (const l of z.S.labels) if (ids.includes(l.id)) {
        const [x, y] = l.r ? [(l.r[0] + l.r[2]) / 2, (l.r[1] + l.r[3]) / 2 - Math.min(0.6, (l.r[3] - l.r[1]) / 5)] : [l.x, l.y];
        // Neben Raumname und Leuchte, damit beides lesbar bleibt
        const belegt = z.S.devs.some((d) => d.t === 'lamp' && d.g === l.g && Math.hypot(d.x - x, d.y - y) < 0.5);
        (z.S.netz ??= []).push({ id: neueId(z.S), k: 'rauch', g: l.g, x: x + (belegt ? 0.6 : 0), y });
      }
    });
    toast('Rauchwarnmelder nahe der Raummitte gesetzt. Bitte Lage und Abstände vor Ort prüfen.', 6000);
  }
}
/** Setzt das gewählte Teil an die Decke */
export function deckeSetzen(p: readonly [number, number] | number[], g = aktuell().id) {
  aendern(() => { z.sel = neueId(z.S); (z.S.netz ??= []).push({ id: z.sel, k: z.netzArt, g, x: Math.round(p[0] * 10) / 10, y: Math.round(p[1] * 10) / 10 }); });
}
