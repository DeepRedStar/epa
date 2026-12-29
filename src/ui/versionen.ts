/** Dialog „Versionen“: für Kunden freigeben, Kundenlink, frühere Stände. Nur mit Server. */
import type { Antwort } from './kunde';
import { aufNeuenStand } from '../modell/geschosse';
import type { Projekt } from '../modell/typen';
import { geladeneVersion, ruf } from './ablage';
import { ansichtAusrichten } from './ansicht3d';
import { $, esc, toast } from './hilfen';
import { einpassen } from './plan';
import { schrittWaehlen } from './werkzeuge';
import { aendern, vorlagenHolen, z } from './zustand';

interface Version { nr: number; erstellt: string; ersteller: string; notiz: string; hinweise: string[]; anfrage: string | null; antwort: Antwort | null }
interface Daten { freigeben: boolean; link: boolean; token: string | null; versionen: Version[] }

const seite = () => location.origin + location.pathname;
let id = '', daten: Daten, hinweise: string[] = [], notiz = '', bitte = false, kundentext = '';
/** Schaltfläche, die noch bestätigt werden muss */
let sicher = '';

const zeit = (t: string) => new Date(t).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
const frage = (aktion: string, text: string, nachfrage: string) =>
  `<button type="button" data-v="${aktion}">${sicher === aktion ? `<span class="warn">${nachfrage}</span>` : text}</button>`;

