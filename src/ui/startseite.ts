/** Startseite: Nutzer, Projektliste, neues Projekt und Dateiimport. */
import type { Projekt } from '../modell/typen';
import { beispielProjekt, leeresProjekt, offeneAnschliessen } from '../modell/projekt';
import { dateiLesen, ImportFehler } from '../import/datei';
import { $, esc, toast, toastWeg } from './hilfen';
import { ansichtAusrichten } from './ansicht3d';
import { einpassen } from './plan';
import { schritte, schrittWaehlen } from './werkzeuge';
import { aendern, berechnen, db, dbSpeichern, vorlagen, z, type Eintrag, type Schritt } from './zustand';

const dateiKey = (id: string) => 'elektroplaner-datei-' + id;
const eigene = () => db.projects.filter((p) => p.user === db.user).sort((a, b) => b.t - a.t);
const neuerName = () => $<HTMLInputElement>('np')?.value.trim() || 'Projekt ' + (eigene().length + 1);
/** Projekt, dessen Löschen bestätigt werden muss */
let loeschen: string | null = null;

/** Die AGPL verlangt, dass Nutzer einer gehosteten Version an deren Quellcode kommen. */
const fuss = `<p class="note">Elektroplaner ${esc(__VERSION__)}, freie Software unter AGPL-3.0, ohne Gewähr. <a href="${esc(__QUELLCODE__)}">Quellcode</a> · <a href="lizenzen.txt">Fremde Lizenzen</a></p>`;

function vorschau(S: Projekt) {
  const p = S.walls.flatMap((w) => [w.a, w.b]);
  if (!p.length) return '<svg viewBox="0 0 10 5"></svg>';
  const x = p.map((q) => +q[0]), y = p.map((q) => +q[1]), a = Math.min(...x) - 0.3, b = Math.min(...y) - 0.3;
  return `<svg viewBox="${a} ${b} ${Math.max(...x) - a + 0.3} ${Math.max(...y) - b + 0.3}" aria-hidden="true"><path d="${S.walls.map((w) => `M${+w.a[0]} ${+w.a[1]}L${+w.b[0]} ${+w.b[1]}`).join('')}" stroke="var(--ink)" stroke-width=".16" stroke-linecap="square"/></svg>`;
}

function anlegen(name: string, S: Projekt, step: Schritt = 'rooms') {
  S.name = name;
  const p: Eintrag = { id: 'p' + Date.now(), user: db.user, t: Date.now(), S, step };
  db.projects.push(p);
  oeffnen(p);
}

function oeffnen(p: Eintrag) {
  z.P = p;
  z.S = p.S;
  z.step = p.step;
  z.undo = [];
  z.redo = [];
  const bg = z.S.bg;
  if (bg && !vorlagen[bg.id]) {
    try {
      const f = JSON.parse(localStorage.getItem(dateiKey(bg.id)) ?? 'null');
      if (f) vorlagen[bg.id] = f;
    } catch { /* Vorlage fehlt, der Schritt „Vorlage“ weist darauf hin */ }
  }
  $('home').hidden = true;
  $('app').inert = false;
  berechnen();
  schrittWaehlen(schritte().includes(p.step) ? p.step : 'rooms');
  einpassen();
  ansichtAusrichten();
}

/** Einstieg über den Demo-Link: fertig verdrahtetes Beispiel, ohne vorher einen Namen einzugeben */
export function demoOeffnen() {
  if (!db.users.includes('Demo')) db.users.push('Demo');
  db.user = 'Demo';
  const vorhanden = eigene()[0];
  if (vorhanden) return oeffnen(vorhanden);
  const S = beispielProjekt();
  offeneAnschliessen(S);
  anlegen('Beispielwohnung', S, 'check');
}

