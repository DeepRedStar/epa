/** Startseite: Projektliste, neues Projekt und Dateiimport, für Browser und Server gleich. */
import { kreisgrenzen } from '../rechnen/regeln';
import { regelnLaden } from './regelwerk';
import type { Projekt, Vorlage, Wand } from '../modell/typen';
import { neuVerlegen } from '../modell/anschliessen';
import { DatenFehler } from '../modell/pruefen';
import { beispielProjekt, leeresProjekt } from '../modell/projekt';
import { dateiLesen, ifcDateiLesen, ImportFehler, istIfc } from '../import/datei';
import { browserAblage, db, dbSpeichern, lokaleUebernehmen, nachholen, netz, nurLokal, ruf, serverAblage, ServerFehler, umzugSetzen, type ProjektInfo } from './ablage';
import { $, esc, toast, toastWeg } from './hilfen';
import { ansichtAusrichten } from './ansicht3d';
import { berichtZeigen } from './ifcbericht';
import { installation, projektOeffnen, projektSichern, speicherSchuetzen } from './geraet';
import { anmeldeSeite, fristHinweis, gezeigt, hatServer, rechtliches, seite } from './konto';
import { grenzwerteOeffnen } from './grenzwerte';
import { lagerOeffnen } from './lager';
import { einpassen } from './plan';
import { zugangEnde, zugangHolen } from './teilen';
import { dateienVon, projektHolen } from './unterwegs';
import { protokolleVergessen } from './protokolle';
import { schritte, schrittWaehlen } from './werkzeuge';
import { aendern, aktuell, berechnen, speichern, vorlagen, vorlagenHolen, z, zeichnen, type Schritt } from './zustand';

let projekte: ProjektInfo[] = [];
const neuerName = () => $<HTMLInputElement>('np')?.value.trim() || 'Projekt ' + (projekte.length + 1);
/** Projekt, dessen Löschen bestätigt werden muss */
let loeschen: string | null = null;

/** Die AGPL verlangt, dass Nutzer einer gehosteten Version an deren Quellcode kommen. */
const fuss = `<p class="note">Elektroplaner ${esc(__VERSION__)}, freie Software unter AGPL-3.0, ohne Gewähr. <a href="${esc(__QUELLCODE__)}">Quellcode</a> · <a href="lizenzen.txt">Fremde Lizenzen</a></p><p><button data-rueckmeldung>Rückmeldung geben</button></p>`;

function vorschau(alle: Wand[]) {
  // Bei mehreren Geschossen das mit den meisten Wänden; ältere Projekte haben noch keine Angabe
  const je = new Map<number | undefined, Wand[]>();
  for (const w of alle) je.set(w.g, [...(je.get(w.g) ?? []), w]);
  const walls = [...je.values()].sort((a, b) => b.length - a.length)[0] ?? [];
  const p = walls.flatMap((w) => [w.a, w.b]);
  if (!p.length) return '<svg viewBox="0 0 10 5"></svg>';
  const x = p.map((q) => +q[0]), y = p.map((q) => +q[1]), a = Math.min(...x) - 0.3, b = Math.min(...y) - 0.3;
  return `<svg viewBox="${a} ${b} ${Math.max(...x) - a + 0.3} ${Math.max(...y) - b + 0.3}" aria-hidden="true"><path d="${walls.map((w) => `M${+w.a[0]} ${+w.a[1]}L${+w.b[0]} ${+w.b[1]}`).join('')}" stroke="var(--ink)" stroke-width=".16" stroke-linecap="square"/></svg>`;
}

async function anlegen(name: string, S: Projekt, step: Schritt = 'rooms') {
  S.name = name;
  const id = await z.ablage.anlegen(S, step);
  if (z.ablage.art === 'server') await zugangHolen(id);
  zeigen(id, S, step);
}

const gemeldet = (kopien: string[]) => { if (kopien.length) toast(`Jemand anderes hat inzwischen geändert. Ihr Stand ist gesichert als: ${kopien.join(', ')}`, 9000); };
/** Überträgt nach einer Unterbrechung alles Offene und frischt die Übersicht auf */
async function abgleichen() {
  if (z.ablage.art !== 'server') return;
  const r = await nachholen();
  if (r.fertig && !z.P) {
    // Eine andere offene Seite wie Konto oder Produktlager bleibt stehen
    if ($('home').querySelector('[data-h=lager]')) await startseite();
    toast(`${r.fertig} ${r.fertig === 1 ? 'Projekt' : 'Projekte'} von diesem Gerät übertragen.`);
  }
  gemeldet(r.kopien);
}

