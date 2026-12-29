import { kanonisch } from './rechnen/protokoll';
import { sha256 } from './modell/summe';
import { ebenenStarten, ebenenZeichnen } from './ui/ebenen';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import './ui/stil.css';
import { regelnPruefen } from './rechnen/regeln';
import { ansichtAusrichten, ansichtBauen, ansichtGroesse, ansichtStarten } from './ui/ansicht3d';
import { netz } from './ui/ablage';
import { belegseite } from './ui/beleg';
import { $ } from './ui/hilfen';
import { kontoHoerer, kontoStarten } from './ui/konto';
import { kundenansicht } from './ui/kunde';
import { planStarten, planZeichnen, vorlageZeichnen } from './ui/plan';
import { auswahlLoeschen, seitenleiste, seitenleisteStarten } from './ui/seitenleiste';
import { demoOeffnen, startseite, startseiteStarten } from './ui/startseite';
import { protokolleZeichnen } from './ui/protokolle';
import { teilenStarten } from './ui/teilen';
import { unterlagenZeichnen, vorschauAnpassen } from './ui/unterlagen';
import { versionenStarten } from './ui/versionen';
import { werkzeugWaehlen } from './ui/werkzeuge';
import { verteilerplanStarten, verteilerZeichnen } from './ui/verteilerplan';
import { aendern, aktuell, berechnen, z, zeichnen, zeichnerSetzen, zurueck, type Werkzeug } from './ui/zustand';

zeichnerSetzen(() => {
  if (z.step === 'import' && !aktuell().bg) z.step = 'rooms';
  berechnen();
  ansichtWaehlen(z.view);
  vorlageZeichnen();
  ebenenZeichnen();
  planZeichnen();
  verteilerZeichnen();
  unterlagenZeichnen();
  protokolleZeichnen();
  seitenleiste();
  ansichtBauen();
  $<HTMLInputElement>('pname').value = z.S.name;
  $<HTMLInputElement>('pname').disabled = z.nurLesen;
  $<HTMLButtonElement>('undo').disabled = z.nurLesen || !z.undo.length;
  $<HTMLButtonElement>('redo').disabled = z.nurLesen || !z.redo.length;
});

function ansichtWaehlen(v: typeof z.view) {
  z.view = v;
  // Verteiler und Unterlagen treten an die Stelle von Plan und 3D
  const vt = !!z.P && z.step === 'verteiler', ul = !!z.P && (z.step === 'unterlagen' || z.step === 'protokolle'), eigene = vt || ul;
  $('vt').hidden = !vt;
  $('ul').hidden = !ul;
  document.querySelector<HTMLElement>('header .seg')!.style.visibility = eigene ? 'hidden' : '';
  $('p2').hidden = eigene || v === 'd3';
  $('d3').hidden = eigene || v === 'plan';
  for (const b of document.querySelectorAll<HTMLElement>('[data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === v));
}

const rueck = () => zurueck(z.undo, z.redo), vor = () => zurueck(z.redo, z.undo);

$('tools').addEventListener('click', (e) => {
  const t = (e.target as Element).closest('button')?.dataset.t;
  if (t) werkzeugWaehlen(t as Werkzeug);
});
document.querySelector('header .seg')!.addEventListener('click', (e) => {
  const v = (e.target as HTMLElement).dataset.view;
  if (v) ansichtWaehlen(v as typeof z.view);
});
$('back').onclick = () => startseite({ lokal: z.ablage.art === 'browser' });
addEventListener('beforeunload', (e) => { if (z.ablage.offen() && !(netz.ohne && netz.lokal)) e.preventDefault(); });
$('undo').onclick = rueck;
$('redo').onclick = vor;
$('pname').onchange = (e) => aendern(() => { z.S.name = (e.target as HTMLInputElement).value.trim() || 'Ohne Namen'; });

addEventListener('keydown', (e) => {
  if (!z.P || document.querySelector('dialog[open]') || /INPUT|SELECT|TEXTAREA/.test((e.target as Element).tagName)) return;
  const k = e.key.toLowerCase(), strg = e.ctrlKey || e.metaKey;
  if (strg && k === 'z') { e.preventDefault(); if (e.shiftKey) vor(); else rueck(); }
  else if (strg && k === 'y') { e.preventDefault(); vor(); }
  else if (k === 'delete' || k === 'backspace') auswahlLoeschen();
  else if (k === 'escape') { z.sel = z.drag = null; werkzeugWaehlen('select'); }
});

planStarten();
ebenenStarten();
seitenleisteStarten();
verteilerplanStarten();
startseiteStarten();
teilenStarten();
versionenStarten();
try { ansichtStarten(); } catch {
  $('msg3').innerHTML = '<span>Die 3D-Ansicht ist in diesem Browser nicht verfügbar. Der Plan funktioniert trotzdem.</span>';
}
ansichtWaehlen(z.view);
kontoHoerer();
// Links im selben Tab: neu starten, damit nichts vom vorherigen Inhalt übrig bleibt
addEventListener('hashchange', () => { if (/^#(plan|version|einladung|beleg)=/.test(location.hash)) location.reload(); });
if (await belegseite() || await kundenansicht()) { /* eigenständige Seite */ }
else if (new URLSearchParams(location.search).has('demo')) await demoOeffnen();
else if (!(await kontoStarten())) await startseite({ lokal: true });

let erste = true;
const groesse = new ResizeObserver(() => {
  planZeichnen();
  ansichtGroesse();
  if (erste && $('d3').clientWidth) { erste = false; ansichtAusrichten(); }
});
groesse.observe($('p2'));
groesse.observe($('d3'));
new ResizeObserver(vorschauAnpassen).observe($('ul'));
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => { planZeichnen(); ansichtBauen(); });

// Grenzwerte zur Laufzeit laden, damit sie sich ohne neuen Build austauschen lassen
try {
  const antwort = await fetch('regeln/regeln.json', { cache: 'no-cache' });
  if (!antwort.ok) throw Error(`Regeldatei nicht gefunden (${antwort.status}).`);
  z.regeln = regelnPruefen(await antwort.json());
  z.regelSumme = sha256(JSON.stringify(kanonisch(z.regeln)));
} catch (e) {
  z.regelFehler = e instanceof SyntaxError ? 'Regeldatei: kein gültiges JSON.' : (e as Error).message;
}
if (z.P) zeichnen();

// Für Starts ohne Netz. Braucht HTTPS oder localhost; ohne bleibt nur die offene Seite benutzbar.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  try {
    await navigator.serviceWorker.register('sw.js');
    const { active } = await navigator.serviceWorker.ready;
    active?.postMessage({ dateien: [new URL('./', location.href).href, ...performance.getEntriesByType('resource').map((r) => r.name)] });
  } catch { /* z. B. gesperrt im privaten Fenster */ }
}
