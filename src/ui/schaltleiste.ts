/** Schaltungen zusammenstellen: Werkzeug „Schaltung“ und sein Bereich in der Seitenleiste. */
import type { Geraet, Schaltgruppe, SchaltungsArt } from '../modell/typen';
import { geschoss, geschossVon } from '../modell/geschosse';
import { geraet, geraetName, neueId } from '../modell/projekt';
import { raumVon } from '../modell/raeume';
import { gruppenVon, halbEntfernen, istSchaltbar, kennung, mitgliedUmschalten, NACHLAUF, SCHALTER, schalterArt, SCHALTUNGEN, schaltungenVorschlagen } from '../modell/schaltung';
import { esc, toast } from './hilfen';
import { werkzeugWaehlen } from './werkzeuge';
import { aendern, z, zeichnen } from './zustand';

/** Schaltung, die gerade zusammengestellt wird */
export const offeneGruppe = () => (z.tool === 'schalt' ? z.S.gruppen.find((g) => g.id === z.gruppe) : undefined);

/** Ein Gerät antippen: in die offene Schaltung aufnehmen oder herausnehmen, sonst seine Schaltung öffnen oder eine neue beginnen */
export function schalten(d?: Geraet) {
  if (!d || !istSchaltbar(d)) return toast(d ? 'Schaltbar sind Leuchten und Steckdosen.' : 'Bitte einen Schalter, eine Leuchte oder eine Steckdose antippen.');
  const g = offeneGruppe(), da = gruppenVon(z.S, d.id);
  if (!g && da.length) return gruppeOeffnen(da[0].id);
  const vorher = d.t !== 'switch' && da.find((x) => x !== g);
  aendern(() => {
    const ziel: Schaltgruppe = g ?? { id: neueId(z.S), art: 'aus', stellen: [], lasten: [] };
    if (!g) z.S.gruppen.push(ziel);
    z.gruppe = ziel.id;
    mitgliedUmschalten(z.S, ziel, d);
  });
  if (vorher) toast(`${geraetName(d)} gehört jetzt zu dieser Schaltung statt zur bisherigen.`);
}
export function gruppeOeffnen(id: number | null) {
  z.sel = null;
  if (z.tool !== 'schalt') werkzeugWaehlen('schalt');
  z.gruppe = id;
  zeichnen();
}

const ort = (d: Geraet) => [raumVon(z.S, d)?.name, z.S.geschosse.length > 1 ? geschoss(z.S, geschossVon(z.S, d))!.name : ''].filter(Boolean).join(', ');
export const geraetOrtName = (id: number) => {
  const d = geraet(z.S, id)!, art = d.t === 'switch' && !d.name ? SCHALTER[schalterArt(z.S, id)?.art ?? 'aus'] : geraetName(d), o = ort(d);
  return art + (o ? ` (${o})` : '');
};

export function gruppenListe() {
  const l = z.pruefung?.schaltungen ?? [];
  return l.map((x) => `<button class="row" data-schalt="oeffnen" data-id="${x.gruppe.id}"><b style="margin:0;min-width:1.4em">${x.kennung}</b><span>${SCHALTUNGEN[x.gruppe.art].name}<small>${x.gruppe.stellen.length} ${x.gruppe.stellen.length === 1 ? 'Bedienstelle' : 'Bedienstellen'}, ${x.gruppe.lasten.length} geschaltet</small>${x.stufe === 'ok' ? '' : `<div class="stufe ${x.stufe}"><span>${esc(x.meldungen.filter((m) => m.stufe !== 'ok').map((m) => m.text).join(' '))}</span></div>`}</span></button>`).join('');
}

const zeile = (id: number, auf: boolean, mehr = '') => `<div class="row"><span>${esc(geraetOrtName(id))}${mehr}</span><b>${auf ? `<button data-schalt="vor" data-id="${id}" aria-label="Weiter nach vorn">↑</button> ` : ''}<button data-schalt="raus" data-id="${id}" aria-label="Aus der Schaltung nehmen">×</button></b></div>`;