async function oeffnen(id: string) {
  if (z.ablage.art === 'server' && (await projektHolen(id))?.offen) {
    const r = await nachholen(id);
    gemeldet(r.kopien);
    id = r.umgezogen ?? id;
  }
  // Erst die Sperre, dann laden: danach kann niemand sonst den geladenen Stand ändern
  if (z.ablage.art === 'server') await zugangHolen(id);
  const { S, step } = await z.ablage.laden(id);
  await vorlagenHolen(id, S);
  zeigen(id, S, step);
}

function zeigen(id: string, S: Projekt, step: Schritt) {
  z.P = { id };
  z.S = S;
  z.blick = 'alles';
  z.g = z.v = 0;
  z.ganz = false;
  z.step = step;
  z.undo = [];
  z.redo = [];
  // Ohne die eigenen Vorlagen lässt sich weiterarbeiten, deshalb nicht darauf warten
  z.eigene = [];
  z.ablage.geraeteVorlagen().then((l) => { if (z.P?.id === id) { z.eigene = l; if (l.length) zeichnen(); } }, () => {});
  $('home').hidden = true;
  $('app').inert = false;
  berechnen();
  schrittWaehlen(schritte().includes(step) ? step : 'rooms');
  einpassen();
  ansichtAusrichten();
}

/** Einstieg über den Demo-Link: fertig verdrahtetes Beispiel, ohne vorher einen Namen einzugeben */
export async function demoOeffnen() {
  nameSetzen('Demo');
  const vorhanden = (await z.ablage.liste())[0];
  if (vorhanden) return oeffnen(vorhanden.id);
  const S = beispielProjekt();
  neuVerlegen(S, kreisgrenzen(z.regeln));
  await anlegen('Beispielwohnung', S, 'check');
}

function nameSetzen(name: string) {
  if (!db.users.includes(name)) db.users.push(name);
  db.user = name;
  dbSpeichern();
  z.konto = { name };
}

