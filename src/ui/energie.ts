/** Energietechnik: Felder am Gerät, Lastmanagement und Anmeldungen. */
import { PV_FELDER, pvRechnen, type PvFeld } from '../rechnen/pv';
import type { AnmeldeStand, Anmeldung, Energie, EnergieArt, WandGeraet } from '../modell/typen';
import { ANMELDESTAND, ENERGIE, klaerpunkte } from '../modell/energie';
import { geraet } from '../modell/projekt';
import { fotoAufnehmen, fotoBild } from './fotos';
import { esc, zahl } from './hilfen';
import { aendern, z, zeichnen } from './zustand';

const feld = (k: string, titel: string, wert: number | undefined, max: number, leer = '', schritt = 0.1) =>
  `<label>${titel}<input id="e-${k}" data-energie="${k}" type="number" inputmode="decimal" min="0" max="${max}" step="${schritt}" value="${wert ?? ''}" placeholder="${leer}"></label>`;
const haken = (k: string, titel: string, an: boolean) => `<label class="chk"><input type="checkbox" id="e-${k}" data-energie="${k}"${an ? ' checked' : ''}>${titel}</label>`;
const zwei = (...x: string[]) => `<div class="two">${x.join('')}</div>`;

const PV_MAX: Record<PvFeld, [number, number]> = { module: [100, 1], uoc: [1000, 0.1], ump: [1000, 0.1], isc: [1000, 0.1], imp: [1000, 0.1], tk: [5, 0.01], umax: [5000, 1], umin: [5000, 1], iein: [1000, 0.1], dcq: [1000, 0.5] };
let pvAuf = false;
document.addEventListener('toggle', (e) => { const d = e.target as HTMLDetailsElement; if (d.id === 'e-dcseite') pvAuf = d.open; }, true);
const gleichstrom = (e: Energie) => {
  const f = (Object.keys(PV_FELDER) as PvFeld[]).map((k) => feld(k, PV_FELDER[k], e[k], PV_MAX[k][0], 'fehlt', PV_MAX[k][1])), x = z.regeln ? pvRechnen(e, z.regeln) : null;
  return `<details id="e-dcseite"${pvAuf ? ' open' : ''}><summary><b>Gleichstromseite prüfen</b> <small>${!x ? 'nichts eingetragen' : x.meldungen.some((m) => m.stufe === 'unzulaessig') ? 'passt nicht' : x.fehlt.length ? 'unvollständig' : 'eingetragen'}</small></summary><p class="note">Die Werte stehen in den Datenblättern von Modul und Wechselrichter. Gilt für gleich lange Strings.</p>${[0, 2, 4, 6, 8].map((i) => zwei(f[i], f[i + 1])).join('')}</details>`;
};

