/** Was das Gerät betrifft: Projekte als Datei sichern und öffnen, App installieren, Browserspeicher schützen. */
import { dateienVon, ENDUNG, projektdateiLesen, projektdateiSchreiben } from '../modell/projektdatei';
import { ruf } from './ablage';
import { $, toast } from './hilfen';
import { vorlagen, z, type Schritt, type VorlagenDatei } from './zustand';

export async function projektSichern(id: string) {
  const { S, step } = await z.ablage.laden(id), dateien: Record<string, VorlagenDatei> = {};
  let fehlt = 0;
  for (const d of new Set(dateienVon(S))) { const v = await z.ablage.vorlageLaden(id, d); if (v) dateien[d] = v; else fehlt++; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([projektdateiSchreiben(S, step, dateien, __VERSION__, new Date().toISOString())], { type: 'application/json' }));
  a.download = S.name.replace(/[\\/:*?"<>|]/g, '_') + ENDUNG;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  toast(fehlt ? `Gesichert, aber ${fehlt} ${fehlt === 1 ? 'Plan oder Foto fehlt' : 'Pläne oder Fotos fehlen'} auf diesem Gerät.` : 'Projekt als Datei gesichert.', 6000);
}

/** Legt immer ein neues Projekt an und gibt dessen Kennung zurück */
export async function projektOeffnen(f: File): Promise<string> {
  const jetzt = Date.now(), { S, schritt, dateien, fehlend } = projektdateiLesen(await f.text(), __VERSION__, (i) => `d${jetzt}-${i}`);
  const id = await z.ablage.anlegen(S, schritt as Schritt);
  try {
    for (const [d, v] of Object.entries(dateien)) { await z.ablage.vorlageSpeichern(id, d, v); vorlagen[d] = v; }
  } catch (e) {
    // Ein halbes Projekt nützt niemandem
    await (z.ablage.art === 'server' ? ruf('DELETE', 'projekte/' + id) : z.ablage.loeschen(id)).catch(() => {});
    throw e;
  }
  if (fehlend) toast(`Geöffnet. ${fehlend} ${fehlend === 1 ? 'Plan oder Foto war' : 'Pläne oder Fotos waren'} nicht in der Datei.`, 7000);
  return id;
}

/** Bittet den Browser, Projekte bei Platzmangel nicht von sich aus zu löschen. Vom Löschen der Browserdaten schützt das nicht. */
export function speicherSchuetzen() {
  if (z.ablage.art === 'browser') void navigator.storage?.persist?.().catch(() => {});
}

interface Einladung extends Event { prompt(): Promise<unknown> }
let einladung: Einladung | null = null;
const alsApp = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
/** iPads melden sich als Mac, haben aber einen Berührungsbildschirm */
const apple = () => /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export const installation = () => (alsApp() ? '' : `<p id="installieren"${einladung ? '' : ' hidden'}><button data-installieren>Als App installieren</button></p>`
  + (apple() ? '<p class="note">Als App nutzen: in Safari auf „Teilen“ und dann „Zum Home-Bildschirm“ tippen. Die App hat dort einen eigenen Speicher, sichern Sie vorhandene Projekte vorher als Datei.</p>' : ''));

export function geraetStarten() {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); einladung = e as Einladung; const k = $('installieren'); if (k) k.hidden = false; });
  addEventListener('appinstalled', () => { einladung = null; const k = $('installieren'); if (k) k.hidden = true; });
  document.addEventListener('click', (e) => {
    if (!(e.target as Element).closest('[data-installieren]') || !einladung) return;
    // Der Browser erlaubt jede Einladung nur einmal
    void einladung.prompt();
    einladung = null;
    $('installieren').hidden = true;
  });
}
