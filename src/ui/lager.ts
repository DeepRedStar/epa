/** Produktlager: Kataloge der Hersteller laden, ansehen und im Projekt Baureihen wählen. Liegt auf diesem Gerät. */
import { KATALOG_MAX, katalogAusDatei } from '../import/katalogdatei';
import { EINBAUORTE, hersteller, LEER, ohneHersteller, PRODUKTARTEN, reihenFuer, zusammenfuehren, type Einbauort, type Katalog, type Selektivtabelle } from '../modell/katalog';
import { nachTabelle } from '../rechnen/selektivitaet';
import type { Meldung } from '../rechnen/stromkreis';
import { $, esc, kurz, toast } from './hilfen';
import type { Seite } from './konto';
import * as speicher from './speicher';
import { aendern, z, zeichnen } from './zustand';

const SCHLUESSEL = 'katalog', ZEIGEN = 200;
export async function lagerLaden() {
  try { z.katalog = (await speicher.holen<Katalog>(SCHLUESSEL)) ?? LEER; } catch { z.katalog = LEER; }
  if (z.P) zeichnen();
}
async function merken(k: Katalog) {
  z.katalog = k;
  try { await speicher.merken(SCHLUESSEL, k); } catch { toast('Der Katalog ließ sich nicht speichern und gilt nur bis zum Schließen.', 7000); }
}
/** Öffnet die Dateiauswahl und fügt den Katalog hinzu */
export function katalogWaehlen(danach: () => void) {
  const f = document.createElement('input');
  f.type = 'file';
  f.accept = '.json,.xml,.csv,application/json,text/xml,text/csv';
  f.onchange = async () => {
    const d = f.files?.[0];
    if (!d) return;
    try {
      if (d.size > KATALOG_MAX) throw Error('Die Datei ist zu groß.');
      const neu = katalogAusDatei(d.name, await d.text());
      await merken(zusammenfuehren(z.katalog, neu));
      toast(`${neu.produkte.length} Produkte und ${neu.tabellen.length} Selektivitätstabellen geladen.`, 6000);
    } catch (e) { toast((e as Error).message, 8000); }
    danach();
  };
  f.click();
}
const beispiel = async () => {
  const a = await fetch('katalog/beispiel.json');
  if (!a.ok) throw Error('Die Beispieldaten sind nicht erreichbar.');
  await merken(katalogAusDatei('beispiel.json', await a.text()));
};