/** Bereich in der Seitenleiste, solange das Werkzeug „Schaltung“ gewählt ist */
export function schaltungFelder(meldungen: (m: { stufe: 'ok' | 'pruefen' | 'unzulaessig'; text: string }[]) => string): string {
  const g = offeneGruppe();
  if (!g) {
    const frei = (t: 'switch' | 'lamp') => z.S.devs.some((d) => d.t === t && !gruppenVon(z.S, d.id).length);
    return '<section><h2>Schaltungen</h2><p>Tippen Sie nacheinander alle Schalter und Leuchten an, die zusammengehören. Auch Steckdosen lassen sich schalten.</p>'
      + (frei('switch') && frei('lamp') ? '<button class="go" data-schalt="vorschlagen">Je Raum vorschlagen</button><p class="note">Alle freien Schalter eines Raums schalten dessen freie Leuchten.</p>' : '')
      + gruppenListe() + meldungen(z.pruefung?.ohneSchaltung ?? []) + '</section>';
  }
  const p = z.pruefung?.schaltungen.find((x) => x.gruppe === g), wahl = (Object.keys(SCHALTUNGEN) as SchaltungsArt[]).map((a) => `<option value="${a}"${a === g.art ? ' selected' : ''}>${SCHALTUNGEN[a].name}, ${SCHALTUNGEN[a].stellen}</option>`).join('');
  return `<section><h2>Schaltung ${kennung(z.S, g)}</h2><p>Weitere Schalter, Leuchten oder Steckdosen antippen. Noch einmal antippen nimmt sie wieder heraus.</p>`
    + `<label>Art<select id="f-schaltart" data-schaltfeld="art">${wahl}</select></label>`
    + (g.art === 'treppe' ? `<label>Nachlaufzeit in Minuten<input id="f-schaltzeit" data-schaltfeld="zeit" type="number" inputmode="decimal" min=".5" max="60" step=".5" value="${g.zeit ?? NACHLAUF}"></label>` : '')
    + `<h3>Bedienstellen</h3>${g.stellen.map((id, i) => zeile(id, i > 0 && (g.art === 'wechsel' || g.art === 'kreuz'))).join('') || '<p class="note">Noch keine</p>'}`
    + (g.art === 'kreuz' || g.art === 'wechsel' ? '<p class="note">Von oben nach unten so, wie die Leitung läuft. Der Strom kommt am ersten Schalter an.</p>' : '')
    + `<h3>Geschaltet wird</h3>${g.lasten.map((id) => zeile(id, false, geraet(z.S, id)!.t === 'socket' ? `<label class="chk"><input type="checkbox" id="halb${id}" data-schaltfeld="halb" data-id="${id}"${g.halb?.includes(id) ? ' checked' : ''}>Doppeldose, eine Hälfte immer an</label>` : '')).join('') || '<p class="note">Noch nichts</p>'}`
    + meldungen(p?.meldungen ?? [])
    + '<div class="two" style="margin-top:14px"><button class="go" data-schalt="fertig">Fertig</button><button data-schalt="loeschen">Löschen</button></div></section>';
}

/** Schaltungen eines ausgewählten Geräts, mit Weg zum Bearbeiten */
export function schaltungenAmGeraet(d: Geraet) {
  if (!istSchaltbar(d)) return '';
  const l = gruppenVon(z.S, d.id);
  return l.map((g) => `<button class="row" data-schalt="oeffnen" data-id="${g.id}"><span>Schaltung ${kennung(z.S, g)}<small>${SCHALTUNGEN[g.art].name}</small></span><b>bearbeiten</b></button>`).join('')
    + (l.length || d.t === 'socket' ? '' : `<p class="note">${d.t === 'switch' ? 'Schaltet noch nichts.' : 'Kein Schalter zugeordnet.'} Mit dem Werkzeug „Schaltung“ verbinden Sie Schalter und Leuchten.</p>`);
}

export function schaltKlick(b: HTMLButtonElement) {
  const g = offeneGruppe(), id = +(b.dataset.id ?? 0), was = b.dataset.schalt;
  if (was === 'oeffnen') return gruppeOeffnen(id || null);
  if (was === 'fertig') { z.gruppe = null; return zeichnen(); }
  if (was === 'vorschlagen') {
    let n = 0;
    aendern(() => { n = schaltungenVorschlagen(z.S); });
    return toast(n ? `${n} ${n === 1 ? 'Schaltung' : 'Schaltungen'} angelegt. Bitte prüfen.` : 'In keinem Raum gibt es freie Schalter und Leuchten zusammen.');
  }
  if (!g) return;
  aendern(() => {
    if (was === 'loeschen') { z.S.gruppen = z.S.gruppen.filter((x) => x !== g); z.gruppe = null; }
    else if (was === 'raus') mitgliedUmschalten(z.S, g, geraet(z.S, id)!);
    else if (was === 'vor') { const i = g.stellen.indexOf(id); if (i > 0) g.stellen.splice(i - 1, 2, id, g.stellen[i - 1]); }
  });
}
export function schaltEingabe(el: HTMLInputElement | HTMLSelectElement) {
  const g = offeneGruppe(), k = el.dataset.schaltfeld;
  if (!g) return;
  const v = parseFloat(el.value);
  aendern(() => {
    if (k === 'art') { g.art = el.value as SchaltungsArt; if (g.art !== 'treppe') delete g.zeit; }
    else if (k === 'zeit') { if (Number.isFinite(v)) g.zeit = Math.max(0.5, Math.min(60, v)); }
    else if (k === 'halb') { const id = +el.dataset.id!; if ((el as HTMLInputElement).checked) (g.halb ??= []).push(id); else halbEntfernen(g, id); }
  });
}
