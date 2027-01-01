/** Angebot und Aufmaß im Schritt „Unterlagen“: Eingaben und Blätter. */
import { rohbauSumme } from '../rechnen/rohbau';
import { rohbau } from './baustelle';
import { angebotRechnen, aufmassRechnen, UST, type Angebotszeile } from '../rechnen/angebot';
import type { Materialliste } from '../rechnen/material';
import { esc, euro, zahl } from './hilfen';
import type { Blatt } from './unterlagen';
import { aendern, z, zeichnen } from './zustand';

const tag = (d?: string) => (d ? d.split('-').reverse().join('.') : '');
const eingabe = (k: string, titel: string, wert: string | number | undefined, mehr = '') => `<label>${titel}<input id="an-${esc(k)}" data-angebot="${esc(k)}" value="${esc(wert ?? '')}" ${mehr}></label>`;
const zahlfeld = (k: string, titel: string, wert: number | undefined, max: number, mehr = '') => eingabe(k, titel, wert, `type="number" inputmode="decimal" min="0" max="${max}" step="any" ${mehr}`);
let offen = '';
export const klappe = (k: string, titel: string, inhalt: string) => `<details data-angauf="${k}"${offen.includes(k) ? ' open' : ''}><summary>${titel}</summary>${inhalt}</details>`;

export function angebotFelder(m: Materialliste): string {
  const S = z.S, a = S.angebot ?? {}, r = angebotRechnen(S, m), ist = new Map((S.aufmass ?? []).map((x) => [x.key, x.menge]));
  return '<h3>Angebot</h3><div class="two">' + eingabe('nr', 'Angebotsnummer', a.nr, 'maxlength="40"') + eingabe('datum', 'Datum', a.datum, 'type="date" max="2999-12-31"') + eingabe('gueltig', 'Gültig bis', a.gueltig, 'type="date" max="2999-12-31"')
    + zahlfeld('satz', 'Stundensatz netto in €', a.satz, 10000) + zahlfeld('aufschlag', 'Zuschlag auf Material in %', a.aufschlag, 1000) + zahlfeld('klein', 'Kleinmaterial in % vom Material', a.klein, 100) + zahlfeld('ust', 'Umsatzsteuer in %', a.ust, 100, `placeholder="${UST}"`) + '</div>'
    + `<label>Text unter dem Angebot<textarea id="an-text" data-angebot="text" rows="3" maxlength="3000">${esc(a.text ?? '')}</textarea></label>`
    + klappe('z', 'Montagezeit je Position', '<p class="note">Minuten je Stück oder Meter. Die App gibt keine Werte vor.</p>' + m.positionen.map((p) => zahlfeld('min:' + p.key, `${esc(p.name)}, min je ${p.einheit === 'm' ? 'Meter' : 'Stück'}`, a.zeiten?.[p.key], 100000)).join(''))
    + klappe('w', `Weitere Leistungen${a.zusatz?.length ? `, ${a.zusatz.length}` : ''}`, (a.zusatz ?? []).map((x, i) => `<div class="befund">${eingabe(`zt:${i}`, 'Leistung', x.text, 'maxlength="300"')}<div class="two">${zahlfeld(`zm:${i}`, 'Menge', x.menge, 1e6)}${eingabe(`ze:${i}`, 'Einheit', x.einheit, 'maxlength="20"')}${eingabe(`zp:${i}`, 'Einzelpreis netto in €', x.preis, 'type="number" inputmode="decimal" min="-1000000" max="1000000" step="any"')}</div><button class="wide" data-angact="weg" data-id="${i}">Leistung entfernen</button></div>`).join('') + '<button class="wide" data-angact="rohbau">Schlitze und Dosenlöcher aus dem Plan übernehmen</button><button class="wide" data-angact="neu">Leistung hinzufügen</button>')
    + `<dl class="werte"><dt>Montagezeit</dt><dd>${zahl(r.stunden, 1)} h</dd><dt>Netto</dt><dd>${euro(r.netto)}</dd><dt>Brutto</dt><dd>${euro(r.brutto)}</dd></dl>`
    + (r.offen ? `<div class="stufe pruefen"><span>${r.offen === 1 ? 'Eine Position hat' : `${r.offen} Positionen haben`} noch keinen Preis. Im Angebot steht dort „offen“, die Summe ist zu niedrig.</span></div>` : '')
    + m.hinweise.map((h) => `<div class="stufe pruefen"><span>${esc(h)}</span></div>`).join('')
    + '<h3>Aufmaß</h3>' + klappe('m', `Eingebaute Mengen${ist.size ? `, ${ist.size} erfasst` : ''}`, '<p class="note">Nach der Montage eintragen. Leer heißt: nicht gemessen, es gilt die geplante Menge.</p>' + [...m.positionen.map((p) => ({ ...p, plan: p.menge })), ...(S.aufmass ?? []).filter((x) => !m.positionen.some((p) => p.key === x.key)).map((x) => ({ ...x, plan: null }))].map((p) => zahlfeld('ist:' + p.key, `${esc(p.name)}, ${p.plan == null ? 'nicht mehr im Plan' : `geplant ${p.plan}`} ${p.plan == null ? '' : p.einheit}`, ist.get(p.key), 1e6)).join(''));
}