export function startseite(nutzerWechseln = false) {
  z.P = null;
  z.S = leeresProjekt();
  z.sel = z.from = null;
  $('app').inert = true;
  const h = $('home');
  h.hidden = false;
  h.scrollTop = 0;
  if (!db.user || nutzerWechseln) {
    h.innerHTML = `<div class="top b"><div class="in"><h1>Elektroplaner</h1><p>Vom Grundriss zur fertigen Leitungsplanung, Schritt für Schritt.</p><form id="who"><input id="un" maxlength="40" placeholder="Ihr Name" aria-label="Ihr Name" autocomplete="name"><button class="go">Los geht’s</button></form>${db.users.map((u, i) => `<button data-u="${i}">${esc(u)}</button> `).join('')}</div></div><div class="b"><div class="in"><p class="note">Prototyp: Der Name ordnet nur Ihre Projekte in diesem Browser. Eine echte Anmeldung kommt mit dem Server.</p>${fuss}</div></div>`;
    return;
  }
  const ps = eigene();
  const karte = (p: Eintrag) => `<div><button class="open" data-o="${esc(p.id)}">${vorschau(p.S)}<b>${esc(p.S.name)}</b><small>${p.S.labels.length} ${p.S.labels.length === 1 ? 'Raum' : 'Räume'}, geändert am ${new Date(p.t).toLocaleDateString('de-DE')}</small></button><button class="rm" data-x="${esc(p.id)}">${loeschen === p.id ? '<span class="warn">Wirklich endgültig löschen?</span>' : 'Löschen'}</button></div>`;
  h.innerHTML = `<div class="top b"><div class="in"><h1>Hallo, ${esc(db.user)}</h1><p>${ps.length ? 'Projekt öffnen oder ein neues beginnen.' : 'Womit möchten Sie beginnen?'}</p><button data-h="user">Nutzer wechseln</button></div></div><div class="b"><div class="in">
  ${ps.length ? `<h2>Ihre Projekte</h2><div id="list" style="padding-bottom:0">${ps.map(karte).join('')}</div>` : ''}
  <h2>Neues Projekt</h2><label>Projektname<input id="np" maxlength="60" placeholder="zum Beispiel Musterstraße 5"></label><div class="new">
  <button data-h="draw"><svg viewBox="0 0 76 76" aria-hidden="true"><path d="M8 12h60v52H8zM42 12v20M42 46v18M42 38h26"/></svg><span><b>Räume selbst anlegen</b><small>Maße eingeben und Räume aneinanderbauen</small></span></button>
  <button data-h="file"><svg viewBox="0 0 76 76" aria-hidden="true"><path d="M16 6h30l14 14v50H16zM46 6v14h14M38 30v26M27 46l11 11 11-11"/></svg><span><b>Vorhandenen Plan importieren</b><small>DXF aus dem Zeichenprogramm, sonst PDF oder Bild</small></span></button></div>
  <p><button data-h="demo">Beispielwohnung öffnen</button></p><p class="note" style="padding-bottom:32px">Projekte werden vorerst nur in diesem Browser gespeichert.</p>${fuss}</div></div>`;
}

function nutzerSetzen(name: string) {
  if (!name) return $('un').focus();
  if (!db.users.includes(name)) db.users.push(name);
  db.user = name;
  dbSpeichern();
  startseite();
}

async function importieren(f: File) {
  try {
    toast('Plan wird gelesen …', 60000);
    const r = await dateiLesen(f);
    if (!z.P) anlegen(neuerName(), leeresProjekt());
    const id = 'f' + Date.now();
    vorlagen[id] = r.datei;
    toastWeg();
    try { localStorage.setItem(dateiKey(id), JSON.stringify(r.datei)); } catch {
      toast('Die Vorlage ist zu groß für den Browserspeicher und bleibt nur bis zum Schließen sichtbar.');
    }
    aendern(() => { z.S.bg = { ...r.vorlage, id }; });
    schrittWaehlen('import');
    einpassen();
  } catch (e) {
    if (!(e instanceof ImportFehler)) console.error(e);
    toast(e instanceof ImportFehler ? e.message : 'Diese Datei konnte nicht gelesen werden.', 7000);
  }
}

function loeschenAntippen(id: string) {
  if (loeschen === id) {
    const p = db.projects.find((q) => q.id === id);
    if (p?.S.bg) localStorage.removeItem(dateiKey(p.S.bg.id));
    db.projects = db.projects.filter((q) => q !== p);
    loeschen = null;
    dbSpeichern();
  } else loeschen = id;
  const y = $('home').scrollTop;
  startseite();
  $('home').scrollTop = y;
}

export function startseiteStarten() {
  const h = $('home'), datei = $<HTMLInputElement>('file');
  h.addEventListener('submit', (e) => { e.preventDefault(); nutzerSetzen($<HTMLInputElement>('un').value.trim()); });
  h.addEventListener('click', (e) => {
    const d = (e.target as Element).closest('button')?.dataset;
    if (!d) return;
    if (d.x) return loeschenAntippen(d.x);
    if (d.u) nutzerSetzen(db.users[+d.u]);
    else if (d.o) oeffnen(db.projects.find((p) => p.id === d.o)!);
    else if (d.h === 'user') startseite(true);
    else if (d.h === 'draw') anlegen(neuerName(), leeresProjekt());
    else if (d.h === 'demo') anlegen('Beispielwohnung', beispielProjekt(), 'devices');
    else if (d.h === 'file') datei.click();
  });
  h.addEventListener('dragover', (e) => e.preventDefault());
  h.addEventListener('drop', (e) => {
    e.preventDefault();
    const f = e.dataTransfer?.files[0];
    if (f && db.user) importieren(f);
  });
  datei.onchange = () => {
    const f = datei.files?.[0];
    if (f) importieren(f);
    datei.value = '';
  };
}
