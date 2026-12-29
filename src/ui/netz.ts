/** Bedienung für Daten, Fernsehen, Sprechanlage, Bus und Melder. */
import { speichern } from './kabel';
import { csv } from '../rechnen/kabel';
import type { Blatt } from './unterlagen';
import { raumVon } from '../modell/raeume';
import { datenkabel, datenVorgabe, DOSENKAT, FASERN, FASERZAHL, KATEGORIEN, LEITUNGSKAT, mediumWaehlbar, PANEL, PANEL_LWL, patchfelder, portName, PORTS, SCHIRME, VORGABE, zwischenVerteilern } from '../modell/datennetz';
import { netzOffeneVerbinden } from '../modell/bestand';
import { geschoss } from '../modell/geschosse';
import { anDerDecke, FAMILIEN, familieVon, knoten, NETZ, netzgeraet, netzOffen, NUTZUNGEN, nutzungVon } from '../modell/netz';
import { finden, geraetName, neueId } from '../modell/projekt';
import type { Kategorie, Beschriftung, Netzfamilie, Netzgeraet, Netzleitung, NetzArt, Raumnutzung } from '../modell/typen';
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

const wahl = (k: string, titel: string, werte: [string | number, string][], wert: string | number | undefined, leer?: string) => `<label>${titel}<select id="nz-${k}" data-netz="${k}">${leer == null ? '' : `<option value="">${leer}</option>`}${werte.map(([w, t]) => `<option value="${w}"${w === wert ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
const kategorien = (l: Kategorie[]) => l.map((k): [string, string] => [k, KATEGORIEN[k]]), schirme = Object.entries(SCHIRME), fasern = Object.entries(FASERN), faserzahl = FASERZAHL.map((n): [number, string] => [n, `${n} Fasern`]);

/** Teil mit Raum, auch aus dem Netz */
const ortName = (id: number) => { const d = knoten(z.E, id)!, raum = raumVon(z.E, d)?.name; return geraetName(d) + (raum ? ` (${raum})` : ''); };

/** Leitungsarten für das ganze Datennetz */
function kabelWahl() {
  const P = z.S.netzkabel;
  if (!(z.E.netz ?? []).some((n) => NETZ[n.k].familie === 'daten')) return '';
  return wahl('pkat', 'Datenleitung aus Kupfer', kategorien(LEITUNGSKAT), P?.kat, P ? undefined : 'noch offen')
    + (P ? wahl('pschirm', 'Schirmung', schirme, P.schirm) + wahl('pdose', 'Dosen und Patchfelder', kategorien(DOSENKAT), P.dose) + `<div class="two">${wahl('pfaser', 'Glasfaser', fasern, P.faser)}${wahl('pfasern', 'Je Leitung', faserzahl, P.fasern)}</div>` : '');
}
export interface Portzeile { port: string; art: string; ziel: string; teil: string; nr: string; typ: string }
/** Belegung eines Netzwerkverteilers, so wie sie auf den Patchfeldern steht */
export function portZeilen(n: Netzgeraet): Portzeile[] {
  const S = z.E, f = patchfelder(S, n);
  return ([['kupfer', 'Kupfer', f.panel, f.felder], ['lwl', 'Glasfaser', f.panelLwl, f.felderLwl]] as const).flatMap(([k, art, panel, felder]) => f[k].map((p) => {
    const l = S.netzleitungen!.find((x) => x.id === p.leitung)!, ziel = netzgeraet(S, p.ziel);
    // Zwischen zwei Verteilern steht der Port auf der anderen Seite
    const drueben = ziel?.k === 'patch' ? patchfelder(S, ziel) : null, dort = drueben?.[k].find((x) => x.leitung === p.leitung && x.teil === p.teil);
    return {
      port: portName(p.nr, panel, felder), art, ziel: ortName(p.ziel), nr: (z.kabel?.nummern.get(p.leitung) ?? '') + (k === 'kupfer' && datenkabel(S, l)!.n > 1 ? `/${p.teil}` : ''), typ: datenkabel(S, l)!.typ,
      teil: dort ? `Port ${k === 'lwl' ? portName(dort.nr, drueben!.panelLwl, drueben!.felderLwl) : portName(dort.nr, drueben!.panel, drueben!.felder)}` : k === 'lwl' ? `Faserpaar ${p.teil}` : (ziel?.ports ?? 1) > 1 ? `Anschluss ${p.teil}` : '',
    };
  }));
}
function patchBereich(n: Netzgeraet) {
  const f = patchfelder(z.E, n), l = portZeilen(n), text = (art: string, felder: number, ports: number, belegt: number) => (felder ? `<div class="row"><span>${art}<small>${felder} ${felder === 1 ? 'Patchfeld' : 'Patchfelder'} mit je ${ports} Ports</small></span><b>${belegt} von ${felder * ports} belegt</b></div>` : '');
  return `<div class="two">${wahl('panel', 'Ports je Patchfeld', PANEL.map((p) => [p, String(p)]), f.panel)}${wahl('panelLwl', 'Glasfaser, Doppelports', PANEL_LWL.map((p) => [p, String(p)]), f.panelLwl)}</div>`
    + zahlfeld('felder', 'Mindestens Patchfelder für Kupfer', n.felder ?? 0, 0, 50).replace('step="0.01"', 'step="1"')
    + haken('geerdet', 'Schirm und Patchfeld liegen am Potentialausgleich', n.geerdet) + text('Kupfer', f.felder, f.panel, f.kupfer.length) + text('Glasfaser', f.felderLwl, f.panelLwl, f.lwl.length)
    + (l.length ? `<details data-merk="ports"><summary>Portbelegung</summary>${l.map((p) => `<div class="row"><span>${p.art === 'Kupfer' ? 'Port' : 'Glasfaser'} ${p.port}<small>${esc(p.ziel)}${p.teil ? ', ' + p.teil : ''}</small></span><b>${esc(p.nr)}</b></div>`).join('')}<p class="note">„Nummern festschreiben“ in der Kabelliste hält auch die Ports fest.</p><button class="wide" data-netzact="ports">Portbelegung als CSV speichern</button></details>` : '');
}
export const portBlaetter = (): Blatt[] => (z.E.netz ?? []).filter((n) => n.k === 'patch').flatMap((n) => {
  const l = portZeilen(n);
  return l.length ? [{ titel: `Portbelegung ${ortName(n.id)}`, inhalt: `<table><thead><tr><th>Art</th><th>Port</th><th>Ziel</th><th>Dort</th><th>Nr.</th><th>Leitung</th></tr></thead><tbody>${l.map((p) => `<tr><td>${p.art}</td><td><b>${p.port}</b></td><td>${esc(p.ziel)}</td><td>${p.teil}</td><td>${esc(p.nr)}</td><td>${esc(p.typ)}</td></tr>`).join('')}</tbody></table>` }] : [];
});

/** Auswahl beim Setzen */
export const netzWahl = () => (z.tool === 'netz' ? '<h3 style="margin-top:0">Daten und Melder</h3>' + artWahl('neu', 'Was wird gesetzt?', z.netzArt)
  + `<p class="note">${NETZ[z.netzArt].decke ? 'In den Raum tippen, das Teil sitzt an der Decke.' : 'Im Raum neben die Wand tippen.'}</p>` : '');

export function netzFelder(n: Netzgeraet, meldungen: Zeigen) {
  const decke = anDerDecke(n), H = n.w == null ? 0 : geschoss(z.S, z.S.walls.find((w) => w.id === n.w)!.g)!.H, an = (z.S.netzleitungen ?? []).filter((l) => l.a === n.id || l.b === n.id).length;
  return artWahl('k', 'Art', n.k, (a) => !!NETZ[a].decke === decke) + `<label>Bezeichnung<input id="nz-name" data-netz="name" maxlength="40" value="${esc(n.name ?? '')}" placeholder="${NETZ[n.k].name}"></label>`
    + (decke ? '' : `<div class="two">${zahlfeld('h', 'Höhe in m', n.h!, 0.05, H - 0.1)}${zahlfeld('s', 'Ab Wandanfang in m', n.s!, 0, 1000)}</div>`)
    + (n.k === 'daten' ? wahl('ports', 'Anschlüsse', PORTS.map((p) => [p, p === 1 ? 'einer' : `${p}, je mit eigener Leitung`]), n.ports ?? 1) : n.k === 'patch' ? patchBereich(n) : '')
    + (n.k === 'aussenstelle' ? haken('kamera', 'Mit Kamera', n.kamera) : '') + (n.k === 'kamera' || n.kamera ? haken('geklaert', 'Bildbereich ist geklärt, nur eigenes Grundstück', n.geklaert) : '')
    + meldungen(z.pruefung?.netz.je.get(n.id) ?? []) + (NETZ[n.k].ohneLeitung && !an ? '<p class="note">Batteriebetrieb oder Funk, keine Leitung nötig.</p>' : `<p class="note">${an ? `${an} ${an === 1 ? 'Leitung' : 'Leitungen'} angeschlossen` : 'Noch nicht angeschlossen'}</p>`);
}
export function netzleitungFelder(l: Netzleitung, meldungen: Zeigen) {
  const weg = z.netzwege.get(l.id), name = (id: number) => esc(geraetName(knoten(z.S, id)!));
  const q = datenkabel(z.S, l), P = z.S.netzkabel;
  const daten = !q ? '' : (mediumWaehlbar(z.S, l) ? wahl('m', 'Leitung', [['lwl', 'Glasfaser']], l.m, 'Kupfer') : '') + (q.lwl
    ? `<div class="two">${wahl('faser', 'Faser', fasern, l.faser, P ? `Projekt: ${FASERN[P.faser]}` : 'noch offen')}${wahl('fasern', 'Je Leitung', faserzahl, l.fasern, P ? `Projekt: ${P.fasern}` : 'noch offen')}</div>`
    : `<div class="two">${wahl('kat', 'Kategorie', kategorien(LEITUNGSKAT), l.kat, P ? `Projekt: ${KATEGORIEN[P.kat]}` : 'noch offen')}${wahl('schirm', 'Schirmung', schirme, l.schirm, P ? `Projekt: ${SCHIRME[P.schirm]}` : 'noch offen')}</div>`
      + (zwischenVerteilern(z.S, l) ? zahlfeld('n', 'Zahl der Leitungen', l.n ?? 1, 1, 96).replace('step="0.01"', 'step="1"') : q.n > 1 ? `<p class="note">${q.n} Leitungen, eine je Anschluss der Datendose</p>` : ''));
  return `<p class="note">${name(l.a)} bis ${name(l.b)}</p>` + daten + (weg ? `<p class="big">${meter(weg.l)}</p><p class="note">Reine Weglänge ohne Zuschlag</p>` : '<p class="warn">Kein Weg gefunden. Die Wände müssen zusammenhängen, über Geschosse braucht es einen Steigpunkt.</p>')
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
  const f = 1 + S.waste / 100, m = (x: Netzleitung) => (z.netzwege.get(x.id)?.l ?? 0) * (datenkabel(z.E, x)?.n ?? 1), arten = [...new Set(l.filter((x) => familieVon(z.E, x) === 'daten').map((x) => datenkabel(z.E, x)!.typ))];
  return '<h3>Daten, Bus und Melder</h3>' + kabelWahl() + (offen.some((x) => x.zentrale) ? `<button class="wide" data-netzact="auto">${offen.length === 1 ? 'Offenes Teil' : `${offen.length} offene Teile`} verbinden</button>` : '')
    + arten.map((t) => `<div class="row"><i style="background:${FAMILIEN.daten.farbe}"></i>${t}<b>${meter(l.filter((x) => datenkabel(z.E, x)?.typ === t).reduce((s, x) => s + m(x), 0) * f, 1)}</b></div>`).join('')
    + FAM.filter((k) => k !== 'daten').map((k) => { const q = l.filter((x) => familieVon(z.E, x) === k); return q.length ? `<div class="row"><i style="background:${FAMILIEN[k].farbe}"></i>${FAMILIEN[k].leitung}<b>${meter(q.reduce((s, x) => s + (z.netzwege.get(x.id)?.l ?? 0), 0) * f, 1)}</b></div>` : ''; }).join('')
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
  if (k.startsWith('p') && ['pkat', 'pschirm', 'pdose', 'pfaser', 'pfasern'].includes(k)) return aendern(() => { if (w) z.S.netzkabel = { ...(z.S.netzkabel ?? VORGABE), [k.slice(1)]: k === 'pfasern' ? +w : w }; });
  if (t?.k === 'netzleitungen') return aendern(() => {
    const l = t.o, zahl = Math.round(+w);
    if (k === 'm') { if (w) l.m = 'lwl'; else delete l.m; for (const x of ['kat', 'schirm', 'faser', 'fasern', 'n', 'port'] as const) delete l[x]; }
    else if (k === 'n') { if (zahl > 1) l.n = Math.min(96, zahl); else delete l.n; }
    else if (k === 'fasern') { if (w) l.fasern = zahl; else delete l.fasern; }
    else if (k === 'kat' || k === 'schirm' || k === 'faser') { if (w) Object.assign(l, { [k]: w }); else delete l[k]; }
  });
  if (t?.k !== 'netz') return;
  const n = t.o, v = parseFloat(w);
  if ((k === 'h' || k === 's') && !Number.isFinite(v)) return zeichnen();
  aendern(() => {
    if (k === 'k') { n.k = w as NetzArt; if (n.k !== 'aussenstelle') delete n.kamera; if (n.k !== 'kamera' && !n.kamera) delete n.geklaert; if (n.k !== 'daten') delete n.ports; if (n.k !== 'patch') for (const x of ['panel', 'panelLwl', 'felder', 'geerdet'] as const) delete n[x]; }
    else if (k === 'ports' || k === 'panel' || k === 'panelLwl') n[k] = +w;
    else if (k === 'felder') { const m = Math.round(+w); if (m > 0) n.felder = Math.min(50, m); else delete n.felder; }
    else if (k === 'name') { if (w) n.name = w; else delete n.name; }
    else if (k === 'h' || k === 's') n[k] = Math.max(+(el as HTMLInputElement).min, Math.min(+(el as HTMLInputElement).max, v));
    else if (k === 'kamera' || k === 'geklaert' || k === 'geerdet') { if (an) n[k] = true; else delete n[k]; }
  });
}

export function netzKlick(act: string) {
  if (act === 'auto') {
    const vorher = netzOffen(z.E).length;
    aendern(() => netzOffeneVerbinden(z.S));
    const offen = netzOffen(z.E).length;
    toast(offen ? `${vorher - offen} verbunden. ${offen} ${offen === 1 ? 'Teil hat' : 'Teile haben'} noch keine Zentrale.` : 'Alles verbunden.');
  } else if (act === 'ports') {
    const n = netzgeraet(z.E, z.sel ?? 0);
    if (n) speichern('Portbelegung', csv([['Art', 'Port', 'Ziel', 'Dort', 'Kabelnummer', 'Leitung'], ...portZeilen(n).map((p) => [p.art, p.port, p.ziel, p.teil, p.nr, p.typ])]));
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
  aendern(() => { z.sel = neueId(z.S); datenVorgabe(z.S, z.netzArt); (z.S.netz ??= []).push({ id: z.sel, k: z.netzArt, g, x: Math.round(p[0] * 10) / 10, y: Math.round(p[1] * 10) / 10 }); });
}