export async function startseite({ lokal = false, wechseln = false } = {}) {
  // Erst sichern, dann schließen: sonst gingen die letzten Änderungen verloren
  if (z.P && !(await z.ablage.loslassen())) return toast('Die letzten Änderungen sind noch nicht gespeichert. Bitte kurz warten und noch einmal versuchen.', 5000);
  if (lokal) z.ablage = browserAblage;
  else if (z.konto?.email) z.ablage = serverAblage;
  void regelnLaden();
  zugangEnde();
  protokolleVergessen();
  z.P = null;
  z.S = leeresProjekt();
  z.sel = z.from = null;
  $('app').inert = true;
  const server = z.ablage.art === 'server', h = $('home');
  if (!server && db.user && !wechseln) z.konto = { name: db.user };
  if (!server && (!db.user || wechseln)) {
    h.hidden = false;
    projekte = [];
    h.innerHTML = `<div class="top b"><div class="in"><h1>Elektroplaner</h1><p>Vom Grundriss zur fertigen Leitungsplanung, Schritt für Schritt.</p><form id="who"><input id="un" maxlength="40" placeholder="Ihr Name" aria-label="Ihr Name" autocomplete="name"><button class="go">Los geht’s</button></form>${db.users.map((u, i) => `<button data-u="${i}">${esc(u)}</button> `).join('')}</div></div><div class="b"><div class="in"><p class="note">Der Name ordnet nur Ihre Projekte in diesem Browser.</p>${hatServer() ? '<p><button data-h="anmelden">Zur Anmeldung</button></p>' : ''}${fuss}${rechtliches()}</div></div>`;
    return;
  }
  const vorher = gezeigt.nr;
  try { projekte = await z.ablage.liste(); } catch (e) {
    if (e instanceof ServerFehler && e.status === 401) { z.konto = null; return anmeldeSeite(); }
    projekte = [];
    toast((e as Error).message, 7000);
  }
  if (z.P || gezeigt.nr !== vorher) return; // inzwischen wurde ein Projekt oder eine andere Seite geöffnet
  h.hidden = false; // erst jetzt, sonst wäre kurz die alte Liste zu sehen
  const inSechzigTagen = new Date(Date.now() + 60 * 86400_000).toISOString().slice(0, 10), archiv = projekte.filter((p) => p.archiviert), laufend = projekte.filter((p) => !p.archiviert);
  const karte = (p: ProjektInfo) => `<div><button class="open" data-o="${esc(p.id)}">${vorschau(p.walls)}<b>${esc(p.name)}</b><small>${p.besitzer ? `von ${esc(p.besitzer)}, ` : ''}${p.raeume} ${p.raeume === 1 ? 'Raum' : 'Räume'}, geändert am ${new Date(p.t).toLocaleDateString('de-DE')}${p.nurAnsehen ? ', nur ansehen' : p.geteilt && !p.besitzer ? ', geteilt' : ''}</small>${p.naechste && p.naechste < inSechzigTagen ? `<small class="warn">Nächste Prüfung ${p.naechste.split('-').reverse().join('.')}</small>` : ''}${p.unterwegs ? '<small class="warn">Änderungen nur auf diesem Gerät</small>' : ''}${p.bearbeiter ? `<small class="warn">${esc(p.bearbeiter)} bearbeitet gerade</small>` : ''}</button><button class="rm" data-sichern="${esc(p.id)}">Als Datei sichern</button>${server && !p.loeschbar ? '' : `<button class="rm" data-x="${esc(p.id)}">${loeschen === p.id ? '<span class="warn">Wirklich endgültig löschen?</span>' : 'Löschen'}</button>${server && !p.id.startsWith('neu-') ? `<button class="rm" data-archiv="${esc(p.id)}" data-an="${p.archiviert ? '' : 1}">${p.archiviert ? 'Zurückholen' : 'Archivieren'}</button>` : ''}`}</div>`;
  const knoepfe = server
    ? `${z.konto!.rolle === 'admin' ? '<button data-k="firma">Nutzer verwalten</button> ' : ''}${z.konto!.rolle !== 'mitarbeiter' || z.konto!.pruefer ? '<button data-k="grenzwerte">Grenzwerte</button> ' : ''}<button data-h="lager">Produktlager</button> <button data-k="konto">Konto</button> <button data-k="abmelden">Abmelden</button>`
    : `<button data-h="grenzwerte">Grenzwerte</button> <button data-h="lager">Produktlager</button> <button data-h="user">Nutzer wechseln</button>${hatServer() ? ' <button data-h="anmelden">Anmelden</button>' : ''}`;
  const n = server ? nurLokal().length : 0;
  h.innerHTML = `<div class="top b"><div class="in"><h1>Hallo, ${esc(z.konto!.name)}</h1><p>${projekte.length ? 'Projekt öffnen oder ein neues beginnen.' : 'Womit möchten Sie beginnen?'}</p>${knoepfe}</div></div><div class="b"><div class="in">
  ${server && netz.ohne ? '<p class="platz"><b>Keine Verbindung zum Server.</b> Sie sehen die Projekte, die auf diesem Gerät liegen. Änderungen werden übertragen, sobald die Verbindung wieder da ist. <button data-h="verbinden">Erneut verbinden</button></p>' : ''}
  ${server ? fristHinweis() : ''}
  ${n ? `<p class="platz"><b>${n} ${n === 1 ? 'Projekt liegt' : 'Projekte liegen'} nur in diesem Browser.</b> <button data-h="uebernehmen">Auf den Server übernehmen</button></p>` : ''}
  ${laufend.length ? `<h2>${server && z.konto!.rolle === 'admin' ? `Projekte von ${esc(z.konto!.firma)}` : server ? 'Projekte' : 'Ihre Projekte'}</h2><div id="list" style="padding-bottom:0">${laufend.map(karte).join('')}</div>` : ''}${archiv.length ? `<details class="archiv"><summary>Archiv, ${archiv.length} ${archiv.length === 1 ? 'Projekt' : 'Projekte'}</summary><div class="liste">${archiv.map(karte).join('')}</div></details>` : ''}
  ${z.konto?.frist?.nurLesen && server ? '' : `<h2>Neues Projekt</h2><label>Projektname<input id="np" maxlength="60" placeholder="zum Beispiel Musterstraße 5"></label><div class="new">
  <button data-h="draw"><svg viewBox="0 0 76 76" aria-hidden="true"><path d="M8 12h60v52H8zM42 12v20M42 46v18M42 38h26"/></svg><span><b>Räume selbst anlegen</b><small>Maße eingeben und Räume aneinanderbauen</small></span></button>
  <button data-h="file"><svg viewBox="0 0 76 76" aria-hidden="true"><path d="M16 6h30l14 14v50H16zM46 6v14h14M38 30v26M27 46l11 11 11-11"/></svg><span><b>Vorhandenen Plan importieren</b><small>IFC-Gebäudemodell oder DXF, sonst PDF oder Bild</small></span></button></div>
  <p><button data-h="demo">Beispielwohnung öffnen</button> <button data-h="projektdatei">Projektdatei öffnen</button></p>`}${server ? '' : '<p class="note">Projekte liegen nur in diesem Browser. Wer dessen Daten löscht, löscht auch die Projekte. Sichern Sie wichtige Projekte als Datei.</p>'}${installation()}${fuss}${rechtliches()}</div></div>`;
  if (server && !netz.ohne && projekte.some((p) => p.unterwegs)) void abgleichen().catch(() => {});
}

