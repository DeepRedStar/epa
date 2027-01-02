/** Seite „Grenzwerte“: eigene Werte eintragen, abschnittsweise bestätigen und freigeben. Ohne Server gelten sie als Richtwerte auf diesem Gerät. */
import { bogenDrucken } from './pruefbogen';
import { ABSCHNITTE, BELASTUNG, bestaetigtBleibt, feldFehlt, felderVon, istDabei, regelLuecken, regelnBereinigen, wertSetzen, wertVon, wieVorlage, type Abschnitt, type Regeldaten, type Regelfeld } from '../rechnen/regelfelder';
import { ruf, ServerFehler } from './ablage';
import { $, esc, kurz, toast } from './hilfen';
import type { Seite } from './konto';
import { erfundene, regeldatei, regelnLaden, richtwerteLesen, richtwerteSetzen } from './regelwerk';
import { z } from './zustand';

interface Stand { daten: Regeldaten; geprueft: string[]; version: number; geaendert: string | null; wer: string | null; pruefer: boolean; gilt: number | null; datei: Regeldaten & { platzhalter: boolean }; fassungen: { nr: number; wer: string; zeit: string; zurueckgezogen: boolean }[] }

let lokal = false, vorlage0: Regeldaten, s: Stand, vorlage: Regeldaten, geaendert = false, meldung = '', sicher = '';
/** Aufgeklappte Abschnitte überstehen das Neuzeichnen */
const auf = new Set<string>();

/* Speichern: immer nur eine Anfrage zugleich, danach der neueste Stand */
let laeuft: Promise<void> | null = null, offen = false;
function speichern() {
  geaendert = true;
  if (lokal) {
    try { richtwerteSetzen(s.daten); meldung = ''; } catch { meldung = 'Nicht gespeichert: Der Speicher des Browsers ist voll oder gesperrt.'; }
    void regelnLaden().then(() => { const m = document.getElementById('g-stand'); if (m) m.innerHTML = standText(); });
    return;
  }
  offen = true;
  laeuft ??= (async () => {
    try {
      while (offen) {
        offen = false;
        const r = await ruf<{ version: number; geprueft: string[] }>('PUT', 'regeln/entwurf', { daten: s.daten, geprueft: s.geprueft, version: s.version });
        s.version = r.version;
      }
      meldung = '';
    } catch (e) {
      offen = false;
      meldung = `Nicht gespeichert: ${(e as Error).message}`;
    } finally { laeuft = null; }
    const m = document.getElementById('g-stand');
    if (m) m.innerHTML = standText();
  })();
}
const standText = () => (lokal ? (meldung || z.regelFehler ? `<span class="warn">${esc(meldung || `So kann die App noch nicht rechnen. ${z.regelFehler}`)}</span>` : s.gilt || geaendert ? 'Gespeichert, gilt sofort auf diesem Gerät.' : 'Noch nichts geändert.') : meldung ? `<span class="warn">${esc(meldung)}</span>` : laeuft ? 'Wird gespeichert …' : geaendert || s.version ? 'Entwurf gespeichert. Er gilt erst nach der Freigabe.' : 'Noch nichts geändert.');

/* Felder */
const id = (pfad: string, i?: number, j?: number) => `g-${pfad}${i == null ? '' : `~${i}~${j}`}`;
const ziffer = (v: unknown) => (typeof v === 'number' ? kurz(v) : '');
const eingabe = (pfad: string, wert: string, name: string, i?: number, j?: number, mehr = 'inputmode="decimal"') => `<input id="${esc(id(pfad, i, j))}" data-pfad="${esc(pfad)}"${i == null ? '' : ` data-i="${i}" data-j="${j}"`} value="${esc(wert)}" aria-label="${esc(name)}" autocomplete="off" ${mehr}>`;

