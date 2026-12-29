/** Bedienung für Schutz und Erdung, Ausstattung und Barrierefreiheit. */
import type { Schutz } from '../modell/typen';
import { finden, geraetName } from '../modell/projekt';
import { AUSSTATTUNG, ausstattungPruefen, barrierenPruefen, raumTitel } from '../rechnen/ausstattung';
import { baeder, ERDER, PATEILE, SPD, type PaTeil } from '../rechnen/schutz';
import type { Meldung } from '../rechnen/stromkreis';
import { esc, STUFEN, toast } from './hilfen';
import { aendern, z } from './zustand';

type Zeigen = (ms: Meldung[]) => string;
const wahl = (k: string, titel: string, werte: [string, string][], wert = '') => `<label>${titel}<select id="sz-${k}" data-schutz="${k}">${werte.map(([w, t]) => `<option value="${w}"${w === wert ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
const text = (k: string, titel: string, wert = '') => `<label>${titel}<input id="sz-${k}" data-schutz="${k}" maxlength="300" value="${esc(wert)}"></label>`;
const haken = (k: string, titel: string, an: boolean) => `<label class="chk"><input type="checkbox" id="sz-${k}" data-schutz="${k}"${an ? ' checked' : ''}>${titel}</label>`;
const OFFEN: [string, string] = ['', 'Noch offen'];

/** Unter dem Hausanschluss */
export function schutzFelderAnlage(meldungen: Zeigen) {
  const s = z.S.schutz, p = z.pruefung?.schutz;
  if (!s) return '<h3>Erdung und Schutzgeräte</h3><button class="wide" data-schutzact="anlegen">Erdung und Schutzgeräte erfassen</button>';
  const unter = z.S.devs.filter((d) => d.t === 'sub');
  return '<h3>Erdung und Schutzgeräte</h3>' + (p ? meldungen(p.meldungen) : '')
    + wahl('erder', 'Erder', [OFFEN, ...Object.entries(ERDER)], s.erder)
    + '<h3>Hauptpotentialausgleich</h3>' + (Object.keys(PATEILE) as PaTeil[]).map((k) => wahl('pa-' + k, PATEILE[k], [OFFEN, ['ja', 'Wird verbunden'], ['nein', 'Nicht vorhanden']], s.pa?.[k])).join('')
    + baeder(z.S).map((l) => wahl('bad-' + l.id, `Zusätzlicher Potentialausgleich, ${esc(l.name)}`, [OFFEN, ['ja', 'Wird ausgeführt'], ['entfaellt', 'Nicht nötig, geprüft']], l.pa)).join('')
    + '<h3>Überspannung und Brandschutz</h3>' + wahl('spd', 'Überspannungsschutz im Hauptverteiler', [OFFEN, ...Object.entries(SPD)], s.spd) + (s.spd === 'ohne' ? text('spdGrund', 'Begründung', s.spdGrund) : '')
    + (s.spd && s.spd !== 'ohne' ? unter.map((d) => haken('uv-' + d.id, `Weiterer Überspannungsschutz in ${esc(geraetName(d))}`, !!s.spdUv?.includes(d.id))).join('') : '')
    + wahl('risiko', 'Risikobewertung Brandschutzschalter', [OFFEN, ['afdd', 'Nötig in Schlaf- und Kinderzimmern'], ['ohne', 'Nicht nötig']], s.risiko) + (s.risiko === 'ohne' ? text('risikoGrund', 'Begründung', s.risikoGrund) : s.risiko === 'afdd' ? '<p class="note">Einschalten im Stromkreis unter „Leitungen“ oder:</p><button class="wide" data-schutzact="afdd">In betroffene Stromkreise einsetzen</button>' : '')
    + '<button class="wide" data-schutzact="entfernen">Angaben entfernen</button>';
}
export const schutzZeile = () => { const p = z.pruefung?.schutz; return `<button class="row" data-hakzeigen><span>Erdung und Schutzgeräte${p ? `<div class="stufe ${p.stufe}"><span>${STUFEN[p.stufe]}</span></div>` : '<small>noch nicht erfasst</small>'}</span><b>ansehen</b></button>`; };

export function ausstattungFelder() {
  if (!z.regeln?.ausstattung) return '';
  const l = ausstattungPruefen(z.E, z.regeln), b = barrierenPruefen(z.E, z.regeln), n = l.reduce((s, x) => s + x.fehlt, 0), hoehen = b.filter((x) => x.hoehe != null).length;
  return '<h3>Ausstattung</h3>' + wahl('ausstattung', 'Vergleichen mit', [['', 'Nicht vergleichen'], ...z.regeln.ausstattung.stufen.map((t, i): [string, string] => [String(i + 1), esc(t)])], z.S.ausstattung ? String(z.S.ausstattung) : '')
    + (z.S.ausstattung ? `<p><b>${n ? `${n} ${n === 1 ? 'Anschluss fehlt' : 'Anschlüsse fehlen'} zu dieser Stufe` : 'Die Stufe ist erreicht'}</b></p>` + l.map((x) => `<button class="row" data-sel="${x.id}"><span>${esc(raumTitel(x))}<small>${x.zeilen.map((q) => `${AUSSTATTUNG[q.art]} ${q.ist} von ${q.soll}`).join(', ') || (x.nutzung ? 'keine Vorgabe' : 'Nutzung im Schritt „Räume“ wählen')}</small></span><b>${x.fehlt || ''}</b></button>`).join('') : '')
    + haken('barrierefrei', 'Barrierefrei planen: Höhen und Abstände prüfen', !!z.S.barrierefrei)
    + (z.S.barrierefrei ? (b.length ? b.map((x) => `<button class="row" data-sel="${x.id}"><span>${esc(x.name)}<small>${x.text}</small></span><b>zeigen</b></button>`).join('') : '<p><b>Höhen und Abstände passen.</b></p>') + (hoehen ? `<button class="wide" data-schutzact="hoehen">${hoehen} ${hoehen === 1 ? 'Höhe' : 'Höhen'} anpassen</button>` : '') : '');
}

export function schutzEingabe(el: HTMLInputElement | HTMLSelectElement) {
  const k = el.dataset.schutz!, w = el.value.trim(), an = (el as HTMLInputElement).checked, [vor, rest] = k.split('-');
  aendern(() => {
    const S = z.S, s = S.schutz;
    if (k === 'ausstattung') { if (w) S.ausstattung = +w as 1; else delete S.ausstattung; return; }
    if (k === 'barrierefrei') { if (an) S.barrierefrei = true; else delete S.barrierefrei; return; }
    if (vor === 'bad') { const t = finden(S, +rest); if (t?.k === 'labels') { if (w) t.o.pa = w as 'ja'; else delete t.o.pa; } return; }
    if (!s) return;
    if (vor === 'pa') { const pa = { ...s.pa }; if (w) pa[rest] = w as 'ja'; else delete pa[rest]; s.pa = pa; }
    else if (vor === 'uv') { const l = (s.spdUv ?? []).filter((x) => x !== +rest); if (an) l.push(+rest); if (l.length) s.spdUv = l; else delete s.spdUv; }
    else {
      const feld = k as 'erder' | 'spd' | 'spdGrund' | 'risiko' | 'risikoGrund', ziel = s as Record<string, string | undefined>;
      if (w) ziel[feld] = w; else delete ziel[feld];
    }
  });
}
export function schutzKlick(was: string) {
  const S = z.S;
  if (was === 'anlegen') return aendern(() => { S.schutz = {} as Schutz; });
  if (was === 'entfernen') return aendern(() => { delete S.schutz; });
  if (was === 'afdd') {
    const nr = new Set((z.pruefung?.schutz?.meldungen ?? []).flatMap((m) => (m.text.startsWith('Ohne Brandschutzschalter in') ? m.text.match(/\d+/g) ?? [] : [])).map(Number));
    aendern(() => { for (const k of z.kreise.liste) if (nr.has(k.nr + 1)) { const c = S.cables.find((x) => x.id === k.wurzel); if (c) c.kreis = { ...c.kreis, afdd: true }; } });
    return toast(nr.size ? `Brandschutzschalter in ${nr.size} ${nr.size === 1 ? 'Stromkreis' : 'Stromkreise'} eingesetzt.` : 'Alle betroffenen Stromkreise haben schon einen.');
  }
  if (was === 'hoehen' && z.regeln) {
    const b = barrierenPruefen(z.E, z.regeln);
    aendern(() => { for (const x of b) if (x.hoehe != null) { const t = finden(S, x.id); if ((t?.k === 'devs' && t.o.t !== 'lamp') || t?.k === 'netz') t.o.h = x.hoehe; } });
  }
}

/** Blatt in den Unterlagen */
export function schutzInhalt() {
  const s = z.S.schutz!, zeile = (t: string, w: string) => `<tr><td>${t}</td><td>${w}</td></tr>`, PA = { ja: 'wird verbunden', nein: 'nicht vorhanden' };
  const afdd = z.kreise.liste.filter((k) => z.E.cables.find((c) => c.id === k.wurzel)?.kreis?.afdd).map((k) => k.nr + 1);
  return `<table><tbody>${zeile('Erder', s.erder ? ERDER[s.erder] : 'offen')}${(Object.keys(PATEILE) as PaTeil[]).map((k) => zeile(`Potentialausgleich: ${PATEILE[k]}`, s.pa?.[k] ? PA[s.pa[k]] : 'offen')).join('')}${baeder(z.E).map((l) => zeile(`Zusätzlicher Potentialausgleich: ${esc(l.name)}`, l.pa === 'ja' ? 'wird ausgeführt' : l.pa ? 'nicht nötig, geprüft' : 'offen')).join('')}${zeile('Überspannungsschutz', s.spd ? SPD[s.spd] + (s.spd === 'ohne' && s.spdGrund ? `: ${esc(s.spdGrund)}` : '') : 'offen')}${zeile('Brandschutzschalter', s.risiko === 'ohne' ? `nicht nötig${s.risikoGrund ? `: ${esc(s.risikoGrund)}` : ''}` : s.risiko ? `Stromkreis ${afdd.join(', ') || 'offen'}` : 'offen')}</tbody></table>`
    + (z.pruefung?.schutz?.meldungen.filter((m) => m.stufe !== 'ok') ?? []).map((m) => `<p><b>${STUFEN[m.stufe]}:</b> ${esc(m.text)}</p>`).join('');
}