function zeichnen() {
  const d = $<HTMLDialogElement>('versionenDialog'), n = (daten.versionen[0]?.nr ?? 0) + 1;
  const freigabe = !daten.freigeben ? '<p class="note">Für Kunden freigeben können Meister und Admins, die das Projekt bearbeiten dürfen.</p>'
    : `<form><label>Notiz, nur intern sichtbar<input name="notiz" maxlength="300" value="${esc(notiz)}" placeholder="zum Beispiel: Küche nach Besprechung geändert"></label>`
      + `<label class="chk"><input type="checkbox" name="bitte"${bitte ? ' checked' : ''}>Den Kunden um Zustimmung bitten</label><label id="kundentext"${bitte ? '' : ' hidden'}>Text für den Kunden<textarea name="kundentext" rows="3" maxlength="1000" placeholder="zum Beispiel: Zusätzliche Steckdosen in der Küche wie besprochen, Angebot vom 3. Mai">${esc(kundentext)}</textarea></label>`
      + (hinweise.length ? `<div class="platz"><b>Die Prüfung meldet offene Punkte:</b><ul>${hinweise.map((h) => `<li>${esc(h)}</li>`).join('')}</ul><p>Bei einer Freigabe werden sie in der Version vermerkt. Der Kunde sieht sie nicht.</p></div>` : '')
      + `<p class="warn" role="alert"></p><button class="go">${hinweise.length ? 'Trotzdem' : ''} Version ${n} freigeben</button></form>`;
  const link = !daten.versionen.length ? ''
    : daten.token ? `<h3>Kundenlink</h3><p class="note">Zeigt immer die zuletzt freigegebene Version: 3D-Ansicht, Installationsplan und Materialliste ohne Preise. Wer den Link hat, kann sie ohne Passwort ansehen.</p><label>Link<input id="kundenlink" readonly value="${esc(`${seite()}#plan=${daten.token}`)}"></label><div class="knoepfe links"><button type="button" class="go" data-v="kopieren">Link kopieren</button>${frage('widerrufen', 'Widerrufen', 'Wirklich? Der Link gilt dann nicht mehr')}</div>`
    : daten.freigeben ? '<h3>Kundenlink</h3><p class="note">Noch kein Link. Kunden sehen damit die 3D-Ansicht, den Installationsplan und die Materialliste ohne Preise.</p><button type="button" data-v="link">Kundenlink erstellen</button>'
    : `<p class="note">${daten.link ? 'Es gibt einen Kundenlink.' : 'Es gibt noch keinen Kundenlink.'}</p>`;
  const liste = daten.versionen.map((v, i) => `<div class="person"><span><b>Version ${v.nr}${i || !daten.link ? '' : ', für den Kunden sichtbar'}</b><small>${zeit(v.erstellt)}, ${esc(v.ersteller)}${v.notiz ? `<br>${esc(v.notiz)}` : ''}${v.anfrage == null ? '' : `<br><b>${v.antwort ? `${v.antwort.ja ? 'Zugestimmt' : 'Abgelehnt'} von ${esc(v.antwort.name)}, ${zeit(v.antwort.zeit)}` : v === daten.versionen[0] ? daten.link ? 'Wartet auf die Antwort des Kunden' : 'Um Zustimmung gebeten, aber es gibt noch keinen Kundenlink' : 'Ohne Antwort durch eine neuere Version ersetzt'}</b>${v.antwort?.bemerkung ? `<br>„${esc(v.antwort.bemerkung)}“` : ''}`}</small>${v.hinweise.length ? `<details><summary>${v.hinweise.length} ${v.hinweise.length === 1 ? 'offener Prüfhinweis' : 'offene Prüfhinweise'} bei Freigabe</summary><ul>${v.hinweise.map((h) => `<li>${esc(h)}</li>`).join('')}</ul></details>` : ''}</span><a class="knopf" target="_blank" rel="noopener" href="${esc(`${seite()}#version=${id}/${v.nr}`)}">Ansehen</a>${z.nurLesen ? '' : frage(`zurueck-${v.nr}`, 'Wiederherstellen', 'Arbeitsstand ersetzen?')}</div>`).join('');
  d.innerHTML = `<h2>Versionen</h2>${freigabe}${link}${liste ? `<h3>Freigegeben</h3>${liste}` : '<p class="note">Noch keine Version freigegeben. Ihr Arbeitsstand bleibt intern.</p>'}<div class="knoepfe"><button type="button" data-v="zu">Schließen</button></div>`;
}

async function laden() {
  daten = await ruf<Daten>('GET', `projekte/${id}/versionen`);
  zeichnen();
}

async function wiederherstellen(nr: number) {
  const v = await ruf<{ daten: Projekt }>('GET', `projekte/${id}/versionen/${nr}`), S = aufNeuenStand(v.daten);
  await vorlagenHolen(id, S);
  if (z.P?.id !== id || z.nurLesen) throw Error('Sie bearbeiten das Projekt gerade nicht.');
  $<HTMLDialogElement>('versionenDialog').close();
  aendern(() => { z.S = S; z.sel = z.from = null; });
  schrittWaehlen(z.step);
  einpassen();
  ansichtAusrichten();
  toast(`Version ${nr} ist jetzt Ihr Arbeitsstand. Mit ↶ machen Sie das rückgängig.`, 6000);
}

const AKTIONEN: Record<string, () => unknown> = {
  zu: () => $<HTMLDialogElement>('versionenDialog').close(),
  async link() { await ruf('POST', `projekte/${id}/link`, {}); await laden(); },
  async widerrufen() { await ruf('DELETE', `projekte/${id}/link`); await laden(); toast('Der Kundenlink gilt nicht mehr.'); },
  async kopieren() {
    const l = $<HTMLInputElement>('kundenlink');
    l.select();
    // Ohne HTTPS sperren Browser die Zwischenablage, dann bleibt der markierte Text
    try { await navigator.clipboard.writeText(l.value); toast('Link kopiert.'); } catch { toast('Bitte den markierten Link von Hand kopieren.'); }
  },
};

const merken = (d: HTMLElement) => {
  notiz = d.querySelector<HTMLInputElement>('[name=notiz]')?.value ?? notiz;
  bitte = d.querySelector<HTMLInputElement>('[name=bitte]')?.checked ?? bitte;
  kundentext = d.querySelector<HTMLTextAreaElement>('[name=kundentext]')?.value ?? kundentext;
};

export function versionenStarten() {
  const d = $<HTMLDialogElement>('versionenDialog');
  $('versionen').addEventListener('click', async () => {
    id = z.P!.id;
    hinweise = [];
    notiz = sicher = kundentext = '';
    bitte = false;
    try { await laden(); d.showModal(); } catch (e) { toast((e as Error).message); }
  });
  d.addEventListener('click', async (e) => {
    if (e.target === d) return d.close();
    const v = (e.target as Element).closest<HTMLElement>('[data-v]')?.dataset.v;
    if (!v) return;
    merken(d);
    const zurueck = v.startsWith('zurueck-');
    if ((zurueck || v === 'widerrufen') && sicher !== v) {
      sicher = v;
      zeichnen();
      return d.querySelector<HTMLElement>(`[data-v="${v}"]`)?.focus();
    }
    sicher = '';
    try { await (zurueck ? wiederherstellen(+v.slice(8)) : AKTIONEN[v]()); } catch (x) { toast((x as Error).message); }
  });
  d.addEventListener('change', (e) => { if ((e.target as HTMLInputElement).name === 'bitte') { merken(d); $('kundentext').hidden = !bitte; } });
  d.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target as HTMLFormElement, knopf = f.querySelector<HTMLButtonElement>('.go')!;
    merken(f);
    knopf.disabled = true;
    try {
      if (!(await z.ablage.sichern())) throw Error('Die letzten Änderungen sind noch nicht gespeichert. Bitte kurz warten.');
      if (z.P?.id !== id) throw Error('Ihr Stand wurde als Kopie gesichert. Bitte öffnen Sie die Versionen dort neu.');
      const r = await ruf<{ nr?: number; hinweise?: string[] }>('POST', `projekte/${id}/versionen`, { version: geladeneVersion(), notiz, bestaetigt: hinweise, ...(bitte ? { anfrage: kundentext } : {}) });
      hinweise = r.hinweise ?? [];
      if (r.nr) { notiz = kundentext = ''; bitte = false; }
      await laden();
      if (r.nr) toast(`Version ${r.nr} ist freigegeben.`);
    } catch (x) {
      f.querySelector('.warn')!.textContent = (x as Error).message;
      knopf.disabled = false;
    }
  });
}