function belastbarkeit() {
  const q = s.daten.querschnitte as (number | null)[], spalten = BELASTUNG.map(({ v, a }) => wertVon(s.daten, `strombelastbarkeit/${v}/${a}`) as (number | null)[]);
  const zeile = (i: number) => `<tr><td>${eingabe('strombelastbarkeit', ziffer(q[i]), `Querschnitt Zeile ${i + 1} in mm²`, i, 0)}</td>${BELASTUNG.map((b, j) => `<td>${eingabe('strombelastbarkeit', ziffer(spalten[j][i]), `${b.name}, ${b.a === 'zweiAdern' ? 2 : 3} belastete Adern, Zeile ${i + 1}`, i, j + 1)}</td>`).join('')}</tr>`;
  return `<div class="breit"><table><thead><tr><th rowspan="2">mm²</th>${BELASTUNG.filter((_, i) => i % 2 === 0).map((b) => `<th colspan="2">${b.v}: ${b.name}</th>`).join('')}</tr><tr>${BELASTUNG.map((b) => `<th>${b.a === 'zweiAdern' ? '2' : '3'} Adern</th>`).join('')}</tr></thead><tbody>${[...q.keys(), q.length].map(zeile).join('')}</tbody></table></div><p class="note">In die leere Zeile kommt ein weiterer Querschnitt. Eine ganz geleerte Zeile verschwindet.</p>`;
}
function feldHtml(f: Regelfeld): string {
  const w = wertVon(s.daten, f.pfad), titel = esc(f.titel), einheit = f.einheit ? ` <small>${esc(f.einheit)}</small>` : '';
  if (f.art === 'ja') return `<label class="chk"><input type="checkbox" id="${esc(id(f.pfad))}" data-pfad="${esc(f.pfad)}"${w ? ' checked' : ''}>${titel}</label>`;
  if (f.art === 'auswahl') return `<fieldset><legend>${titel}</legend>${Object.entries(f.wahl!).map(([k, t]) => `<label class="chk"><input type="checkbox" id="${esc(id(f.pfad))}-${k}" data-pfad="${esc(f.pfad)}" data-wahl="${k}"${(w as string[]).includes(k) ? ' checked' : ''}>${esc(t)}</label>`).join('')}</fieldset>`;
  if (f.art === 'belastbarkeit') return belastbarkeit();
  if (f.art === 'paare') {
    const l = w as (number | null)[][];
    return `<fieldset><legend>${titel}</legend><table><thead><tr><th>${f.kopf![0]}</th><th>${f.kopf![1]}</th></tr></thead><tbody>${[...l, [null, null]].map((x, i) => `<tr>${[0, 1].map((j) => `<td>${eingabe(f.pfad, ziffer(x[j]), `${f.titel}, ${f.kopf![j]}, Zeile ${i + 1}`, i, j)}</td>`).join('')}</tr>`).join('')}</tbody></table></fieldset>`;
  }
  if (f.art === 'reihe' || f.art === 'texte') return `<div class="feld"><span>${titel}</span><span class="drei">${[0, 1, 2].map((j) => { const x = (w as unknown[] | undefined)?.[j]; return eingabe(f.pfad, f.art === 'texte' ? String(x ?? '') : ziffer(x), `${f.titel}, Stufe ${j + 1}`, 0, j, f.art === 'texte' ? 'maxlength="60"' : undefined); }).join('')}</span></div>`;
  const wert = f.art === 'liste' ? (w as number[]).map(kurz).join('; ') : f.art === 'zahl' ? ziffer(w) : String(w ?? '');
  const mehr = f.art === 'tag' ? 'type="date"' : f.art === 'text' ? 'maxlength="300"' : f.art === 'ip' ? 'maxlength="2" placeholder="z. B. 44"' : f.art === 'liste' ? 'placeholder="mit ; trennen"' : `inputmode="decimal"${f.frei ? ' placeholder="keine Angabe"' : ''}`;
  return `<div class="feld${f.art === 'text' || f.art === 'liste' ? ' lang' : ''}"><label for="${esc(id(f.pfad))}">${titel}${einheit}${f.art === 'ip' ? ' <small>ohne „IP“</small>' : ''}</label>${eingabe(f.pfad, wert, f.titel, undefined, undefined, mehr)}</div>`;
}