export function energieFelder(d: WandGeraet): string {
  const e = d.energie;
  const kopf = `<label>Energietechnik<select id="e-art" data-energie="art"><option value="">Nein</option>${Object.entries(ENERGIE).map(([k, t]) => `<option value="${k}"${k === e?.art ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
  if (!e) return kopf;
  return kopf
    + (e.art === 'wallbox' ? haken('dc', 'Erkennt Gleichfehlerströme selbst', !!e.dc) : '')
    + (e.art === 'waermepumpe' ? feld('heizstab', 'Heizstab in W, zusätzlich', e.heizstab, 1e5, 'keiner', 1) : '')
    + (e.art === 'klima' ? feld('verbindung', 'Verbindungsleitung innen bis außen in m', e.verbindung, 1000) : '')
    + (e.art === 'pv' ? zwei(feld('kwp', 'Module in kWp', e.kwp, 1000, 'fehlt'), feld('strings', 'Strings', e.strings, 100, '1', 1)) + zwei(feld('dcl', 'Weg je String in m', e.dcl, 1000), `<label>Ausrichtung<input id="e-richtung" data-energie="richtung" maxlength="80" placeholder="zum Beispiel Süd, 35°" value="${esc(e.richtung ?? '')}"></label>`) + '<p class="note">Die Leistung oben ist die des Wechselrichters. Sie speist ein und zählt nicht als Last.</p>' : '')
    + (e.art === 'pv' ? gleichstrom(e) : '')
    + (e.art === 'speicher' ? feld('kwh', 'Kapazität in kWh', e.kwh, 10000, 'fehlt') + haken('ersatz', 'Versorgt das Haus bei Netzausfall', !!e.ersatz) + (e.ersatz ? feld('notlast', 'Höchste gleichzeitige Last bei Netzausfall in W', e.notlast, 1e6, 'fehlt', 1) : '') + '<p class="note">Die Leistung gilt für Laden und Entladen. Hängt der Speicher am Wechselrichter der Photovoltaik, setzen Sie ihn hier nicht zusätzlich.</p>' : '')
    + (e.art === 'pv' ? '' : zwei(feld('rang', 'Rang im Lastmanagement', e.rang, 99, 'nicht geregelt', 1), feld('steuer', 'Steuerleitung in m', e.steuer, 1000, 'fehlt')))
    + '<h3>Bestätigen</h3>' + klaerpunkte(e).map((p) => haken('ok-' + p.k, p.text, !!e.geklaert?.includes(p.k))).join('');
}

export function energieEingabe(el: HTMLInputElement | HTMLSelectElement) {
  const d = geraet(z.S, z.sel ?? -1), k = el.dataset.energie!, an = (el as HTMLInputElement).checked, w = el.value.trim();
  if (d?.t !== 'big' || (el instanceof HTMLInputElement && el.validity.badInput)) return zeichnen();
  const n = parseFloat(w), v = Number.isFinite(n) && n > 0 && el instanceof HTMLInputElement ? Math.min(+el.max, n) : undefined;
  aendern(() => {
    if (k === 'art') { if (w) d.energie = { art: w as EnergieArt }; else delete d.energie; return; }
    const e = d.energie;
    if (!e) return;
    if (k === 'dc' || k === 'ersatz') { if (an) e[k] = true; else delete e[k]; }
    else if (k === 'richtung') { if (w) e.richtung = w; else delete e.richtung; }
    else if (k.startsWith('ok-')) {
      e.geklaert = [...(e.geklaert ?? []).filter((x) => x !== k.slice(3)), ...(an ? [k.slice(3)] : [])];
      if (!e.geklaert.length) delete e.geklaert;
    } else {
      const f = k as keyof Pick<Energie, PvFeld | 'notlast' | 'heizstab' | 'verbindung' | 'kwp' | 'strings' | 'dcl' | 'kwh' | 'rang' | 'steuer'>;
      if (v == null) delete e[f]; else e[f] = f === 'strings' || f === 'rang' || f === 'module' ? Math.max(1, Math.round(v)) : v;
    }
  });
}

const zuteilungTabelle = () => {
  const l = z.pruefung?.zuteilung ?? [];
  return l.length ? `<table><thead><tr><th>Rang</th><th>Gerät</th><th class="r">Bedarf</th><th class="r">Bekommt</th></tr></thead><tbody>${l.map((x) => `<tr><td>${x.rang}</td><td>${esc(x.name)}</td><td class="r">${zahl(x.I, 1)} A</td><td class="r">${zahl(x.bekommt, 1)} A</td></tr>`).join('')}</tbody></table>` : '';
};
export const lastmanagementFeld = () => (z.pruefung?.zuteilung.length || z.S.lastmanagement != null
  ? `<h3>Lastmanagement</h3><label>Obergrenze je Außenleiter in A<input id="e-grenze" data-anm="grenze" type="number" inputmode="decimal" min="1" max="10000" step="1" value="${z.S.lastmanagement ?? ''}" placeholder="fehlt"></label>${zuteilungTabelle()}<p class="note">Bei voller Last bekommt der kleinste Rang zuerst Strom. Vereinfacht gerechnet, als lägen alle Geräte auf demselben Außenleiter. Die Zuleitung zu einem Unterverteiler rechnet weiter mit der vollen Summe.</p>` : '');

const quelleText = (q: string) => { const u = /https:\S+/.exec(q)?.[0], t = q.replace(/,?\s*https:\S+/, ''); return u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>` : esc(t); };
/** Aufgeklappte Punkte überstehen das Neuzeichnen */
const auf = new Set<string>();
document.addEventListener('toggle', (e) => {
  const d = e.target as HTMLDetailsElement, k = d.dataset?.anmauf;
  if (k) { if (d.open) auf.add(k); else auf.delete(k); }
}, true);
export function anmeldeFelder(): string {
  const l = z.pruefung?.anmeldungen ?? [];
  if (!l.length) return '';
  return '<h3>Anmeldungen</h3>' + l.map((p) => {
    const a: Anmeldung | undefined = z.S.anmeldungen?.[p.k];
    return `<details data-anmauf="${p.k}"${auf.has(p.k) ? ' open' : ''}><summary><b>${esc(p.text)}</b> <small>${ANMELDESTAND[p.stand]}</small></summary><p class="note">${esc(p.grund)}${p.quelle ? `. Quelle: ${quelleText(p.quelle)}` : ''}</p>`
      + zwei(`<label>Stand<select id="a-${p.k}-stand" data-anm="stand" data-punkt="${p.k}">${Object.entries(ANMELDESTAND).map(([k, t]) => `<option value="${k}"${k === p.stand ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`, `<label>Datum<input id="a-${p.k}-datum" data-anm="datum" data-punkt="${p.k}" type="date" value="${a?.datum ?? ''}"></label>`)
      + `<label>Notiz, Aktenzeichen<input id="a-${p.k}-text" data-anm="text" data-punkt="${p.k}" maxlength="500" value="${esc(a?.text ?? '')}"></label>`
      + (a?.fotos?.length ? `<div class="fotos">${a.fotos.map((f, i) => `<figure>${fotoBild(f, `Schreiben ${i + 1}`)}<button data-anmact="weg" data-punkt="${p.k}" data-foto="${f}" aria-label="Schreiben ${i + 1} entfernen">×</button></figure>`).join('')}</div>` : '')
      + `<button class="wide" data-anmact="foto" data-punkt="${p.k}">Schreiben fotografieren</button></details>`;
  }).join('') + `<p class="note">Zusätzlich gelten die Bedingungen des Netzbetreibers.${z.regeln?.anmeldung ? ` Schwellen mit Stand ${z.regeln.anmeldung.stand.split('-').reverse().join('.')}.` : ''}</p>`;
}
const punkt = (k: string): Anmeldung => ((z.S.anmeldungen ??= {})[k] ??= { stand: 'offen' });
export function anmeldeEingabe(el: HTMLInputElement | HTMLSelectElement) {
  const was = el.dataset.anm!, w = el.value.trim(), k = el.dataset.punkt;
  if (el instanceof HTMLInputElement && el.validity.badInput) return zeichnen();
  aendern(() => {
    if (was === 'grenze') { const n = parseFloat(w); if (n > 0) z.S.lastmanagement = Math.min(10000, n); else delete z.S.lastmanagement; return; }
    const a = punkt(k!);
    if (was === 'stand') a.stand = w as AnmeldeStand;
    else if (was === 'datum') { if (w) a.datum = w; else delete a.datum; }
    else if (was === 'text') { if (w) a.text = w; else delete a.text; }
  });
}
export function anmeldeKlick(b: HTMLButtonElement) {
  const k = b.dataset.punkt!;
  if (b.dataset.anmact === 'foto') return z.nurLesen ? undefined : fotoAufnehmen((f) => { (punkt(k).fotos ??= []).push(f); });
  aendern(() => { const a = punkt(k); a.fotos = a.fotos?.filter((f) => f !== b.dataset.foto); if (!a.fotos?.length) delete a.fotos; });
}