export function angebotEingabe(el: HTMLInputElement | HTMLTextAreaElement) {
  const [k, ...rest] = el.dataset.angebot!.split(':'), x = rest.join(':'), wert = el.value.trim(), n = parseFloat(wert);
  if (el instanceof HTMLInputElement && (el.validity.badInput || (wert && el.type === 'number' && !el.validity.valid))) return zeichnen();
  aendern(() => {
    const S = z.S;
    if (k === 'ist') {
      const p = z.material!.positionen.find((y) => y.key === x), alt = S.aufmass?.find((y) => y.key === x);
      const l = (S.aufmass ?? []).filter((y) => y.key !== x);
      if (wert) l.push({ key: x, name: p?.name ?? alt!.name, einheit: p?.einheit ?? alt!.einheit, menge: n });
      if (l.length) S.aufmass = l; else delete S.aufmass;
      return;
    }
    const a = (S.angebot ??= {});
    if (k === 'min') { const t = { ...a.zeiten }; if (wert) t[x] = n; else delete t[x]; if (Object.keys(t).length) a.zeiten = t; else delete a.zeiten; }
    else if (k === 'zt') a.zusatz![+x].text = wert;
    else if (k === 'ze') a.zusatz![+x].einheit = wert;
    else if (k === 'zm') a.zusatz![+x].menge = wert ? n : 0;
    else if (k === 'zp') { if (wert) a.zusatz![+x].preis = n; else delete a.zusatz![+x].preis; }
    else if (k === 'nr' || k === 'datum' || k === 'gueltig' || k === 'text') { if (wert) a[k] = wert; else delete a[k]; }
    else if (k === 'satz' || k === 'aufschlag' || k === 'klein' || k === 'ust') { if (wert) a[k] = n; else delete a[k]; }
    if (!Object.keys(a).length) delete S.angebot;
  });
}
export function angebotKlick(el: HTMLElement) {
  aendern(() => {
    const a = (z.S.angebot ??= {});
    if (el.dataset.angact === 'rohbau') {
      const { schlitze, dosen } = rohbauSumme(rohbau()), l = (a.zusatz ??= []);
      // Ein zweites Mal übernommen: Mengen auffrischen, Preise behalten
      for (const [text, menge, einheit] of [['Schlitze herstellen', Math.ceil(schlitze), 'm'], ['Dosenlöcher herstellen', dosen, 'Stück']] as const) { const da = l.find((x) => x.text === text); if (da) da.menge = menge; else if (menge) l.push({ text, menge, einheit }); }
      if (!l.length) delete a.zusatz;
      if (!Object.keys(a).length) delete z.S.angebot;
    } else if (el.dataset.angact === 'neu') (a.zusatz ??= []).push({ text: '', menge: 1, einheit: 'pauschal' });
    else { a.zusatz!.splice(+el.dataset.id!, 1); if (!a.zusatz!.length) delete a.zusatz; if (!Object.keys(a).length) delete z.S.angebot; }
  });
}
export const angebotKlappe = (d: HTMLDetailsElement) => { const k = d.dataset.angauf!; offen = offen.replace(k, '') + (d.open ? k : ''); };