function abschnittHtml(a: Abschnitt) {
  const dabei = istDabei(s.daten, a), felder = dabei ? felderVon(s.daten, a) : [], leer = felder.filter((f) => feldFehlt(s.daten, f)).length, ok = s.geprueft.includes(a.k);
  const gleich = dabei && s.datei.platzhalter && a.k !== 'anmeldung' ? wieVorlage(s.daten, vorlage, a) : [];
  const stand = !dabei ? 'weggelassen' : leer ? `${leer} ${leer === 1 ? 'Wert fehlt' : 'Werte fehlen'}` : lokal ? gleich.length ? `${gleich.length} noch erfunden` : 'eigene Werte' : ok ? '✓ bestätigt' : 'noch nicht bestätigt';
  return `<details data-ab="${a.k}"${auf.has(a.k) ? ' open' : ''}><summary><b>${a.titel}</b> <small class="${ok || !dabei ? '' : 'warn'}">${stand}</small></summary>`
    + (auf.has(a.k) ? (a.hinweis ? `<p class="note">${a.hinweis}</p>` : '')
      + (a.pflicht ? '' : `<label class="chk"><input type="checkbox" id="g-dabei-${a.k}" data-dabei="${a.k}"${dabei ? ' checked' : ''}>Diese Werte verwenden. Ohne sie prüft die App hier nichts.</label>`)
      + (gleich.length ? `<div class="stufe pruefen"><span>${gleich.length} von ${felder.length} Angaben stehen noch wie in den erfundenen Platzhaltern${gleich.length < 7 ? `: ${gleich.map((f) => esc(f.titel)).join('; ')}` : ''}.</span></div>` : '')
      + felder.map(feldHtml).join('')
      + (lokal ? '' : dabei ? s.pruefer ? `<label class="chk best"><input type="checkbox" id="g-best-${a.k}" data-best="${a.k}"${ok ? ' checked' : ''}${leer ? ' disabled' : ''}>Ich habe alle Werte in diesem Abschnitt anhand meiner Unterlagen geprüft.</label>` : '<p class="note">Bestätigen kann diesen Abschnitt nur ein Prüfer.</p>' : '') : '') + '</details>';
}
const zeit = (t: string) => new Date(t).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });

