/** Felder für Raumart, Wanne und Dusche, Erdtrassen und Schutzart. */
import type { Einbau, Geraet, Raumart, Trasse } from '../modell/typen';
import { abstand } from '../modell/geometrie';
import { finden, geraet, geraetName } from '../modell/projekt';
import { EINBAUTEN, RAUMARTEN, SCHUTZARTEN, umgebungVon } from '../modell/raumarten';
import { TIEFE } from '../modell/trassen';
import type { Meldung } from '../rechnen/stromkreis';
import { esc, meter } from './hilfen';
import { aendern, z, zeichnen } from './zustand';

type Zeigen = (ms: Meldung[]) => string;
const wahl = (k: string, titel: string, werte: [string, string][], wert = '') => `<label>${titel}<select id="u-${k}" data-umg="${k}">${werte.map(([w, t]) => `<option value="${w}"${w === wert ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
const mass = (k: string, titel: string, wert: number | undefined, min: number, max: number, leer = '') => `<label>${titel}<input id="u-${k}" data-umg="${k}" type="number" inputmode="decimal" min="${min}" max="${max}" step="0.01" value="${wert == null ? '' : +wert.toFixed(3)}" placeholder="${leer}"></label>`;
const haken = (k: string, titel: string, an?: boolean) => `<label class="chk"><input type="checkbox" id="u-${k}" data-umg="${k}"${an ? ' checked' : ''}>${titel}</label>`;

export const raumartFeld = (art?: Raumart) => wahl('art', 'Raumart', [['', 'Trocken'], ...Object.entries(RAUMARTEN)], art)
  + (art === 'bad' && !z.S.einbauten?.length ? '<p class="note">Mit den Werkzeugen „Wanne“ und „Dusche“ zeichnen Sie ein, worauf sich die Schutzbereiche beziehen.</p>' : '')
  + ((art === 'schwimmbad' && !z.S.einbauten?.some((e) => e.t === 'becken')) || (art === 'sauna' && !z.S.einbauten?.some((e) => e.t === 'ofen')) ? `<p class="note">Mit dem Werkzeug „${art === 'sauna' ? 'Saunaofen' : 'Becken'}“ zeichnen Sie ein, worauf sich die Schutzbereiche beziehen.</p>` : '');

/** Schutzart, Schutzklasse und was die Umgebung verlangt */
export function schutzFelder(d: Geraet, meldungen: Zeigen) {
  const u = z.pruefung?.umgebung.get(d.id), art = umgebungVon(z.S, d);
  return '<h3>Umgebung</h3>' + (art ? `<p class="note">${RAUMARTEN[art]}${u?.bereich == null ? '' : `, Bereich ${u.bereich}`}</p>` : '') + meldungen(u?.meldungen ?? [])
    + `<div class="two">${wahl('ip', 'Schutzart', [['', u?.ip ? `mindestens IP${u.ip}` : 'Keine Angabe'], ...[...new Set([...SCHUTZARTEN, ...(d.ip ? [d.ip] : [])])].map((x): [string, string] => [x, 'IP' + x])], d.ip)}${wahl('sk', 'Schutzklasse', [['', 'Keine Angabe'], ['1', 'I, mit Schutzleiter'], ['2', 'II, schutzisoliert'], ['3', 'III, Kleinspannung']], String(d.sk ?? ''))}</div>`
    + (d.t === 'lamp' ? mass('h', 'Höhe über dem Boden in m', d.h, 0, 20, 'an der Decke') : '')
    + (d.t === 'sub' && (d.erdung || z.kreise.liste.some((k) => k.speist === d.id && z.wege.get(k.wurzel)?.erd)) ? haken('erdung', 'Erdung, Potentialausgleich und Überspannungsschutz im Nebengebäude sind geklärt', d.erdung) : '');
}
export function einbauFeld(e: Einbau) {
  const max = e.t === 'becken' ? 50 : 5, min = e.t === 'ofen' ? 0.2 : 0.4;
  return `<div class="two">${mass('eb', 'Breite in m', e.r[2] - e.r[0], min, max)}${mass('et', 'Tiefe in m', e.r[3] - e.r[1], min, max)}</div>` + (e.t === 'dusche' ? haken('offen', 'Bodengleich, ohne Duschwanne', e.offen) : '')
    + (z.regeln?.umgebung ? '<p class="note">Im Plan sind die Schutzbereiche zu sehen. Geräte darin prüft die App.</p>' : '<p class="warn">Die Regeldatei enthält keine Maße für Schutzbereiche.</p>');
}
export function trasseFelder(t: Trasse, meldungen: Zeigen) {
  const k = [...new Set(z.S.cables.filter((c) => z.wege.get(c.id)?.kanten.some((x) => x.id.split('|').every((y) => y === `T${t.g}:${t.a.map((v) => v.toFixed(2))}` || y === `T${t.g}:${t.b.map((v) => v.toFixed(2))}`))))];
  return `<p class="big">${meter(abstand(t.a, t.b))}</p>` + meldungen(z.pruefung?.umgebung.get(t.id)?.meldungen ?? []) + mass('tiefe', 'Tiefe in m', t.tiefe ?? TIEFE, 0.1, 5) + haken('rohr', 'Mit Schutzrohr', t.rohr) + haken('mit', 'Mit Wasser, Gas oder anderen Leitungen im Graben', t.mit)
    + `<p class="note">${k.length ? 'Leitungen darin: ' + k.map((c) => esc(`${geraetName(geraet(z.S, c.a)!)} bis ${geraetName(geraet(z.S, c.b)!)}`)).join('; ') : 'Noch keine Leitung nutzt diese Trasse.'}</p>`;
}

export function umgebungEingabe(el: HTMLInputElement | HTMLSelectElement) {
  const t = finden(z.S, z.sel), k = el.dataset.umg!, an = (el as HTMLInputElement).checked, w = el.value.trim(), roh = parseFloat(w);
  if (!t || (el instanceof HTMLInputElement && el.type === 'number' && el.validity.badInput)) return zeichnen();
  const v = Number.isFinite(roh) && el instanceof HTMLInputElement ? Math.max(+el.min, Math.min(+el.max, roh)) : undefined;
  aendern(() => {
    if (t.k === 'labels' && k === 'art') { if (w) t.o.art = w as Raumart; else delete t.o.art; }
    else if (t.k === 'devs') {
      const d = t.o;
      if (k === 'ip') { if (w) d.ip = w; else delete d.ip; }
      else if (k === 'sk') { if (w) d.sk = +w as 1; else delete d.sk; }
      else if (k === 'h' && d.t === 'lamp') { if (v == null) delete d.h; else d.h = v; }
      else if (k === 'erdung' && d.t === 'sub') { if (an) d.erdung = true; else delete d.erdung; }
    } else if (t.k === 'einbauten') {
      const r = t.o.r;
      if (k === 'offen') { if (an) t.o.offen = true; else delete t.o.offen; }
      else if (v != null) r[k === 'eb' ? 2 : 3] = r[k === 'eb' ? 0 : 1] + v;
    } else if (t.k === 'trassen') {
      if (k === 'tiefe') { if (v == null || v === TIEFE) delete t.o.tiefe; else t.o.tiefe = v; }
      else if (k === 'rohr' || k === 'mit') { if (an) t.o[k] = true; else delete t.o[k]; }
    }
  });
}
export const einbauName = (e: Einbau) => EINBAUTEN[e.t].name;

/** Alle Auffälligkeiten für den Schritt „Prüfen“ */
export function umgebungListe(meldungen: Zeigen) {
  const l = [...(z.pruefung?.umgebung ?? [])].map(([id, u]) => ({ id, ms: u.meldungen.filter((m) => m.stufe !== 'ok') })).filter((x) => x.ms.length);
  return l.length ? '<h3>Räume und Außenbereich</h3>' + l.map(({ id, ms }) => { const d = geraet(z.S, id); return `<button class="row" data-sel="${id}"><span>${esc(d ? geraetName(d) : 'Erdtrasse')}</span><b>zeigen</b></button>${meldungen(ms)}`; }).join('') : '';
}
