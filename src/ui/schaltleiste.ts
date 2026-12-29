/** Schaltungen zusammenstellen: Werkzeug „Schaltung“ und sein Bereich in der Seitenleiste. */
import type { SmartSystem } from '../modell/typen';
import { bauart, SYSTEMARTEN, SYSTEME, type Bauart } from '../modell/smarthome';
import type { SchaltPruefung } from '../rechnen/schaltungen';
import { aufschrift } from '../rechnen/verteiler';
import { artAnpassen, melderSetzen, mitTaster } from '../modell/schaltung';
import { stromlaufLegende, stromlaufPlan } from './stromlauf';
import type { Geraet, Schaltgruppe, SchaltungsArt } from '../modell/typen';
import { geschoss, geschossVon } from '../modell/geschosse';
import { geraet, geraetName, neueId } from '../modell/projekt';
import { raumVon } from '../modell/raeume';
import { gruppenVon, halbEntfernen, istSchaltbar, kennung, mitgliedUmschalten, NACHLAUF, SCHALTER, schalterArt, SCHALTUNGEN, schaltungenVorschlagen } from '../modell/schaltung';
import { umstellen, variantenVergleichen, type Variante } from '../rechnen/varianten';
import { esc, euro, toast } from './hilfen';
import { werkzeugWaehlen } from './werkzeuge';
import { aendern, z, zeichnen } from './zustand';

/** Schaltung, die gerade zusammengestellt wird */
export const offeneGruppe = () => (z.tool === 'schalt' ? z.S.gruppen.find((g) => g.id === z.gruppe) : undefined);