function lokalInhalt() {
  const eigene = geaendert || !!s.gilt, offen = erfundene(s.daten, vorlage0);
  return `<div class="platz"><p><b>${eigene ? 'Es gelten Ihre Richtwerte.' : 'Es gelten erfundene Platzhalter.'}</b> ${eigene ? 'Sie sind nicht in jedem Fall VDE-konform. Für eine genaue Berechnung müssen sie geprüft und angepasst werden.' : 'Laden Sie eine Datei mit Richtwerten oder tragen Sie eigene Werte ein.'}${offen && eigene ? ` ${offen} Angaben stehen noch wie in den erfundenen Platzhaltern.` : ''}</p></div>`
    + '<p>Die Werte bleiben in diesem Browser. Prüfprotokolle lassen sich damit nicht abschließen, das geht nur mit Anmeldung und Freigabe durch eine Elektrofachkraft.</p>'
    + `<p><button class="go" data-g="laden">Datei laden</button> <button data-g="sichern">Als Datei sichern</button> <button data-g="bogen">Prüfbogen drucken</button>${eigene ? ` <button data-g="platzhalter">${sicher === 'platzhalter' ? '<span class="warn">Wirklich zurück zu Platzhaltern?</span>' : 'Zurück zu Platzhaltern'}</button>` : ''}</p>`
    + `<div class="feld lang"><label for="g-quelle">Herkunft der Werte</label><input id="g-quelle" data-pfad="quelle" maxlength="500" value="${esc(s.daten.quelle)}"></div><p class="note" id="g-stand" role="status">${standText()}</p>`
    + ABSCHNITTE.map(abschnittHtml).join('');
}
function inhalt() {
  if (lokal) return lokalInhalt();
  const luecken = regelLuecken(s.daten, s.geprueft), neu = s.version > 0 || geaendert, gleich = s.datei.platzhalter ? ABSCHNITTE.filter((a) => a.k !== 'anmeldung' && istDabei(s.daten, a)).reduce((n, a) => n + wieVorlage(s.daten, vorlage, a).length, 0) : 0, nr = (s.fassungen[0]?.nr ?? 0) + 1;
  return `<div class="platz"><p><b>${s.gilt ? `Es gilt Ihre Fassung ${s.gilt}.` : s.datei.platzhalter ? 'Es gelten erfundene Platzhalter.' : 'Es gilt die Regeldatei des Servers.'}</b> ${s.gilt || !s.datei.platzhalter ? 'Änderungen hier wirken erst nach der nächsten Freigabe.' : 'Prüfprotokolle lassen sich erst abschließen, wenn hier eigene Werte freigegeben sind.'}</p></div>`
    + '<p>Tragen Sie die Werte aus Ihren eigenen, gültigen Normen und Unterlagen ein. Sie bleiben auf Ihrem Server und sind nur für Ihre Firma sichtbar. In abgeschlossenen Prüfprotokollen stehen die verwendeten Werte mit.</p>'
    + `<div class="feld lang"><label for="g-quelle">Herkunft der Werte <small>erscheint in Prüfprotokollen</small></label><input id="g-quelle" data-pfad="quelle" maxlength="500" value="${esc(s.daten.quelle)}" placeholder="zum Beispiel: Normen mit Ausgabedatum, Herstellerangaben"></div><p class="note" id="g-stand" role="status">${standText()}</p>`
    + ABSCHNITTE.map(abschnittHtml).join('')
    + `<h2>Freigeben</h2>${luecken.length ? `<p>Vorher ist noch offen:</p><ul>${luecken.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : `<p>${neu ? 'Alles ausgefüllt und bestätigt.' : 'Seit der letzten Freigabe ist nichts geändert.'}</p>`}`
    + (gleich && neu ? `<div class="stufe pruefen"><span>${gleich} ${gleich === 1 ? 'Angabe steht' : 'Angaben stehen'} noch wie in den erfundenen Platzhaltern. Einzelne können zufällig stimmen, bitte alle ansehen.</span></div>` : '')
    + (s.pruefer ? `<p><button class="go" data-g="freigeben"${luecken.length || !neu ? ' disabled' : ''}>${sicher === 'freigeben' ? `Wirklich freigeben? Gilt sofort für alle Projekte` : `Fassung ${nr} freigeben`}</button></p><p class="note">Ihr Name, Ihre Qualifikation und das Datum stehen danach in jedem Prüfprotokoll. Alle Projekte rechnen sofort mit den neuen Werten und weisen darauf hin.</p>` : '<p class="note">Freigeben kann nur, wen ein Admin unter „Nutzer verwalten“ als Prüfer eingetragen hat.</p>')
    + `<h2>Entwurf</h2><p><button data-g="sichern">Als Datei sichern</button> <button data-g="bogen">Prüfbogen drucken</button> <button data-g="laden">Datei laden</button>${s.version ? ` <button data-g="verwerfen">${sicher === 'verwerfen' ? '<span class="warn">Wirklich verwerfen?</span>' : 'Entwurf verwerfen'}</button>` : ''}</p><p class="note">Eine geladene Datei ersetzt den Entwurf, alle Abschnitte sind danach neu zu bestätigen.${s.wer ? ` Zuletzt geändert von ${esc(s.wer)}, ${zeit(s.geaendert!)}.` : ''}</p>`
    + (s.gilt || !s.datei.platzhalter ? '' : `<h2>Ohne Freigabe ausprobieren</h2><p>${richtwerteLesen() ? '<button data-g="richtwerteAus">Entwurf nicht mehr verwenden</button>' : '<button data-g="ausprobieren">Entwurf auf diesem Gerät verwenden</button>'}</p><p class="note">Die App rechnet dann nur hier mit diesen Werten und kennzeichnet sie als Richtwerte. Prüfprotokolle bleiben gesperrt, Kundenlinks rechnen weiter mit den Werten des Servers.</p>`)
    + (s.fassungen.length ? `<h2>Fassungen</h2>${s.fassungen.map((f) => `<div class="person"><span><b>Fassung ${f.nr}${f.nr === s.gilt ? ', gilt jetzt' : ''}${f.zurueckgezogen ? ': eigene Werte zurückgezogen' : ''}</b><small>${zeit(f.zeit)}, ${esc(f.wer)}</small></span>${f.zurueckgezogen ? '' : `<button data-g="uebernehmen" data-nr="${f.nr}">In den Entwurf holen</button>`}</div>`).join('')}` : '')
    + (s.gilt && (s.pruefer || z.konto?.rolle === 'admin') ? `<p><button data-g="zurueckziehen">${sicher === 'zurueckziehen' ? '<span class="warn">Wirklich zurückziehen?</span>' : 'Eigene Werte zurückziehen'}</button></p><p class="note">Danach gilt wieder die Regeldatei des Servers. Abgeschlossene Protokolle bleiben, wie sie sind.</p>` : '');
}
function zeichnen() {
  const w = $('grenz'), h = $('home'), y = h.scrollTop, aktiv = document.activeElement?.id;
  if (!w) return;
  w.innerHTML = inhalt();
  h.scrollTop = y;
  if (aktiv?.startsWith('g-')) document.getElementById(aktiv)?.focus({ preventScroll: true });
}

/* Ändern */
/** „1,5“ und „1.5“ sind dasselbe; was keine Zahl ist, wird leer und als fehlend gemeldet */
const alsZahl = (t: string) => { const x = t.trim().replace(',', '.'); return x && Number.isFinite(Number(x)) ? Number(x) : null; };
function aendern(f: (d: Regeldaten) => void) {
  const neu = structuredClone(s.daten);
  f(neu);
  const sauber = regelnBereinigen(neu);
  s.geprueft = bestaetigtBleibt(s.daten, sauber, s.geprueft);
  s.daten = sauber;
  sicher = '';
  speichern();
}
function eingeben(el: HTMLInputElement) {
  const { pfad, wahl, dabei, best } = el.dataset, i = Number(el.dataset.i), j = Number(el.dataset.j);
  if (best) { s.geprueft = el.checked ? [...s.geprueft, best] : s.geprueft.filter((k) => k !== best); sicher = ''; return speichern(); }
  // Zum Ausfüllen stehen die mitgelieferten Werte da, bestätigt sind sie damit nicht
  if (dabei) return aendern((d) => { if (el.checked) d[dabei] = structuredClone(vorlage[dabei] ?? {}); else delete d[dabei]; });
  if (!pfad) return;
  const f = ABSCHNITTE.flatMap((a) => felderVon(s.daten, a)).find((x) => x.pfad === pfad);
  if (el.value.trim() && (!f || ['zahl', 'paare', 'reihe', 'belastbarkeit'].includes(f.art)) && pfad !== 'quelle' && alsZahl(el.value) == null) toast(`„${el.value}“ ist keine Zahl.`);
  aendern((d) => {
    if (pfad === 'strombelastbarkeit') {
      const l = (j ? wertVon(d, `strombelastbarkeit/${BELASTUNG[j - 1].v}/${BELASTUNG[j - 1].a}`) : d.querschnitte) as (number | null)[], q = d.querschnitte as (number | null)[];
      if (i >= q.length) q[i] = null;
      l[i] = alsZahl(el.value);
      return;
    }
    const alt = wertVon(d, pfad);
    if (f?.art === 'ja') wertSetzen(d, pfad, el.checked);
    else if (f?.art === 'auswahl') wertSetzen(d, pfad, [...(alt as string[]).filter((k) => k !== wahl), ...(el.checked ? [wahl!] : [])]);
    else if (f?.art === 'liste') wertSetzen(d, pfad, el.value.split(/[;\s]+/).map(alsZahl));
    else if (f?.art === 'paare') { const l = [...(alt as (number | null)[][])]; l[i] = [...(l[i] ?? [null, null])]; l[i][j] = alsZahl(el.value); wertSetzen(d, pfad, l); }
    else if (f?.art === 'reihe' || f?.art === 'texte') { const l = [0, 1, 2].map((k) => (alt as unknown[] | undefined)?.[k] ?? null); l[j] = f.art === 'texte' ? el.value : alsZahl(el.value); wertSetzen(d, pfad, l); }
    else wertSetzen(d, pfad, f?.art === 'zahl' ? alsZahl(el.value) : el.value);
  });
}

const holen = async () => {
  geaendert = false;
  meldung = sicher = '';
  if (lokal) {
    vorlage0 = await regeldatei();
    vorlage = regelnBereinigen(vorlage0);
    const eigene = richtwerteLesen();
    s = { daten: regelnBereinigen(eigene ?? vorlage0), geprueft: [], version: 0, geaendert: null, wer: null, pruefer: false, gilt: eigene ? 1 : null, datei: vorlage0 as Stand['datei'], fassungen: [] };
    return;
  }
  s = await ruf<Stand>('GET', 'regeln/entwurf');
  vorlage = regelnBereinigen(s.datei);
  geaendert = false;
  meldung = sicher = '';
};
const ersetzen = (d: unknown) => { s.daten = regelnBereinigen(d); s.geprueft = []; sicher = ''; speichern(); };
const AKTIONEN: Record<string, (el: HTMLElement) => unknown> = {
  async freigeben() {
    await laeuft;
    if (meldung) throw Error(meldung);
    const { nr } = await ruf<{ nr: number }>('POST', 'regeln/freigeben', { version: s.version });
    await holen();
    await regelnLaden();
    toast(`Fassung ${nr} gilt ab sofort.`);
  },
  async zurueckziehen() { await ruf('POST', 'regeln/zurueckziehen', {}); await laeuft; await holen(); await regelnLaden(); toast('Die eigenen Werte gelten nicht mehr.'); },
  async platzhalter() { richtwerteSetzen(null); await holen(); await regelnLaden(); toast('Es gelten wieder die erfundenen Platzhalter.'); },
  async ausprobieren() { richtwerteSetzen(s.daten); await regelnLaden(); toast(z.regelFehler || 'Die App rechnet auf diesem Gerät mit dem Entwurf, als Richtwerte ohne Freigabe.', 7000); },
  async richtwerteAus() { richtwerteSetzen(null); await regelnLaden(); toast('Der Entwurf gilt auf diesem Gerät nicht mehr.'); },
  async verwerfen() { await laeuft; await ruf('DELETE', 'regeln/entwurf'); await holen(); toast('Entwurf verworfen.'); },
  async uebernehmen(el) { ersetzen((await ruf<{ daten: unknown }>('GET', `regeln/fassungen/${el.dataset.nr}`)).daten); toast('Die Fassung steht jetzt im Entwurf. Bitte alle Abschnitte bestätigen.'); },
  bogen() { bogenDrucken(s.daten, s.datei.platzhalter ? vorlage : null, lokal ? 'Werte auf diesem Gerät' : s.version || geaendert ? 'Entwurf' : s.gilt ? `Fassung ${s.gilt}` : 'Regeldatei des Servers'); },
  sichern() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ ...s.daten, platzhalter: true }, null, 2)], { type: 'application/json' }));
    a.download = 'regeln.lokal.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  },
  laden() {
    const f = document.createElement('input');
    f.type = 'file';
    f.accept = '.json,application/json';
    f.onchange = async () => {
      const d = f.files?.[0];
      if (!d) return;
      try {
        if (d.size > 1e6) throw Error('Die Datei ist zu groß.');
        const x = JSON.parse(await d.text());
        if (!x || typeof x !== 'object' || !('strombelastbarkeit' in x)) throw Error('Das ist keine Regeldatei.');
        ersetzen(x);
        zeichnen();
        toast(lokal ? 'Datei geladen. Nicht in jedem Fall VDE-konform, bitte die Werte prüfen.' : 'Datei geladen. Bitte alle Abschnitte bestätigen.', 6000);
      } catch (e) { toast(e instanceof SyntaxError ? 'Die Datei ist kein gültiges JSON.' : (e as Error).message, 6000); }
    };
    f.click();
  },
};

export async function grenzwerteOeffnen(seite: Seite, zurueck: string, ohneServer = false) {
  // Ein noch laufendes Speichern zählt mit, sonst käme der alte Entwurf zurück
  await laeuft;
  lokal = ohneServer;
  try { await holen(); } catch (e) { return toast(e instanceof ServerFehler && e.status === 0 ? 'Grenzwerte lassen sich nur mit Verbindung zum Server bearbeiten.' : (e as Error).message, 6000); }
  seite('Grenzwerte', lokal ? 'Womit die App auf diesem Gerät rechnet und prüft' : `Womit die App bei ${z.konto!.firma} rechnet und prüft`, '<div id="grenz"></div>', zurueck);
  const w = $('grenz');
  zeichnen();
  w.addEventListener('change', (e) => {
    eingeben(e.target as HTMLInputElement);
    // Erst nach dem Wechsel ins nächste Feld neu zeichnen, sonst ginge der Fokus verloren
    setTimeout(zeichnen);
  });
  w.addEventListener('click', async (e) => {
    const t = e.target as Element, sum = t.closest('summary');
    if (sum) { e.preventDefault(); const k = (sum.parentElement as HTMLElement).dataset.ab!; if (!auf.delete(k)) auf.add(k); return zeichnen(); }
    const el = t.closest<HTMLElement>('[data-g]'), was = el?.dataset.g;
    if (!el || !was) return;
    if (['freigeben', 'verwerfen', 'zurueckziehen', 'platzhalter'].includes(was) && sicher !== was) { sicher = was; return zeichnen(); }
    sicher = '';
    try { await AKTIONEN[was](el); } catch (x) { toast((x as Error).message, 7000); }
    zeichnen();
  });
}
