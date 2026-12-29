/** Wer bearbeitet gerade? Hinweisleiste, Bearbeitungssperre und der Dialog zum Teilen. Nur mit Server. */
import { fensterMerken, geladeneVersion, netz, ruf, sperreAuffrischen, sperreHolen, sperreRufen, wiederVerbunden, ServerFehler, type Sperre } from './ablage';
import { $, esc, toast } from './hilfen';
import { finden } from '../modell/projekt';
import { startseite } from './startseite';
import { istNeuesProjekt, projektHolen } from './unterwegs';
import { schrittWaehlen } from './werkzeuge';
import { vorlagenHolen, z } from './zustand';

type Recht = 'lesen' | 'bearbeiten';
interface Person { id: string; name: string; email: string; rolle: string; recht: Recht | null; besitzer: boolean }

const TAKT = 10_000;
let stand: Sperre | null = null, uhr: ReturnType<typeof setInterval> | undefined, laeuft = false, letzteEingabe = Date.now();

function anwenden(s: Sperre | null) {
  stand = s;
  z.nurLesen = !!s && !s.meine;
  $('app').classList.toggle('nurlesen', z.nurLesen);
  $('teilen').hidden = !s?.verwalten;
  $('versionen').hidden = !s;
  const leiste = $('zugang');
  leiste.hidden = !z.nurLesen;
  if (!s || s.meine) { leiste.textContent = ''; return; }
  const [text, knopf] = !s.bearbeiten ? ['Sie können dieses Projekt nur ansehen.' + (s.von ? ` ${s.von} bearbeitet es gerade.` : ''), '']
    : s.frei ? ['Das Projekt ist gerade frei.', 'Jetzt bearbeiten']
    : s.eigen ? ['Sie bearbeiten dieses Projekt in einem anderen Fenster.', 'Hier weiterarbeiten']
    : s.sofort ? [`${s.von} bearbeitet das Projekt gerade.`, 'Übernehmen']
    : [`${s.von} bearbeitet das Projekt gerade. Sie können übernehmen, sobald es frei ist.`, ''];
  // Nur bei Änderungen neu schreiben, sonst verliert der Knopf alle paar Sekunden den Fokus
  const html = `<span>${esc(text)}</span>${knopf ? `<button class="go">${knopf}</button>` : ''}`;
  if (leiste.dataset.html !== html || !leiste.childElementCount) { leiste.innerHTML = html; leiste.dataset.html = html; }
}

/** Beim Öffnen: bearbeiten, falls frei, sonst zusehen */
export async function zugangHolen(id: string) {
  letzteEingabe = Date.now();
  let s: Sperre;
  const lokal = (bearbeiten: boolean, version: number): Sperre => ({ meine: bearbeiten, frei: true, von: null, eigen: false, sofort: false, bearbeiten, verwalten: false, version });
  if (istNeuesProjekt(id)) s = lokal(true, 0);
  else {
    try { s = await sperreHolen(id); } catch (e) {
      const m = (e as ServerFehler).status === 0 ? await projektHolen(id) : undefined;
      if (!m) throw e;
      netz.ohne = true;
      s = lokal(m.bearbeiten, m.version);
    }
  }
  anwenden(s);
  clearInterval(uhr);
  uhr = setInterval(takt, TAKT);
}
export function zugangEnde() {
  clearInterval(uhr);
  const id = z.P?.id;
  if (id && stand?.meine && !istNeuesProjekt(id)) void sperreRufen(id, 'freigeben').catch(() => {});
  anwenden(null);
}

/** Holt den Stand vom Server und behält dabei Schritt, Ausschnitt und Auswahl */
export async function neuLaden(id: string) {
  const { S } = await z.ablage.laden(id);
  await vorlagenHolen(id, S);
  if (z.P?.id !== id) return;
  const sel = z.sel;
  z.S = S;
  z.undo = [];
  z.redo = [];
  z.drag = null;
  schrittWaehlen(z.step);
  if (sel != null && finden(S, sel)) z.sel = sel;
}