/** Ein Gerät antippen: in die offene Schaltung aufnehmen oder herausnehmen, sonst seine Schaltung öffnen oder eine neue beginnen */
export function schalten(d?: Geraet) {
  if (!d || !istSchaltbar(d)) return toast(d ? 'Schaltbar sind Leuchten, Steckdosen und Antriebe am Fenster.' : 'Bitte einen Schalter, eine Leuchte oder eine Steckdose antippen.');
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

/** Zeichnung mit Legende */
export const stromlauf = (x: SchaltPruefung) => stromlaufPlan(x.gruppe, x.kreis == null ? 'offen' : String(x.kreis + 1), x.kreis == null ? '' : aufschrift(z.pruefung!.kreise[x.kreis]), (id) => geraet(z.S, id)?.t === 'lamp')
  + `<p class="note">${stromlaufLegende(x.gruppe, geraetOrtName).map(esc).join('<br>')}</p>`;
const hakenFeld = (k: string, t: string, an?: boolean) => `<label class="chk"><input type="checkbox" id="f-${k}" data-schaltfeld="${k}"${an ? ' checked' : ''}>${t}</label>`;
/** Ergebnis des letzten Vergleichs; jede Änderung am Projekt macht es ungültig */
let vergleich: { stand: string; l: Variante[] } | null = null;
const stand = () => JSON.stringify([z.S.devs, z.S.cables, z.S.gruppen, z.S.walls, z.S.preise, z.S.klemmen]);
const BAUARTEN: [Bauart, string][] = [['bus', 'im Verteiler, über Bus'], ['funk', 'im Verteiler, über Funk oder WLAN'], ['dose', 'Aktor in der Schalterdose']];
const systemWahl = (b: Bauart, wahl?: SmartSystem) => '<option value="">noch offen</option>' + SYSTEMARTEN.filter((s) => SYSTEME[s].arten.includes(b)).map((s) => `<option value="${s}"${s === wahl ? ' selected' : ''}>${SYSTEME[s].name}</option>`).join('');
function systemBereich() {
  const l = z.S.gruppen.filter(bauart);
  if (!l.length) return '';
  const gleich = l.every((g) => g.system === l[0].system) ? l[0].system : undefined, moeglich = SYSTEMARTEN.filter((s) => l.every((g) => SYSTEME[s].arten.includes(bauart(g)!)));
  return `<label>Smart-Home-System für alle Schaltungen<select id="f-systemalle" data-schaltfeld="systemalle"><option value="">${gleich ? 'noch offen' : 'offen oder verschieden'}</option>${moeglich.map((s) => `<option value="${s}"${s === gleich ? ' selected' : ''}>${SYSTEME[s].name}</option>`).join('')}</select></label>`;
}
function variantenBereich() {
  if (!z.S.gruppen.length || !z.regeln) return '';
  const l = vergleich?.stand === stand() ? vergleich.l : null, zeile = (t: string, f: (v: Variante) => string) => `<tr><td>${t}</td>${l!.map((v) => `<td class="r">${f(v)}</td>`).join('')}</tr>`;
  return '<h3>Schalter oder Smart-Home</h3>' + (l ? `<table><thead><tr><th></th>${l.map((v) => `<th class="r">${v.name}</th>`).join('')}</tr></thead><tbody>${zeile('Leitung', (v) => `${v.leitung} m`)}${zeile('Stromkreise', (v) => String(v.kreise))}${zeile('Platz im Verteiler', (v) => `${v.te} TE`)}${zeile('Schalter und Taster', (v) => String(v.schalter))}${zeile('Aktorkanäle', (v) => String(v.aktoren))}${zeile('Material netto', (v) => (v.summe ? euro(v.summe) : 'offen') + (v.ohnePreis ? '<br><small>Preise fehlen</small>' : ''))}</tbody></table><p class="note">Beide Varianten sind dafür frisch verlegt, Ihr Plan bleibt unverändert. Buslinie und Programmierung sind nicht enthalten.</p><div class="two"><button data-schalt="alle" data-wert="">Alle über Schalter</button><button data-schalt="alle" data-wert="bus">Alle über Bus</button></div>`
    : '<button class="wide" data-schalt="vergleich">Varianten vergleichen</button>');
}
/** Bereich in der Seitenleiste, solange das Werkzeug „Schaltung“ gewählt ist */
export function schaltungFelder(meldungen: (m: { stufe: 'ok' | 'pruefen' | 'unzulaessig'; text: string }[]) => string): string {
  const g = offeneGruppe();
  if (!g) {
    const frei = (t: 'switch' | 'lamp') => z.S.devs.some((d) => d.t === t && !gruppenVon(z.S, d.id).length);
    return '<section><h2>Schaltungen</h2><p>Tippen Sie nacheinander alle Schalter und Leuchten an, die zusammengehören. Auch Steckdosen und Rollläden lassen sich schalten.</p>'
      + (frei('switch') && frei('lamp') ? '<button class="go" data-schalt="vorschlagen">Je Raum vorschlagen</button><p class="note">Alle freien Schalter eines Raums schalten dessen freie Leuchten.</p>' : '')
      + gruppenListe() + meldungen(z.pruefung?.ohneSchaltung ?? []) + systemBereich() + variantenBereich() + '</section>';
  }
  const p = z.pruefung?.schaltungen.find((x) => x.gruppe === g), wahl = (Object.keys(SCHALTUNGEN) as SchaltungsArt[]).map((a) => `<option value="${a}"${a === g.art ? ' selected' : ''}>${SCHALTUNGEN[a].name}, ${SCHALTUNGEN[a].stellen}</option>`).join('');
  return `<section><h2>Schaltung ${kennung(z.S, g)}</h2><p>Weitere Schalter, Leuchten oder Steckdosen antippen. Noch einmal antippen nimmt sie wieder heraus.</p>`
    + `<label>Art<select id="f-schaltart" data-schaltfeld="art">${wahl}</select></label>`
    + (g.art === 'treppe' ? `<label>Nachlaufzeit in Minuten<input id="f-schaltzeit" data-schaltfeld="zeit" type="number" inputmode="decimal" min=".5" max="60" step=".5" value="${g.zeit ?? NACHLAUF}"></label>` : '')
    + `<label>Geschaltet wird<select id="f-steuerung" data-schaltfeld="steuerung"><option value="">am Schalter oder Schaltgerät</option>${BAUARTEN.map(([k, t]) => `<option value="${k}"${bauart(g) === k ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`
    + (bauart(g) ? `<label>System<select id="f-system" data-schaltfeld="system">${systemWahl(bauart(g)!, g.system)}</select></label>${g.system ? `<p class="note">${SYSTEME[g.system].hinweis}</p>` : ''}` : '')
    + (g.art === 'uhr' ? hakenFeld('sonne', 'Nach Sonnenuntergang und Sonnenaufgang', g.uhr?.sonne) + (g.uhr?.sonne ? '' : `<div class="two">${(['an', 'aus'] as const).map((k) => `<label>${k === 'an' ? 'Ein um' : 'Aus um'}<input id="f-uhr${k}" data-schaltfeld="uhr${k}" type="time" value="${g.uhr?.[k] ?? ''}"></label>`).join('')}</div>`) : '')
    + (g.art === 'jalousie' || (!bauart(g) && (g.art === 'treppe' || g.art === 'uhr')) ? '' : hakenFeld('dimmen', 'Leuchten dimmbar', g.dimmen))
    + (g.dose ? '<p class="note">Der Aktor sitzt hinter der ersten Bedienstelle in der Liste. Weitere Taster werden dorthin verdrahtet.</p>' : '')
    + (g.steuerung ? `<p class="note">Der ${g.steuerung === 'bus' ? 'Bustaster' : 'Funktaster'} sendet, der Aktor im Verteiler schaltet. Die Taster brauchen keine Leitung aus dem Stromkreis.</p>` : '')
    + (g.art === 'jalousie' ? hakenFeld('zentral', 'Gehört zur Zentralsteuerung', g.zentral) + hakenFeld('waechter', 'Wind- oder Sonnenwächter vorhanden', g.waechter) : '')
    + `<h3>Bedienstellen</h3>${g.stellen.map((id, i) => zeile(id, i > 0 && (g.art === 'wechsel' || g.art === 'kreuz' || !!g.dose), g.art === 'jalousie' || g.dose ? '' : `<label class="chk"><input type="checkbox" id="melder${id}" data-schaltfeld="melder" data-id="${id}"${g.melder?.includes(id) ? ' checked' : ''}>Bewegungsmelder</label>`)).join('') || '<p class="note">Noch keine</p>'}`
    + (g.art === 'kreuz' || g.art === 'wechsel' ? '<p class="note">Von oben nach unten so, wie die Leitung läuft. Der Strom kommt am ersten Schalter an.</p>' : '')
    + `<h3>Geschaltet wird</h3>${g.lasten.map((id) => zeile(id, false, geraet(z.S, id)!.t === 'socket' ? `<label class="chk"><input type="checkbox" id="halb${id}" data-schaltfeld="halb" data-id="${id}"${g.halb?.includes(id) ? ' checked' : ''}>Doppeldose, eine Hälfte immer an</label>` : '')).join('') || '<p class="note">Noch nichts</p>'}`
    + meldungen(p?.meldungen ?? [])
    + (p && g.lasten.length && (g.stellen.length || g.art === 'uhr') ? `<h3>Stromlaufplan</h3>${stromlauf(p)}` : '')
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
  if (was === 'vergleich') { vergleich = { stand: stand(), l: variantenVergleichen(z.E, z.regeln!) }; return zeichnen(); }
  if (was === 'alle') { aendern(() => umstellen(z.S.gruppen, (b.dataset.wert || undefined) as Bauart | undefined, z.S)); return toast('Umgestellt. Leitungen bleiben, bis Sie sie im Schritt „Leitungen“ neu verlegen.', 6000); }
  if (!g) return;
  aendern(() => {
    if (was === 'loeschen') { z.S.gruppen = z.S.gruppen.filter((x) => x !== g); z.gruppe = null; }
    else if (was === 'raus') mitgliedUmschalten(z.S, g, geraet(z.S, id)!);
    else if (was === 'vor') { const i = g.stellen.indexOf(id); if (i > 0) g.stellen.splice(i - 1, 2, id, g.stellen[i - 1]); }
  });
}
export function schaltEingabe(el: HTMLInputElement | HTMLSelectElement) {
  const g = offeneGruppe(), k = el.dataset.schaltfeld;
  if (k === 'systemalle') return aendern(() => { for (const x of z.S.gruppen) if (bauart(x)) { if (el.value) x.system = el.value as SmartSystem; else delete x.system; } });
  if (!g) return;
  const v = parseFloat(el.value);
  aendern(() => {
    if (k === 'art') { g.art = el.value as SchaltungsArt; if (g.art !== 'treppe') delete g.zeit; if (g.art !== 'jalousie') { delete g.zentral; delete g.waechter; } if (g.art !== 'uhr') delete g.uhr; if (g.art === 'jalousie') { delete g.melder; delete g.dimmen; } if (!bauart(g) && mitTaster(g.art) && g.art !== 'stromstoss') delete g.dimmen; }
    else if (k === 'dimmen') { if ((el as HTMLInputElement).checked) g.dimmen = true; else delete g.dimmen; }
    else if (k === 'melder') { melderSetzen(g, +el.dataset.id!, (el as HTMLInputElement).checked); artAnpassen(g); }
    else if (k === 'sonne') { if ((el as HTMLInputElement).checked) g.uhr = { sonne: true }; else delete g.uhr; }
    else if (k === 'uhran' || k === 'uhraus') { const w = k === 'uhran' ? 'an' : 'aus', u = { ...g.uhr }; if (el.value) u[w] = el.value; else delete u[w]; g.uhr = u; }
    else if (k === 'steuerung') { if (el.value === 'dose') delete g.melder; umstellen([g], (el.value || undefined) as Bauart | undefined, z.S); }
    else if (k === 'system') { if (el.value) g.system = el.value as SmartSystem; else delete g.system; }
    else if (k === 'zentral' || k === 'waechter') { if ((el as HTMLInputElement).checked) g[k] = true; else delete g[k]; }
    else if (k === 'zeit') { if (Number.isFinite(v)) g.zeit = Math.max(0.5, Math.min(60, v)); }
    else if (k === 'halb') { const id = +el.dataset.id!; if ((el as HTMLInputElement).checked) (g.halb ??= []).push(id); else halbEntfernen(g, id); }
  });
}