/** Ein Gebäudemodell füllt ein leeres Projekt, sonst entsteht ein neues: Vorhandenes wird nie überschrieben. */
async function ifcUebernehmen(f: File) {
  toast('Gebäudemodell wird gelesen, das kann etwas dauern …', 600000);
  const war = z.P, r = await ifcDateiLesen(f), { S } = r;
  // Das Lesen dauert: Inzwischen kann das Projekt gewechselt oder von jemand anderem übernommen sein
  if (z.P?.id !== war?.id || (war && z.nurLesen)) throw new ImportFehler('Das Projekt wurde inzwischen gewechselt oder ist nur noch zum Ansehen offen. Bitte das Modell noch einmal wählen.');
  const leer = !z.S.walls.length && !z.S.devs.length && !z.S.labels.length && z.S.geschosse.every((g) => !g.bg);
  const name = $<HTMLInputElement>('np')?.value.trim() || f.name.replace(/\.ifc$/i, '').slice(0, 60) || S.name;
  if (war && !(await z.ablage.sichern())) throw new ImportFehler('Die letzten Änderungen sind noch nicht gespeichert. Bitte kurz warten und noch einmal versuchen.');
  const neues = !!war && !leer;
  if (!war || neues) {
    if (neues) zugangEnde();
    await anlegen(name, S);
  } else aendern(() => { z.S = { ...S, name: z.S.name, waste: z.S.waste, ...(z.S.kunde ? { kunde: z.S.kunde } : {}), ...(z.S.adresse ? { adresse: z.S.adresse } : {}), ...(z.S.anschluss ? { anschluss: z.S.anschluss } : {}), ...(z.S.art ? { art: z.S.art } : {}), ...(z.S.aufnahme ? { aufnahme: true as const } : {}) }; z.g = 0; });
  // Erst speichern, dann eintragen: Eine Vorlage ohne Datei bliebe leer
  const id = z.P!.id, eintraege: [number, Vorlage][] = [];
  for (const [i, v] of r.vorlagen.entries()) {
    const datei = `f${Date.now()}-${i}`;
    vorlagen[datei] = { layers: v.ebenen };
    await z.ablage.vorlageSpeichern(id, datei, vorlagen[datei]);
    eintraege.push([v.g, { ...v.vorlage, id: datei }]);
  }
  if (z.P?.id !== id) return toastWeg();
  // Gehört zum Import, deshalb kein eigener Schritt beim Rückgängigmachen
  for (const [g, bg] of eintraege) z.S.geschosse.find((x) => x.id === g)!.bg = bg;
  speichern();
  toastWeg();
  schrittWaehlen('rooms');
  einpassen();
  ansichtAusrichten();
  berichtZeigen(r, neues);
}

async function importieren(f: File) {
  if (z.P && z.nurLesen) return;
  try {
    if (/\.json$/i.test(f.name)) {
      if (z.P) throw new ImportFehler('Projektdateien öffnen Sie auf der Startseite. Sie werden immer ein eigenes Projekt.');
      return await oeffnen(await projektOeffnen(f));
    }
    if (istIfc(f)) return await ifcUebernehmen(f);
    toast('Plan wird gelesen …', 60000);
    const r = await dateiLesen(f);
    if (!z.P) await anlegen(neuerName(), leeresProjekt());
    const id = 'f' + Date.now();
    vorlagen[id] = r.datei;
    toastWeg();
    await z.ablage.vorlageSpeichern(z.P!.id, id, r.datei);
    aendern(() => { aktuell().bg = { ...r.vorlage, id }; });
    schrittWaehlen('import');
    einpassen();
  } catch (e) {
    const bekannt = e instanceof ImportFehler || e instanceof ServerFehler || e instanceof DatenFehler;
    if (!bekannt) console.error(e);
    toast(bekannt ? e.message : 'Diese Datei konnte nicht gelesen werden.', 7000);
  }
}