async function takt() {
  const id = z.P?.id;
  if (!id || !stand || laeuft || istNeuesProjekt(id)) return;
  laeuft = true;
  try {
    const vorher = stand, version = geladeneVersion();
    const s = netz.ohne && vorher.meine ? await sperreAuffrischen(id) : await sperreRufen(id, vorher.meine ? 'halten' : 'schauen', (Date.now() - letzteEingabe) / 1000);
    netz.ohne = false;
    wiederVerbunden();
    if (z.P?.id !== id || stand !== vorher) return;
    if (vorher.meine && !s.meine) {
      // Noch nicht Gespeichertes landet dabei als Kopie in einem eigenen Projekt
      await z.ablage.sichern();
      if (z.P?.id !== id || z.ablage.offen()) return;
      anwenden(s);
      await neuLaden(id);
      if (z.P?.id === id) toast(s.von ? `${s.von} hat das Projekt übernommen. Ihre Änderungen sind gespeichert.` : 'Sie können dieses Projekt nur noch ansehen. Ihre Änderungen sind gespeichert.', 7000);
      return;
    }
    anwenden(s);
    // Eigene Speichervorgänge erhöhen die Version auch, sie zählen nicht als fremde Änderung
    if (s.version > version && geladeneVersion() === version && !z.ablage.offen()) await neuLaden(id);
  } catch (e) {
    if ((e as ServerFehler).status === 0) netz.ohne = true;
    if ((e as ServerFehler).status === 404 && z.P?.id === id) {
      await z.ablage.sichern();
      if (z.P?.id !== id) return;
      await startseite();
      toast((e as Error).message, 7000);
    }
    // Sonst: nächster Versuch beim nächsten Takt
  } finally { laeuft = false; }
}

async function uebernehmen() {
  const id = z.P!.id, s = await sperreRufen(id, 'uebernehmen');
  if (z.P?.id !== id) return;
  letzteEingabe = Date.now();
  // Erst laden, dann freischalten: ab der Übernahme kann niemand sonst mehr speichern
  if (s.meine) await neuLaden(id);
  anwenden(s);
  schrittWaehlen(z.step);
  if (!s.meine) toast(s.von ? `${s.von} war schneller.` : 'Übernehmen ist gerade nicht möglich.');
}

/* Dialog */

const RECHTE: [string, string][] = [['', 'kein Zugriff'], ['lesen', 'ansehen'], ['bearbeiten', 'bearbeiten']];
const wahl = (name: string, wert: Recht | null, titel: string) =>
  `<select name="${esc(name)}" aria-label="${esc(titel)}">${RECHTE.map(([v, t]) => `<option value="${v}"${v === (wert ?? '') ? ' selected' : ''}>${t}</option>`).join('')}</select>`;

async function dialogOeffnen() {
  const id = z.P!.id, f = await ruf<{ firma: Recht | null; personen: Person[] }>('GET', `projekte/${id}/freigaben`), d = $<HTMLDialogElement>('teilenDialog');
  const zeile = (p: Person) => `<div class="person"><span><b>${esc(p.name)}</b><small>${esc(p.email)}</small></span>${p.besitzer ? '<em>Ersteller</em>' : p.rolle === 'admin' ? '<em>Admin, hat immer Zugriff</em>' : wahl(p.id, p.recht, `Zugriff für ${p.name}`)}</div>`;
  d.innerHTML = `<form data-projekt="${esc(id)}"><h2>Projekt teilen</h2><div class="person"><span><b>Ganze Firma</b><small>gilt für alle, auch für künftige Nutzer</small></span>${wahl('firma', f.firma, 'Zugriff für die ganze Firma')}</div><h3>Einzelne Personen</h3>${f.personen.map(zeile).join('')}<p class="note">Es gilt jeweils das höhere Recht. Bearbeiten kann immer nur einer zur Zeit.</p><p class="warn" role="alert"></p><div class="knoepfe"><button type="button" data-zu>Abbrechen</button><button class="go">Speichern</button></div></form>`;
  d.showModal();
}

export function teilenStarten() {
  for (const art of ['pointerdown', 'keydown', 'wheel']) {
    addEventListener(art, () => {
      const pause = Date.now() - letzteEingabe;
      letzteEingabe = Date.now();
      // Nach einer Pause gleich nachsehen, ob inzwischen jemand übernommen hat
      if (pause > 60_000) void takt();
    }, { capture: true, passive: true });
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void takt(); });
  addEventListener('pagehide', () => { fensterMerken(); if (z.P && stand?.meine) void sperreRufen(z.P.id, 'freigeben', 0, true).catch(() => {}); });
  $('zugang').addEventListener('click', async (e) => {
    const b = (e.target as Element).closest('button');
    if (!b) return;
    b.disabled = true;
    try { await uebernehmen(); } catch (x) { toast((x as Error).message); } finally { b.disabled = false; }
  });
  $('teilen').addEventListener('click', () => void dialogOeffnen().catch((x: Error) => toast(x.message)));
  const d = $<HTMLDialogElement>('teilenDialog');
  d.addEventListener('click', (e) => { if (e.target === d || (e.target as HTMLElement).dataset.zu != null) d.close(); });
  d.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target as HTMLFormElement, { firma, ...rest } = Object.fromEntries(new FormData(f)) as Record<string, string>;
    try {
      await ruf('PUT', `projekte/${f.dataset.projekt}/freigaben`, { firma: firma || null, personen: Object.fromEntries(Object.entries(rest).filter((x) => x[1])) });
      d.close();
      toast('Freigabe gespeichert.');
    } catch (x) { f.querySelector('.warn')!.textContent = (x as Error).message; }
  });
}