/* Seite */
let suche = '', firma = '', sicher = '';
const tabelle = (t: Selektivtabelle) => `<details><summary>${esc(`${t.vorn.h} ${t.vorn.r}`)} vor ${esc(`${t.hinten.h} ${t.hinten.r}`)}${t.hinten.kennlinie ? ', Kennlinie ' + t.hinten.kennlinie : ''}</summary><div class="breit"><table><thead><tr><th>Dahinter</th>${t.vorn.In.map((i) => `<th class="r">${kurz(i)} A</th>`).join('')}</tr></thead><tbody>${t.zeilen.map((q) => `<tr><td>${kurz(q.In)} A</td>${q.kA.map((w) => `<td class="r">${w == null ? '–' : w === 'T' ? 'voll' : kurz(w)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="note">Grenze in kA. „voll“: bis zum Schaltvermögen des hinteren Geräts. Quelle: ${esc(t.quelle)}</p></details>`;
function liste() {
  const w = suche.toLowerCase().split(/\s+/).filter(Boolean), l = z.katalog.produkte.filter((p) => (!firma || p.h === firma) && w.every((x) => `${p.h} ${p.r} ${p.nr ?? ''} ${p.name ?? ''} ${PRODUKTARTEN[p.art]} ${p.kennlinie ?? ''}${p.In} ${p.In}a`.toLowerCase().includes(x)));
  return `<p>${l.length} ${l.length === 1 ? 'Produkt' : 'Produkte'}${l.length > ZEIGEN ? `, gezeigt sind ${ZEIGEN}. Bitte enger suchen.` : ''}</p><div class="breit"><table><thead><tr><th>Hersteller, Reihe</th><th>Artikel</th><th>Art</th><th class="r">Nennstrom</th><th class="r">Pole</th><th class="r">Schaltvermögen</th></tr></thead><tbody>${l.slice(0, ZEIGEN).map((p) => `<tr><td>${esc(p.h)} ${esc(p.r)}</td><td>${esc(p.nr ?? '–')}</td><td>${PRODUKTARTEN[p.art]}</td><td class="r">${p.kennlinie ?? ''}${p.kennlinie ? ' ' : ''}${kurz(p.In)} A</td><td class="r">${p.pole ?? '–'}</td><td class="r">${p.kA ? kurz(p.kA) + ' kA' : '–'}</td></tr>`).join('')}</tbody></table></div>`;
}
function inhalt() {
  const k = z.katalog, h = hersteller(k);
  return (k.beispiel ? '<p class="platz"><b>Erfundene Beispieldaten.</b> Für echte Anlagen bitte Daten der Hersteller laden.</p>' : '')
    + `<p><button class="go" data-l="laden">Katalogdatei laden</button>${k.produkte.length ? '' : ' <button data-l="beispiel">Mit Beispieldaten ausprobieren</button>'}</p>`
    + '<p class="note">Möglich sind die Katalogdatei dieser App, BMEcat-Dateien vom Hersteller oder Großhandel und CSV. Selektivitätstabellen gibt es nur in der Katalogdatei. Alles bleibt auf diesem Gerät.</p>'
    + (k.produkte.length || k.tabellen.length ? `<h2>Hersteller</h2>${h.map((n) => `<div class="person"><span><b>${esc(n)}</b><small>${k.produkte.filter((p) => p.h === n).length} Produkte, ${k.tabellen.filter((t) => t.hinten.h === n).length} Tabellen</small></span><button data-l="weg" data-h-name="${esc(n)}">${sicher === n ? '<span class="warn">Wirklich entfernen?</span>' : 'Entfernen'}</button></div>`).join('')}`
      + `<h2>Produkte</h2><div class="two"><label>Suchen<input id="l-suche" value="${esc(suche)}" placeholder="zum Beispiel B16"></label><label>Hersteller<select id="l-firma"><option value="">Alle</option>${h.map((n) => `<option${n === firma ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label></div><div id="l-liste">${liste()}</div>`
      + `<h2>Selektivitätstabellen</h2>${k.tabellen.map(tabelle).join('') || '<p>Noch keine geladen.</p>'}<p class="note">Herkunft: ${esc(k.quelle)}</p>` : '<p>Noch keine Produkte geladen.</p>');
}
export function lagerOeffnen(seite: Seite, zurueck: string) {
  seite('Produktlager', 'Schutzgeräte der Hersteller und bis zu welchem Kurzschlussstrom sie selektiv sind', '<div id="lager"></div>', zurueck);
  const w = $('lager'), neu = () => { w.innerHTML = inhalt(); };
  sicher = '';
  neu();
  w.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.id === 'l-suche') suche = el.value; else if (el.id === 'l-firma') firma = el.value; else return;
    $('l-liste').innerHTML = liste();
  });
  w.addEventListener('click', async (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-l]'), was = b?.dataset.l, n = b?.dataset.hName;
    if (was === 'laden') return katalogWaehlen(neu);
    try {
      if (was === 'beispiel') await beispiel();
      if (was === 'weg' && n) { if (sicher === n) { await merken(ohneHersteller(z.katalog, n)); sicher = ''; if (firma === n) firma = ''; } else sicher = n; }
    } catch (x) { toast((x as Error).message, 6000); }
    if (was) neu();
  });
}

/* Im Projekt */
const wert = (r?: { h: string; r: string }) => (r ? JSON.stringify([r.h, r.r]) : '');
export function produktFelder(meldungen: (ms: Meldung[]) => string): string {
  const k = z.katalog, da = Object.keys(z.S.produkte ?? {}).length > 0;
  if (!k.produkte.length && !da) return '<p class="note">Genauer geht es mit den Selektivitätstabellen der Hersteller aus dem Produktlager.</p><button class="wide" data-lager="laden">Katalogdatei laden</button>';
  const orte = (Object.keys(EINBAUORTE) as Einbauort[]).filter((o) => (o !== 'vor' || z.pruefung!.verteiler.length > 1) && (o !== 'sls' || z.S.anschluss?.sls != null));
  return '<h3>Geräte der Hersteller</h3>' + (k.beispiel ? '<p class="platz"><b>Erfundene Beispieldaten</b> aus dem Produktlager.</p>' : '')
    + orte.map((o) => { const w = wert(z.S.produkte?.[o]), l = reihenFuer(k, o), fehlt = w && !l.some((r) => wert(r) === w); return `<label>${EINBAUORTE[o][0]}<select id="lager-${o}" data-lager="${o}"><option value="">Nicht gewählt</option>${fehlt ? `<option value="${esc(w)}" selected>${esc(z.S.produkte![o]!.h)} ${esc(z.S.produkte![o]!.r)}, nicht im Produktlager</option>` : ''}${l.map((r) => `<option value="${esc(wert(r))}"${wert(r) === w ? ' selected' : ''}>${esc(r.h)} ${esc(r.r)}</option>`).join('')}</select></label>`; }).join('')
    + meldungen(nachTabelle(z.S, z.pruefung!, k)) + '<button class="wide" data-lager="laden">Katalogdatei laden</button>';
}
export function lagerEingabe(el: HTMLSelectElement) {
  const o = el.dataset.lager as Einbauort;
  aendern(() => {
    const p = { ...z.S.produkte };
    if (el.value) { const [h, r] = JSON.parse(el.value); p[o] = { h, r }; } else delete p[o];
    if (Object.keys(p).length) z.S.produkte = p; else delete z.S.produkte;
  });
}