async function loeschenAntippen(id: string) {
  const y = $('home').scrollTop;
  if (loeschen === id) { loeschen = null; await z.ablage.loeschen(id); } else loeschen = id;
  await startseite({ lokal: z.ablage.art === 'browser' });
  $('home').scrollTop = y;
}

const ZURUECK = '<button data-h="zurueck">Zurück zu den Projekten</button>';
const AKTIONEN: Record<string, () => unknown> = {
  user: () => startseite({ lokal: true, wechseln: true }),
  anmelden: () => { z.konto = null; location.reload(); },
  verbinden: () => location.reload(),
  zurueck: () => startseite({ lokal: z.ablage.art === 'browser' }),
  grenzwerte: () => grenzwerteOeffnen(seite, ZURUECK, true),
  lager: () => lagerOeffnen(seite, ZURUECK),
  draw: () => anlegen(neuerName(), leeresProjekt()),
  demo: () => anlegen('Beispielwohnung', beispielProjekt(), 'devices'),
  file: () => $('file').click(),
  projektdatei: () => $('projektdatei').click(),
  async uebernehmen() {
    const { n, fehler } = await lokaleUebernehmen();
    await startseite();
    toast(fehler.length ? `${n} übernommen, nicht übernommen: ${fehler.join('; ')}` : `${n} ${n === 1 ? 'Projekt' : 'Projekte'} übernommen. Die Originale bleiben in diesem Browser.`, 7000);
  },
};

export function startseiteStarten() {
  const h = $('home'), datei = $<HTMLInputElement>('file');
  /** Doppelklicks sollen kein zweites Projekt anlegen */
  let beschaeftigt = false;
  const ausfuehren = async (f: () => unknown) => {
    if (beschaeftigt) return;
    beschaeftigt = true;
    try { await f(); } catch (e) { toast((e as Error).message, 5000); } finally { beschaeftigt = false; }
  };
  const alsNutzer = (name: string) => { nameSetzen(name); return startseite({ lokal: true }); };
  h.addEventListener('submit', (e) => {
    if ((e.target as Element).id !== 'who') return;
    e.preventDefault();
    const name = $<HTMLInputElement>('un').value.trim();
    if (name) void ausfuehren(() => alsNutzer(name)); else $('un').focus();
  });
  h.addEventListener('click', (e) => {
    const d = (e.target as Element).closest('button')?.dataset;
    if (d?.archiv) void ausfuehren(async () => { await ruf('POST', `projekte/${d.archiv}/archiv`, { archiviert: !!d.an }); await startseite(); });
    else if (d?.sichern) void ausfuehren(() => projektSichern(d.sichern!));
    else if (d?.x) void ausfuehren(() => loeschenAntippen(d.x!));
    else if (d?.u) void ausfuehren(() => alsNutzer(db.users[+d.u!]));
    else if (d?.o) void ausfuehren(() => oeffnen(d.o!));
    else if (d?.h) { if (['draw', 'demo', 'file', 'projektdatei'].includes(d.h)) speicherSchuetzen(); void ausfuehren(AKTIONEN[d.h]); }
  });
  h.addEventListener('dragover', (e) => e.preventDefault());
  h.addEventListener('drop', (e) => {
    e.preventDefault();
    const f = e.dataTransfer?.files[0];
    if (f && z.konto && $('np')) void ausfuehren(() => importieren(f));
  });
  for (const e of [datei, $<HTMLInputElement>('projektdatei')]) e.onchange = () => {
    const f = e.files?.[0];
    if (f) void ausfuehren(() => importieren(f));
    e.value = '';
  };
  addEventListener('online', () => void abgleichen().catch(() => {}));
  umzugSetzen(async (alt, neu, name, kopie) => {
    if (z.P?.id !== alt) return;
    z.P = { id: neu };
    await zugangHolen(neu).catch(() => {});
    z.S.name = name;
    $<HTMLInputElement>('pname').value = name;
    if (kopie) toast('Das Projekt wurde inzwischen übernommen, geändert oder gelöscht. Ihr Stand ist als Kopie gesichert, dort arbeiten Sie jetzt weiter.', 9000);
    // Falls der Browser keine Kopie auf dem Gerät zulässt
    for (const d of dateienVon(z.S)) if (vorlagen[d]) await z.ablage.vorlageSpeichern(neu, d, vorlagen[d]).catch(() => {});
  });
}