/** Blatt „Energie und Anmeldungen“ */
export function energieInhalt(): string {
  const l = z.E.devs.flatMap((d) => (d.t === 'big' && d.energie ? [{ d, e: d.energie }] : [])), p = z.pruefung!, q = (v: number | undefined, einheit: string) => (v == null ? 'offen' : `${String(v).replace('.', ',')} ${einheit}`);
  const angaben = (e: Energie) => [
    e.art === 'pv' ? `Module ${q(e.kwp, 'kWp')}, ${e.strings ?? 1} ${(e.strings ?? 1) === 1 ? 'String' : 'Strings'}${e.richtung ? ', ' + e.richtung : ''}` : '', e.art === 'speicher' ? `Kapazität ${q(e.kwh, 'kWh')}${e.ersatz ? ', mit Ersatzbetrieb' : ''}` : '',
    e.art === 'wallbox' ? (e.dc ? 'erkennt Gleichfehlerströme' : 'ohne eigene Erkennung von Gleichfehlerströmen') : '', e.heizstab ? `Heizstab ${e.heizstab} W` : '', e.rang ? `Lastmanagement Rang ${e.rang}` : '', e.steuer ? `Steuerleitung ${q(e.steuer, 'm')}` : '',
    ...klaerpunkte(e).filter((x) => !e.geklaert?.includes(x.k)).map((x) => `Noch nicht bestätigt: ${x.text}`),
  ].filter(Boolean).map(esc).join('<br>');
  return `<table><thead><tr><th>Gerät</th><th>Art</th><th>Kreis</th><th>Angaben</th></tr></thead><tbody>${l.map(({ d, e }) => { const nr = z.kreise.vonGeraet.get(d.id); return `<tr><td>${esc(d.name || 'Großverbraucher')}</td><td>${ENERGIE[e.art]}</td><td>${nr == null ? 'offen' : nr + 1}</td><td>${angaben(e)}</td></tr>`; }).join('')}</tbody></table>`
    + (p.zuteilung.length ? `<h3>Lastmanagement, Obergrenze ${q(z.S.lastmanagement, 'A')} je Außenleiter</h3>${zuteilungTabelle()}` : '')
    + (p.anmeldungen.length ? `<h3>Anmeldungen</h3><table><thead><tr><th>Was</th><th>Grund</th><th>Stand</th></tr></thead><tbody>${p.anmeldungen.map((x) => { const a = z.S.anmeldungen?.[x.k]; return `<tr><td>${esc(x.text)}</td><td>${esc(x.grund)}${x.quelle ? `<br><small>${esc(x.quelle)}</small>` : ''}</td><td>${ANMELDESTAND[x.stand]}${a?.datum ? ', ' + a.datum.split('-').reverse().join('.') : ''}${a?.text ? '<br>' + esc(a.text) : ''}</td></tr>`; }).join('')}</tbody></table>` : '');
}
export const hatEnergie = () => z.E.devs.some((d) => d.t === 'big' && d.energie);