const preis = (x: Angebotszeile) => `<td class="r">${x.ep == null ? '<b>offen</b>' : euro(x.ep)}</td><td class="r">${x.ep == null ? '' : euro(x.gp)}</td>`;
function tabelle<T extends Angebotszeile>(r: { zeilen: T[]; netto: number; ust: number; steuer: number; brutto: number }, mengen: string, menge: (x: T) => string, n: number) {
  let nr = 0, g = '';
  const zeilen = r.zeilen.map((x) => { const kopf = x.gruppe === g ? '' : `<tr class="zwischen"><th colspan="${n + 5}">${esc(g = x.gruppe)}</th></tr>`; return `${kopf}<tr><td>${++nr}</td><td>${esc(x.name)}</td>${menge(x)}${preis(x)}</tr>`; }).join('');
  const summe = (t: string, v: number, b = false) => `<tr><${b ? 'th' : 'td'} colspan="${n + 4}">${t}</${b ? 'th' : 'td'}><${b ? 'th' : 'td'} class="r">${euro(v)}</${b ? 'th' : 'td'}></tr>`;
  return `<table><thead><tr><th>Pos.</th><th>Leistung</th>${mengen}<th class="r">Einzelpreis</th><th class="r">Betrag</th></tr></thead><tbody>${zeilen}</tbody><tfoot>${summe('Summe netto', r.netto)}${summe(`Umsatzsteuer ${zahl(r.ust, r.ust % 1 ? 1 : 0)} %`, r.steuer)}${summe('Gesamtbetrag', r.brutto, true)}</tfoot></table>`;
}
export function angebotBlatt(m: Materialliste): Blatt {
  const a = z.S.angebot ?? {}, r = angebotRechnen(z.S, m);
  return {
    titel: 'Angebot' + (a.nr ? ' ' + a.nr : ''),
    inhalt: `<p>${[z.konto?.firma ? `Anbieter: ${esc(z.konto.firma)}` : '', a.datum ? `Datum: ${tag(a.datum)}` : '', a.gueltig ? `Gültig bis: ${tag(a.gueltig)}` : ''].filter(Boolean).join('<br>')}</p>${r.offen ? '<p><b>Unvollständig:</b> Positionen ohne Preis fehlen in der Summe.</p>' : ''}`
      + tabelle(r, '<th class="r">Menge</th><th>Einheit</th>', (x) => `<td class="r">${zahl(x.menge, x.menge % 1 ? 2 : 0)}</td><td>${esc(x.einheit)}</td>`, 1) + '<p>Einzelpreise netto mit Material und Montage. Nicht enthalten, sofern nicht aufgeführt: Leuchten, Großgeräte' + (a.klein ? '' : ', Befestigung') + ' und Rohre.</p>' + (a.text ? `<p>${esc(a.text).replace(/\n/g, '<br>')}</p>` : ''),
  };
}
export function aufmassBlatt(m: Materialliste): Blatt {
  const r = aufmassRechnen(z.S, m), menge = (v: number | null) => (v == null ? '–' : zahl(v, v % 1 ? 2 : 0));
  return {
    titel: 'Aufmaß',
    inhalt: `${r.ungemessen ? `<p><b>${r.ungemessen === 1 ? 'Eine Position ist' : `${r.ungemessen} Positionen sind`} noch nicht gemessen.</b> Dort gilt die geplante Menge, mit * gekennzeichnet.</p>` : ''}`
      + tabelle(r, '<th class="r">Geplant</th><th class="r">Eingebaut</th><th>Einheit</th>', (x) => `<td class="r">${menge(x.plan)}</td><td class="r">${menge(x.menge)}${x.gemessen ? '' : '*'}</td><td>${esc(x.einheit)}</td>`, 2) + '<p>Aufgenommen am, Name: ______________________________</p>',
  };
}
