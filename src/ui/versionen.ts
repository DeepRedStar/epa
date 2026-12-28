/** Dialog „Versionen“: für Kunden freigeben, Kundenlink, frühere Stände. Nur mit Server. */
import type { Projekt } from '../modell/typen';
import { geladeneVersion, ruf } from './ablage';
import { ansichtAusrichten } from './ansicht3d';
import { $, esc, toast } from './hilfen';
import { einpassen } from './plan';
import { schrittWaehlen } from './werkzeuge';
import { aendern, vorlagen, z } from './zustand';

interface Version { nr: number; erstellt: string; ersteller: string; notiz: string; hinweise: string[] }
interface Daten { freigeben: boolean; link: boolean; token: string | null; versionen: Version[] }

const seite = () => location.origin + location.pathname;
let id = '', daten: Daten, hinweise: string[] = [], notiz = '';
/** Schaltfläche, die noch bestätigt werden muss */
let sicher = '';

const zeit = (t: string) => new Date(t).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
const frage = (aktion: string, text: string, nachfrage: string) =>
  `<button type="button" data-v="${aktion}">${sicher === aktion ? `<span class="warn">${nachfrage}</span>` : text}</button>`;

function zeichnen() {
  const d = $<HTMLDialogElement>('versionenDialog'), n = (daten.versionen[0]?.nr ?? 0) + 1;
  const freigabe = !daten.freigeben ? '<p class="note">Für Kunden freigeben können Meister und Admins, die das Projekt bearbeiten dürfen.</p>'
    : `<form><label>Notiz, nur intern sichtbar<input name="notiz" maxlength="300" value="${esc(notiz)}" placeholder="zum Beispiel: Küche nach Besprechung geändert"></label>`
      + (hinweise.length ? `<div class="platz"><b>Die Prüfung meldet offene Punkte:</b><ul>${hinweise.map((h) => `<li>${esc(h)}</li>`).join('')}</ul><p>Bei einer Freigabe werden sie in der Version vermerkt. Der Kunde sieht sie nicht.</p></div>` : '')
      + `<p class="warn" role="alert"></p><button class="go">${hinweise.length ? 'Trotzdem' : ''} Version ${n} freigeben</button></form>`;
  const link = !daten.versionen.length ? ''
    : daten.token ? `<h3>Kundenlink</h3><p class="note">Zeigt immer die zuletzt freigegebene Version: 3D-Ansicht, Installationsplan und Materialliste ohne Preise. Wer den Link hat, kann sie ohne Passwort ansehen.</p><label>Link<input id="kundenlink" readonly value="${esc(`${seite()}#plan=${daten.token}`)}"></label><div class="knoepfe links"><button type="button" class="go" data-v="kopieren">Link kopieren</button>${frage('widerrufen', 'Widerrufen', 'Wirklich? Der Link gilt dann nicht mehr')}</div>`
    : daten.freigeben ? '<h3>Kundenlink</h3><p class="note">Noch kein Link. Kunden sehen damit die 3D-Ansicht, den Installationsplan und die Materialliste ohne Preise.</p><button type="button" data-v="link">Kundenlink erstellen</button>'
    : `<p class="note">${daten.link ? 'Es gibt einen Kundenlink.' : 'Es gibt noch keinen Kundenlink.'}</p>`;
  const liste = daten.versionen.map((v, i) => `<div class="person"><span><b>Version ${v.nr}${i || !daten.link ? '' : ', für den Kunden sichtbar'}</b><small>${zeit(v.erstellt)}, ${esc(v.ersteller)}${v.notiz ? `<br>${esc(v.notiz)}` : ''}</small>${v.hinweise.length ? `<details><summary>${v.hinweise.length} ${v.hinweise.length === 1 ? 'offener Prüfhinweis' : 'offene Prüfhinweise'} bei Freigabe</summary><ul>${v.hinweise.map((h) => `<li>${esc(h)}</li>`).join('')}</ul></details>` : ''}</span><a class="knopf" target="_blank" rel="noopener" href="${esc(`${seite()}#version=${id}/${v.nr}`)}">Ansehen</a>${z.nurLesen ? '' : frage(`zurueck-${v.nr}`, 'Wiederherstellen', 'Arbeitsstand ersetzen?')}</div>`).join('');
  d.innerHTML = `<h2>Versionen</h2>${freigabe}${link}${liste ? `<h3>Freigegeben</h3>${liste}` : '<p class="note">Noch keine Version freigegeben. Ihr Arbeitsstand bleibt intern.</p>'}<div class="knoepfe"><button type="button" data-v="zu">Schließen</button></div>`;
}

async function laden() {
  daten = await ruf<Daten>('GET', `projekte/${id}/versionen`);
  zeichnen();
}

async function wiederherstellen(nr: number) {
  const v = await ruf<{ daten: Projekt }>('GET', `projekte/${id}/versionen/${nr}`), bg = v.daten.bg;
  const f = bg && !vorlagen[bg.id] ? await z.ablage.vorlageLaden(id, bg.id) : null;
  if (z.P?.id !== id || z.nurLesen) throw Error('Sie bearbeiten das Projekt gerade nicht.');
  if (bg && f) vorlagen[bg.id] = f;
  $<HTMLDialogElement>('versionenDialog').close();
  aendern(() => { z.S = v.daten; z.sel = z.from = null; });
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

export function versionenStarten() {
  const d = $<HTMLDialogElement>('versionenDialog');
  $('versionen').addEventListener('click', async () => {
    id = z.P!.id;
    hinweise = [];
    notiz = sicher = '';
    try { await laden(); d.showModal(); } catch (e) { toast((e as Error).message); }
  });
  d.addEventListener('click', async (e) => {
    if (e.target === d) return d.close();
    const v = (e.target as Element).closest<HTMLElement>('[data-v]')?.dataset.v;
    if (!v) return;
    notiz = d.querySelector<HTMLInputElement>('[name=notiz]')?.value ?? notiz;
    const zurueck = v.startsWith('zurueck-');
    if ((zurueck || v === 'widerrufen') && sicher !== v) {
      sicher = v;
      zeichnen();
      return d.querySelector<HTMLElement>(`[data-v="${v}"]`)?.focus();
    }
    sicher = '';
    try { await (zurueck ? wiederherstellen(+v.slice(8)) : AKTIONEN[v]()); } catch (x) { toast((x as Error).message); }
  });
  d.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target as HTMLFormElement, knopf = f.querySelector<HTMLButtonElement>('.go')!;
    notiz = f.querySelector('input')!.value;
    knopf.disabled = true;
    try {
      if (!(await z.ablage.sichern())) throw Error('Die letzten Änderungen sind noch nicht gespeichert. Bitte kurz warten.');
      if (z.P?.id !== id) throw Error('Ihr Stand wurde als Kopie gesichert. Bitte öffnen Sie die Versionen dort neu.');
      const r = await ruf<{ nr?: number; hinweise?: string[] }>('POST', `projekte/${id}/versionen`, { version: geladeneVersion(), notiz, bestaetigt: hinweise });
      hinweise = r.hinweise ?? [];
      if (r.nr) notiz = '';
      await laden();
      if (r.nr) toast(`Version ${r.nr} ist freigegeben.`);
    } catch (x) {
      f.querySelector('.warn')!.textContent = (x as Error).message;
      knopf.disabled = false;
    }
  });
}
