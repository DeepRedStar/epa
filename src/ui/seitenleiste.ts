/** Rechte Leiste: Auswahl bearbeiten und Inhalt des aktuellen Schritts. */
import { uebergabeFelder, uebergabeEingabe, zeichnungFelder } from './uebergabe';
import { katalogWaehlen, lagerEingabe, produktFelder } from './lager';
import { steckdosenFelder, wandartEingabe, wandartKlick, wandFelder, wegFelder } from './wandart';
import { verlegeartVon } from '../rechnen/pruefung';
import { baustellenEingabe, baustellenKlick } from './baustelle';
import { hoechste, passt, hoeheVon, hoeheSetzen, HOEHEN, TIEFSTE, type Hoehenart } from '../modell/hoehen';
import { SELEKTIV_HINWEIS, selektivitaet } from '../rechnen/selektivitaet';
import { kreisgrenzen } from '../rechnen/regeln';
import { angebotEingabe, angebotFelder, angebotKlappe, angebotKlick } from './angebot';
import { regelText } from '../rechnen/regeln';
import { mappeAusgeben, mappeLaden, mappeZusammenstellen } from './mappe';
import { einheitEingabe, einheitenFelder, einheitKlick, einheitWahl } from './einheiten';
import { leiterText } from '../rechnen/verteiler';
import { ausstattungFelder, schutzEingabe, schutzFelderAnlage, schutzKlick, schutzZeile } from './schutz';
import { brandFeld, durchfuehrungListe, kabelEingabe, kabelKlick, kabelLeiste, kabelToggle, kanalFelder, kanalTitel, nummerFeld, steigKanal } from './kabel';
import { netzEingabe, netzFelder, netzKlick, netzleitungFelder, netzLeitungsliste, netzPruefliste, netzTitel, netzWahl, nutzungFeld } from './netz';
import type { Aussenleiter, Geraet, Kennlinie, KreisVorgaben, Leitung, Verlegeart, WandGeraet } from '../modell/typen';
import { geschoss, geschossAnlegen, geschossLoeschen, geschossVon, steigAnschluss, type Uebernahme } from '../modell/geschosse';
import { keinWegText, type Stromkreis } from '../modell/leitungswege';
import { abstand, dicke, flaeche, laenge, richtung, WANDDICKE } from '../modell/geometrie';
import { dosenHoehe } from '../modell/anschliessen';
import { entfernen, mitBestand, neuVerlegen, offeneVerbinden } from '../modell/bestand';
import { artFelder, befundeAn, befundListe, bestandEingabe, bestandKlick, bestandLeiste, statusFeld } from './bestand';
import { einsaetze, finden, geraet, geraetName, GERAETE, hatFlaeche, naechsteWand, neueId, raumAnlegen, strecken, verteiler, wandAnlegen } from '../modell/projekt';
import type { GeraetTyp } from '../modell/typen';
import { waendeErkennen } from '../import/waende';
import type { Linie } from '../import/dxf';
import { gleichStandard, STANDARD, type KreisPruefung } from '../rechnen/pruefung';
import { motorVon } from '../modell/grossgeraete';
import { KENNLINIEN } from '../rechnen/motor';
import { aufschrift } from '../rechnen/verteiler';
import { raumlasten } from '../rechnen/raumlast';
import { wandRand } from '../modell/raumarten';
import { einbauFeld, einbauName, raumartFeld, schutzFelder, trasseFelder, umgebungEingabe, umgebungListe } from './umgebung';
import { VERLEGEARTEN } from '../rechnen/regeln';
import { schlimmste, type Meldung } from '../rechnen/stromkreis';
import { geschossListe } from './geschossliste';
import { $, esc, euro, farbe, kurz, meter, toast, zahl, STUFEN } from './hilfen';
import { ansichtAusrichten } from './ansicht3d';
import { einpassen, vorlageZeichnen } from './plan';
import { gruppenListe, schaltEingabe, schaltKlick, schaltungenAmGeraet, schaltungFelder } from './schaltleiste';
import { grossEingabe, grossFelder, grossKlick, katalogAuswahl } from './grossfelder';
import { startseite } from './startseite';
import { anmeldeEingabe, anmeldeFelder, anmeldeKlick, energieEingabe, hatEnergie, lastmanagementFeld } from './energie';
import { hatKnx, knxFelder } from './knx';
import { auswahlDruck, drucken, hatLageplan, preisFelder } from './unterlagen';
import { anschlussEingabe, anschlussFelder, anschlussKlick, HAK } from './anschluss';
import { automatik, gewaehlterKreis, halter, kreisName, leiterSetzen, verschieben, verteilerWaehlen } from './verteilerplan';
import { PROTOKOLL_LESEN, protokollEingabe, protokollFelder, protokollKlick } from './protokolle';
import { auswaehlen, FERTIG, geschossWaehlen, offeneGeraete, SCHRITTE, schritte, schrittWaehlen, werkzeugWaehlen } from './werkzeuge';
import { aendern, aktuell, regelstandMerken, sicht, vorlagen, z, zeichnen, type Schritt } from './zustand';

/* Bausteine */

const feld = (k: string, titel: string, wert: number | undefined, min = 0, max = 20, schritt = 0.01, leer = '') =>
  `<label>${titel}<input id="f-${k}" data-f="${k}" type="number" inputmode="decimal" min="${min}" max="${max}" step="${schritt}" value="${wert == null ? '' : +wert.toFixed(3)}" placeholder="${esc(leer)}"></label>`;
const auswahl = (k: string, titel: string, werte: [string | number, string][], wert: string | number | undefined) =>
  `<label>${titel}<select id="f-${k}" data-f="${k}">${werte.map(([w, t]) => `<option value="${esc(w)}"${String(w) === String(wert ?? '') ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
const textfeld = (v: string) => `<label>Bezeichnung<input id="f-name" data-f="name" maxlength="40" list="names" value="${esc(v)}"></label>`;
const zwei = (...x: string[]) => `<div class="two">${x.join('')}</div>`;
const notiz = (t: string) => `<p class="note">${t}</p>`;

const meldungen = (ms: Meldung[]) => ms.map((m) => `<div class="stufe ${m.stufe}"><span>${esc(m.text.replace(/(\d) (?=[%A°])/g, '$1\u00a0'))}</span></div>`).join('');

/** Welche Regeldatei gilt, und ob sie seit der Planung gewechselt hat */
function regelHinweis() {
  const r = z.regeln, a = z.S.regelstand;
  if (!r) return '';
  const tag = (d: string) => d.split('-').reverse().join('.');
  return `<p class="note">Regeldatei: ${esc(regelText(r))}</p>` + (a && a.summe !== z.regelSumme
    ? `<div class="platz"><p><b>Andere Regeldatei.</b> Geplant wurde mit der Fassung vom ${tag(a.stand)}, jetzt gilt ${r.stand && !r.platzhalter ? `die vom ${tag(r.stand)}` : 'eine ohne Freigabe'}. Alle Ergebnisse sind neu gerechnet. Bitte ansehen.</p>${r.platzhalter || !r.stand ? '' : '<button class="wide" data-act="regelstand">Ergebnisse angesehen, neue Fassung übernehmen</button>'}</div>` : '');
}
const platzhalter = () => z.regelFehler
  ? `<p class="platz"><b>Keine Berechnung:</b> ${esc(z.regelFehler)}</p>`
  : z.regeln?.richtwerte ? `<p class="platz"><b>Richtwerte.</b> Sie sind nicht in jedem Fall VDE-konform. Für eine genaue Berechnung bitte prüfen und anpassen.${z.nochErfunden ? ` ${z.nochErfunden} Angaben sind noch erfundene Platzhalter.` : ''}</p>`
  : z.regeln?.platzhalter ? '<p class="platz"><b>Platzhalterwerte.</b> Die Grenzwerte sind erfunden, die Ergebnisse gelten nicht für echte Anlagen.</p>' : '';

/* Auswahl */

function geraetFelder(d: Geraet) {
  let h = '';
  const motor = motorVon(d);
  if (d.t === 'big') h += katalogAuswahl();
  h += textfeld(geraetName(d));
  if (d.t === 'dose') h += feld('s', 'Ab Wandanfang in m', d.s) + notiz('Sitzt 30 cm unter der Decke.');
  else if (d.t !== 'lamp') h += zwei(feld('h', 'Höhe in m', d.h, 0.05, geschoss(z.S, geschossVon(z.S, d))!.H - 0.1), feld('s', 'Ab Wandanfang in m', d.s)) + (d.t === 'socket' || d.t === 'switch' ? hoehenKnoepfe(d) : '') + (d.t === 'socket' ? auswahl('fach', 'Im Rahmen', [1, 2, 3, 4, 5].map((n) => [n, n === 1 ? 'Eine Steckdose' : `${n} Steckdosen nebeneinander`]), einsaetze(d)) + steckdosenFelder(d) : '');
  if (d.t === 'socket' || d.t === 'lamp' || d.t === 'big') {
    const annahme = z.regeln?.annahmeLeistung[d.t];
    h += '<h3>Anschluss</h3>' + zwei(
      feld('p', motor ? 'Leistung an der Welle in W' : 'Leistung in W', d.p, 1, 100000, 1, annahme ? `Annahme ${annahme}` : ''),
      auswahl('ph', 'Phasen', [[1, 'Einphasig'], ...(d.t === 'big' && !motor && !d.antrieb ? [[2, 'Zweiphasig'] as [number, string]] : []), [3, 'Dreiphasig']], d.ph ?? 1),
    ) + feld('cos', 'Leistungsfaktor cos φ', motor ? d.cos : d.cos ?? 1, 0.1, 1);
    if (d.t === 'big') h += grossFelder(d) + meldungen(z.pruefung?.geraete.get(d.id) ?? []);
  }
  if (d.t !== 'dose') h += schutzFelder(d, meldungen);
  h += schaltungenAmGeraet(d) + einheitWahl(d);
  if (d.t !== 'board') {
    const nr = z.kreise.vonGeraet.get(d.id);
    h += notiz(d.status === 'rueckbau' ? 'Wird zurückgebaut' : nr == null ? 'Noch nicht angeschlossen' : d.t === 'sub' ? `Versorgt über Zuleitung ${nr + 1}` : `Angeschlossen an Stromkreis ${nr + 1}`);
    if (d.t === 'sub' && nr != null) h += `<button class="wide" data-act="zuleitung">Zuleitung ansehen</button> `;
  }
  return h;
}

const LAGEN = Object.keys(HOEHEN) as Hoehenart[], STECK = LAGEN.filter((l) => l !== 'schalter');
/** Setzt eine Steckdose auf eine der beiden Höhen des Projekts */
const hoehenKnoepfe = (d: WandGeraet) => LAGEN.filter((l) => (l === 'schalter') === (d.t === 'switch')).filter((l) => Math.abs(hoeheVon(z.S, l) - d.h) > 0.005)
  .map((l) => `<button class="wide" data-act="hoehe_${l}">${HOEHEN[l].name}: ${meter(hoeheVon(z.S, l))}</button>`).join('');
function hoeheWaehlen(l: Hoehenart) {
  const t = finden(z.S, z.sel);
  if (t?.k !== 'devs' || (t.o.t !== 'socket' && t.o.t !== 'switch')) return;
  const d = t.o, h = hoeheVon(z.S, l);
  if (!passt(z.S, d, h)) return toast('In dieser Höhe ist hier ein Fenster, eine Tür oder die Decke.');
  aendern(() => { d.h = h; });
}
/** Höhen für das ganze Projekt */
function hoehenFelder() {
  const max = Math.max(...z.S.geschosse.map((g) => hoechste(z.S, g.id)));
  return '<h3>Höhe der Steckdosen</h3>' + zwei(...STECK.map((l) => feld('hoehe-' + l, (l === 'normal' ? 'Üblich' : 'Arbeitsfläche') + ' in m', hoeheVon(z.S, l), TIEFSTE, max)))
    + auswahl('steckdosenlage', 'Neue Steckdosen setzen', STECK.map((l) => [l, `${HOEHEN[l].name}, ${meter(hoeheVon(z.S, l))}`]), z.steckdosenlage)
    + feld('hoehe-schalter', 'Schalter, Höhe in m', hoeheVon(z.S, 'schalter'), TIEFSTE, max)
    + notiz('Geplante Geräte auf der bisherigen Höhe gehen mit. Einzelne antippen und dort ändern.');
}

/** Höchste gleichzeitige Leistung eines Raums, leer gilt die Summe der Geräte */
function raumMaxFeld(id: number, titel: string) {
  const l = z.regeln && raumlasten(z.E, z.regeln).get(id);
  return l ? `<label>${titel}<input id="f-max${id}" data-raum="${id}" type="number" inputmode="decimal" min="1" max="100000" step="1" value="${l.raum.max ?? ''}" placeholder="${l.summe ? `Vorschlag ${kurz(Math.round(l.summe))}` : 'noch keine Geräte'}"></label>` : '';
}
function raumListe() {
  const raeume = z.S.labels.filter(hatFlaeche), mehrere = z.S.geschosse.length > 1;
  if (!raeume.length || !z.regeln) return '';
  return `<details data-merk="raeume"${raumListeOffen ? ' open' : ''}><summary>Höchstlast je Raum</summary>` + notiz('So viel läuft in einem Raum im ungünstigsten Fall gleichzeitig. Ohne Eintrag zählen alle Geräte zusammen. Daraus ergeben sich Sicherungen und Zuleitungen.')
    + raeume.map((l) => raumMaxFeld(l.id, `${esc(l.name)}${mehrere ? ', ' + esc(geschoss(z.S, l.g)!.name) : ''}, in W`)).join('') + '</details>';
}
/** Bleibt beim Neuzeichnen nach einer Eingabe offen */
let raumListeOffen = false;

const kreisTitel = (k: Stromkreis) => `${k.speist == null ? 'Stromkreis' : 'Zuleitung'} ${k.nr + 1}`;
function kreisFelder(k: KreisPruefung) {
  const { vorgaben: v, bedingungen: b } = k, r = z.regeln!;
  return `<h3>${kreisTitel(k.kreis)}: Vorgaben</h3>` + zwei(
    auswahl('kA', 'Querschnitt', [['', `Auto (${kurz(k.A)} mm²)`], ...r.querschnitte.map((q): [number, string] => [q, kurz(q) + ' mm²'])], v.A),
    auswahl('kIn', 'Sicherung', [['', `Auto (${kurz(k.In)} A)`], ...r.nennstroeme.map((n): [number, string] => [n, n + ' A'])], v.In),
  ) + auswahl('kverlegeart', 'Verlegeart', [['', `Auto nach Bauform der Wände (${verlegeartVon(z.E, k.kreis, z.wege)})`], ...VERLEGEARTEN.map((x): [string, string] => [x, `${x}: ${r.strombelastbarkeit[x].name}`])], v.verlegeart) + zwei(
    feld('ktemp', 'Umgebung in °C', b.temp, 1, 90, 1),
    feld('khaeufung', 'Gehäufte Kreise', v.haeufung, 1, 50, 1, `aus Plan: ${k.haeufungPlan}`),
  ) + feld('kgleich', 'Gleichzeitigkeit (1 = alles zugleich an)', b.gleich, 0.05, 1)
    + (k.kreis.speist == null ? `<label class="chk"><input type="checkbox" id="f-afdd"${v.afdd ? ' checked' : ''}>Mit Brandschutzschalter</label>` + auswahl('kkennlinie', 'Kennlinie der Sicherung', [['', k.kennlinie && !v.kennlinie ? `Auto (${k.kennlinie})` : 'Auto, bei Motoren nach Anlaufstrom'], ...KENNLINIEN.map((x): [string, string] => [x, x])], v.kennlinie) : '');
}

/** Einbauort des gewählten Stromkreises im Verteiler */
function einbauFelder() {
  const k = gewaehlterKreis(), e = z.verteiler;
  if (!k || !e) return '';
  const i = e.gruppen.findIndex((g) => g.kreise.includes(k));
  return notiz(esc(kreisName(k))) + zwei(
    auswahl('vfi', 'Schutz durch', [...e.gruppen.flatMap((g, j): [string, string][] => (g.fi ? [[String(j), `FI ${j + 1}`]] : [])), ['ohne', 'Ohne FI']], e.gruppen[i].fi ? String(i) : 'ohne'),
    k.dreiphasig ? auswahl('', 'Außenleiter', [['', 'L1, L2, L3']], '') : auswahl('vleiter', 'Außenleiter', ([1, 2, 3] as const).map((L): [number, string] => [L, leiterText(k, L)]), e.leiter[k.id]),
  );
}

function leitungFelder(c: Leitung) {
  const weg = z.wege.get(c.id), t = z.pruefung?.leitungen.get(c.id), k = z.pruefung?.kreise[z.kreise.vonLeitung.get(c.id) ?? -1];
  let h = notiz(`${esc(geraetName(geraet(z.S, c.a)!))} bis ${esc(geraetName(geraet(z.S, c.b)!))}`);
  h += weg ? `<p class="big">${meter(weg.l)}</p>${notiz('Reine Weglänge ohne Zuschlag')}` : `<p class="warn">${keinWegText(z.S, c)}</p>`;
  h += platzhalter();
  if (t && k) {
    const adern = z.pruefung!.adern.get(c.id)!;
    h += `<h3>${STUFEN[t.stufe]}</h3>${meldungen(t.meldungen)}<dl class="werte"><dt>Leitung</dt><dd>${adern.verlegt.join(' + ')} × ${kurz(k.A)} mm²</dd><dt>Sicherung</dt><dd>${aufschrift(k)}</dd><dt>Strom in dieser Leitung</dt><dd>${zahl(t.strom, 1)} A</dd></dl>${notiz(`${adern.leiter.length} Adern nötig: ${adern.leiter.join(', ')}`)}${kreisFelder(k)}`;
  } else if (z.regeln) h += `<div class="stufe pruefen"><span>${c.status === 'rueckbau' || !geraet(z.E, c.a) || !geraet(z.E, c.b) ? 'Wird zurückgebaut und deshalb nicht berechnet.' : 'Noch nicht mit dem Verteiler verbunden, deshalb nicht berechnet.'}</span></div>`;
  return h;
}

function ausgewaehlt() {
  const t = finden(z.S, z.sel);
  if (!t) return '';
  if (z.step === 'verteiler') {
    // Hier wird nur eingebaut; die Leitung selbst löscht man im Schritt „Leitungen“
    const k = gewaehlterKreis();
    return k ? `<section><h2>${k.zuleitung ? 'Zuleitung' : 'Stromkreis'} ${k.nr + 1}</h2>${einbauFelder()}${meldungen(z.pruefung!.kreise[k.nr].meldungen)}${kreisFelder(z.pruefung!.kreise[k.nr])}</section>` : '';
  }
  let titel = '', h = '', raum = false;
  switch (t.k) {
    case 'walls':
      titel = 'Wand';
      h = feld('len', 'Länge in m, Wandmitte zu Wandmitte', laenge(t.o), 0.3, 50) + notiz('Alles dahinter rückt mit.') + wandFelder(t.o) + brandFeld(t.o.brand);
      break;
    case 'opens':
      titel = t.o.t === 'door' ? 'Tür' : 'Fenster';
      h = zwei(feld('l', 'Breite in m', t.o.l, 0.5, 5), feld('s', 'Mitte ab Wandanfang', t.o.s));
      break;
    case 'labels': {
      const r = t.o.r;
      raum = !!r;
      titel = t.o.name;
      h = textfeld(t.o.name) + (hatFlaeche(t.o) ? raumartFeld(t.o.art) + nutzungFeld(t.o) : '');
      if (t.o.p) h += notiz(`Fläche ${zahl(Math.abs(flaeche(t.o.p)), 1)} m², aus dem Gebäudemodell`) + raumMaxFeld(t.o.id, 'Höchstlast in W, alles was gleichzeitig läuft');
      if (r) h += zwei(feld('rw', 'Breite innen in m', r[2] - r[0] - wandRand(t.o), 0.5, 50), feld('rh', 'Tiefe innen in m', r[3] - r[1] - wandRand(t.o), 0.5, 50))
        + raumMaxFeld(t.o.id, 'Höchstlast in W, alles was gleichzeitig läuft')
        + (z.step === 'rooms' && t.o.art !== 'aussen' ? notiz('Nächsten Raum anbauen: im Plan auf ein Plus tippen.') : '');
      break;
    }
    case 'steig': {
      const nicht = z.S.geschosse.filter((g) => !steigAnschluss(z.S, t.o, g.id));
      titel = 'Steigpunkt';
      h = notiz('Hier laufen Leitungen senkrecht durch die Decken.')
        + (nicht.length ? `<p class="warn">Nicht erreicht: ${esc(nicht.map((g) => g.name).join(', '))}. Dort steht an dieser Stelle keine Wand, oder sie hat hier eine Tür oder ein Fenster.</p>` : '<p><b>Erreicht alle Geschosse.</b></p>') + steigKanal(t.o.id);
      break;
    }
    case 'einbauten': titel = einbauName(t.o); h = einbauFeld(t.o); break;
    case 'trassen': titel = 'Erdtrasse'; h = trasseFelder(t.o, meldungen); break;
    case 'devs': titel = geraetName(t.o); h = geraetFelder(t.o); break;
    case 'netz': titel = netzTitel(t.o.id); h = netzFelder(t.o, meldungen); break;
    case 'netzleitungen': titel = netzTitel(t.o.id); h = nummerFeld(t.o) + netzleitungFelder(t.o, meldungen); break;
    case 'cables': titel = 'Leitung'; h = nummerFeld(t.o) + (z.step === 'cables' && !z.nurLesen ? wegFelder(t.o) : '') + leitungFelder(t.o); break;
    case 'kanaele': titel = kanalTitel(t.o); h = kanalFelder(t.o, meldungen); break;
  }
  const st = t.k === 'devs' || t.k === 'cables' || t.k === 'netz' || t.k === 'netzleitungen' ? t.o.status : undefined, zurueck = !z.S.aufnahme && (st === 'bestand' || st === 'aendern');
  return `<section><h2>${esc(titel)}</h2>${statusFeld(t.o.id)}${h}${t.k === 'devs' || t.k === 'cables' || t.k === 'labels' || t.k === 'netz' || t.k === 'netzleitungen' ? befundeAn(t.o.id) : ''}<button id="del">${raum ? 'Raum löschen' : zurueck ? 'Zurückbauen' : 'Löschen'}</button></section>`;
}

/* Schritte */

function geschossFelder() {
  const S = z.S, a = aktuell(), mehrere = S.geschosse.length > 1;
  const liste = [...S.geschosse].reverse().map((g) => `<button class="row" data-gs="${g.id}" aria-current="${g === a}">${esc(g.name)}<b>${meter(g.H)}</b></button>`).join('');
  return `<h3>${mehrere ? 'Geschosse' : 'Geschoss'}</h3>${mehrere ? liste : ''}<div style="margin-top:12px"><label>Name des Geschosses<input id="f-gname" data-f="gname" maxlength="40" value="${esc(a.name)}"></label>`
    + zwei(feld('H', 'Raumhöhe in m', a.H, 2, 6), feld('decke', 'Decke darüber in m', a.decke, 0, 1)) + '</div>'
    + `<details><summary>Geschoss hinzufügen</summary>${auswahl('', 'Lage', [['oben', `Über ${a.name}`], ['unten', `Unter ${a.name}`]], 'oben').replace('id="f-"', 'id="n-lage"')}`
    + auswahl('', `Aus ${esc(a.name)} übernehmen`, [['aussen', 'Nur Außenwände'], ['alles', 'Alle Wände und Räume'], ['leer', 'Nichts, leer beginnen']], sicht().walls.length ? 'aussen' : 'leer').replace('id="f-"', 'id="n-was"')
    + '<button class="go wide" data-act="geschoss">Geschoss anlegen</button></details>'
    + (mehrere ? `<button class="wide" data-act="geschossWeg">${esc(a.name)} löschen</button>` : '');
}
/** Hinweise zu Steigpunkten beim Leitungziehen */
const steigHinweis = () => (z.S.geschosse.length < 2 || !verteiler(z.E) ? ''
  : z.S.steig.length ? notiz(`${z.S.steig.length} ${z.S.steig.length === 1 ? 'Steigpunkt' : 'Steigpunkte'} gesetzt, Leitungen nehmen den kürzesten Weg.`)
    : notiz('In andere Geschosse führt die App über den gestrichelten Vorschlag am Verteiler. Mit dem Werkzeug „Steigpunkt“ legen Sie die Stelle selbst fest.'));

const selektivListe = () => (z.pruefung && z.regeln ? '<h3>Selektivität</h3>' + meldungen(selektivitaet(z.S, z.pruefung, z.regeln)) + notiz(SELEKTIV_HINWEIS) + produktFelder(meldungen) : '');

/** Wo geklemmt wird, gilt für das ganze Projekt */
const klemmFelder = () => auswahl('klemmen', 'Geklemmt wird in', [['', 'tiefen Gerätedosen hinter Schalter und Steckdose'], ['abzweig', 'Abzweigdosen unter der Decke']], z.S.klemmen)
  + auswahl('kreisart', 'Stromkreise', [['', 'Steckdosen je Raum, Licht je Geschoss'], ['raum', 'Steckdosen und Licht je Raum zusammen']], z.S.kreisart)
  + `<label class="chk"><input type="checkbox" id="f-nSchalter" data-f="nSchalter"${z.S.nSchalter ? ' checked' : ''}>Neutralleiter in jede Schalterdose</label>`
  + (z.S.cables.length ? '<button class="wide" data-act="neuVerlegen">Alle Leitungen neu verlegen</button>' : '');

function stromkreise() {
  const f = 1 + z.S.waste / 100, summe = (ids: number[]) => ids.reduce((a, id) => a + (z.wege.get(id)?.l ?? 0), 0) * f;
  return `<p class="big">${meter(summe(z.E.cables.map((c) => c.id)), 1)}</p>${notiz(`Leitung gesamt inklusive ${kurz(z.S.waste)} % Zuschlag`)}` + z.kreise.liste.map((k, i, alle) => {
    // Nach Verteilern gegliedert, sobald es mehr als einen gibt
    const kopf = alle.some((x) => x.speist != null) && k.verteiler !== alle[i - 1]?.verteiler ? `<h3>${esc(geraetName(geraet(z.S, k.verteiler)!))}</h3>` : '';
    const n = k.abschnitte.filter((a) => geraet(z.S, a.nach)!.t !== 'dose').length, p = z.pruefung?.kreise[k.nr];
    const technik = p ? `<small>${kurz(p.A)} mm², ${aufschrift(p)}, Spannungsfall ${zahl(p.duMax, 1)} %</small><div class="stufe ${p.stufe}"><span>${STUFEN[p.stufe]}</span></div>` : '';
    return `${kopf}<button class="row" data-sel="${k.wurzel}"><i style="background:${farbe(k.nr, '')}"></i><span>${kreisTitel(k)}, ${k.speist == null ? `${n} ${n === 1 ? 'Gerät' : 'Geräte'}` : esc(geraetName(geraet(z.S, k.speist)!))}${technik}</span><b>${meter(summe(k.abschnitte.map((a) => a.leitung)), 1)}</b></button>`;
  }).join('');
}
const ort = (d: Geraet) => (z.S.geschosse.length > 1 ? `, ${esc(geschoss(z.S, geschossVon(z.S, d))!.name)}` : '');
function offeneListe() {
  const o = offeneGeraete();
  return o.length ? `<p class="warn">${o.length} ${o.length === 1 ? 'Gerät' : 'Geräte'} ohne Anschluss</p>` + o.map((d) => `<button class="row" data-sel="${d.id}">${esc(geraetName(d))}${ort(d)}<b>zeigen</b></button>`).join('') : '';
}
const vorlageSchalter = () => (aktuell().bg ? `<label class="chk"><input type="checkbox" id="f-bg"${aktuell().bg!.on ? ' checked' : ''}>Vorlage anzeigen</label>` : '');

const INHALT: Record<Schritt, () => string> = {
  import() {
    const b = aktuell().bg!, f = vorlagen[b.id];
    if (!f) return '<p>Die Vorlage ist nicht mehr gespeichert. Bitte die Datei noch einmal wählen.</p><button data-act="datei" class="wide">Datei wählen</button>';
    if (!('layers' in f)) {
      return '<p>Damit die Längen stimmen, braucht der Plan einen Maßstab. Tippen Sie im Plan auf beide Enden einer Strecke, die Sie kennen, zum Beispiel einer Außenwand.</p>'
        + (z.cal.length === 2
          ? '<label>Echte Länge dieser Strecke in m<input id="f-cal" type="number" inputmode="decimal" min=".1" max="200" step=".01"></label><button class="go" data-act="massstab">Maßstab übernehmen</button>'
          : `<p class="warn">${z.cal.length ? 'Jetzt das andere Ende antippen' : b.ok ? 'Maßstab ist gesetzt' : 'Erstes Ende antippen'}</p>`)
        + notiz('Danach zeichnen Sie die Räume auf der Vorlage nach.');
    }
    const ebenen = Object.keys(f.layers).sort((x, y) => +b.off.includes(x) - +b.off.includes(y));
    const einheiten: [number, string][] = [[0.001, 'Millimeter'], [0.01, 'Zentimeter'], [1, 'Meter'], [0.0254, 'Zoll']];
    return `<p>Der Plan ist <b>${meter(b.w * b.s, 1)} breit und ${meter(b.h * b.s, 1)} tief</b>. Stimmt das nicht, ändern Sie die Einheit.</p>`
      + `<label>Einheit der Zeichnung<select id="f-unit">${einheiten.map((u) => `<option value="${u[0]}"${u[0] === b.s ? ' selected' : ''}>${u[1]}</option>`).join('')}</select></label>`
      + '<p><b>Auf welchen Ebenen liegen die Wände?</b></p>'
      + ebenen.map((x, i) => `<label class="chk"><input type="checkbox" data-layer="${esc(x)}" id="ly${i}"${b.off.includes(x) ? '' : ' checked'}>${esc(x)}</label>`).join('')
      + '<button class="go" data-act="waende">Wände übernehmen</button>' + notiz('Türen und Wände werden aus den Linien geschätzt. Bitte danach im Plan prüfen.');
  },
  rooms() {
    const S = sicht(), { bg } = aktuell(), raeume = S.labels.some(hatFlaeche);
    return (S.walls.length
      ? `<p>${raeume ? 'Raum antippen, um ihn zu bearbeiten.' + (S.labels.some((l) => l.r) ? ' Mit dem Plus bauen Sie einen Nachbarraum an.' : '') : 'Kontrollieren Sie die Wände. Mit „Raumname“ beschriften Sie die Räume.'}</p>`
      : `<p>${bg ? 'Wählen Sie „Raum“ und ziehen Sie die Räume auf der Vorlage nach, oder beginnen Sie mit Maßen.' : 'Beginnen Sie mit einem Raum. Weitere bauen Sie danach mit einem Tipp an.'}</p><label>Bezeichnung<input id="n-name" list="names" maxlength="40" value="Wohnen"></label><div class="two"><label>Breite innen in m<input id="n-w" type="number" inputmode="decimal" min=".5" max="50" step=".01" value="4.5"></label><label>Tiefe innen in m<input id="n-h" type="number" inputmode="decimal" min=".5" max="50" step=".01" value="4"></label></div><button class="go" data-act="raum">Raum anlegen</button>`)
      + vorlageSchalter() + (bg ? '' : '<button class="wide" data-act="datei">Plan oder IFC-Modell importieren</button>')
      + artFelder() + geschossFelder();
  },
  openings: () => '<p>Tür oder Fenster wählen und auf die Wand tippen, im Plan oder in 3D. Zum Verschieben „Auswählen“ nehmen und ziehen.</p>'
    + notiz(`${z.S.opens.filter((o) => o.t === 'door').length} Türen, ${z.S.opens.filter((o) => o.t === 'window').length} Fenster gesetzt`) + vorlageSchalter(),
  devices: () => netzWahl() + bestandLeiste() + (verteiler(z.E)
    ? '<p>Jetzt Steckdosen, Schalter, Leuchten und Großgeräte setzen. Tippen Sie im Raum neben die Wand, an die das Gerät soll.</p>'
    : '<p class="warn">Zuerst den Verteiler setzen: neben die Wand tippen, an der er hängen soll.</p>')
    + (Object.keys(GERAETE) as GeraetTyp[]).map((t) => [GERAETE[t].name, z.E.devs.filter((d) => d.t === t).length] as const)
      .filter((x) => x[1]).map((x) => `<div class="row">${x[0]}<b>${x[1]}</b></div>`).join('')
    + (verteiler(z.E) ? hoehenFelder() : '')
    + (z.tool !== 'schalt' && z.S.devs.some((d) => d.t === 'switch') ? '<h3>Schaltungen</h3>' + gruppenListe() + meldungen(z.pruefung?.ohneSchaltung ?? []) + '<button class="wide" data-schalt="oeffnen">Schaltungen zusammenstellen</button>' : ''),
  cables() {
    const wie = `Die Leitung geht von Gerät zu Gerät weiter, ${z.S.kreisart ? 'Steckdosen und Licht eines Raums teilen sich' : 'die Steckdosen eines Raums und das Licht eines Geschosses teilen sich je'} einen Stromkreis. Großgeräte bekommen einen eigenen.`;
    return bestandLeiste() + '<p>Zwei Geräte nacheinander antippen, die App sucht den kürzesten Weg. Oder alles auf einmal verbinden:</p>'
    + (!verteiler(z.E) ? '<p class="warn">Es fehlt noch ein Verteiler (Schritt Geräte).</p>'
      : offeneGeraete().length ? '<button class="go" data-act="auto">Offene Geräte zum Verteiler führen</button>' + notiz(z.S.devs.some((d) => d.t === 'sub') ? `${wie} Es geht zum nächsten Verteiler im selben Geschoss, sonst zum Hauptverteiler.` : wie) : '')
    + steigHinweis() + klemmFelder() + platzhalter() + raumListe() + stromkreise() + offeneListe() + netzLeitungsliste() + kabelLeiste();
  },
  verteiler() {
    const e = z.verteiler;
    if (!e) return platzhalter();
    if (z.v === HAK) return '<h3 style="margin-top:0">Hausanschluss</h3>' + platzhalter() + anschlussFelder(meldungen) + lastmanagementFeld() + anmeldeFelder() + einheitenFelder(meldungen) + selektivListe() + schutzFelderAnlage(meldungen);
    const reihen = Array.from({ length: Math.max(6, e.reihen) }, (_, i): [number, string] => [i + 1, `${i + 1} ${i ? 'Reihen' : 'Reihe'}`]);
    const zu = e.zuleitung == null ? null : z.pruefung!.kreise[e.zuleitung];
    return (z.pruefung!.verteiler.length > 1 ? `<h3 style="margin-top:0">${esc(e.name)}</h3>` : '') + '<p>Stromkreise auf einen anderen FI ziehen, oder antippen und hier zuordnen.</p>' + platzhalter()
      + (zu ? `<button class="row" data-zu="${zu.kreis.wurzel}"><span>Zuleitung ${zu.kreis.nr + 1}<small>${kurz(zu.A)} mm², Vorsicherung ${kurz(zu.In)} A, Spannungsfall ${zahl(zu.duMax, 1)} %</small><div class="stufe ${zu.stufe}"><span>${STUFEN[zu.stufe]}</span></div></span><b>bearbeiten</b></button>` : '')
      + `<div class="stufe ${e.stufe}"><span><b>${STUFEN[e.stufe]}</b></span></div>${meldungen(e.meldungen)}`
      + (e.automatisch ? auswahl('fiAnzahl', 'Anzahl der FI', [['', halter().fiAnzahl ? 'Vorschlag der App' : `Vorschlag der App (${e.gruppen.filter((g) => g.fi).length})`], ...Array.from({ length: Math.max(8, halter().fiAnzahl ?? 0) }, (_, i): [number, string] => [i + 1, String(i + 1)])], halter().fiAnzahl) : '')
      + (e.automatisch ? notiz('Die App verteilt automatisch. Sobald Sie etwas verschieben, bleibt die Belegung so, wie Sie sie festlegen.')
        : '<button class="wide" data-act="automatik">Wieder automatisch verteilen</button>')
      + `<div style="margin-top:14px">${auswahl('reihen', `Größe, ${z.regeln!.verteiler.teJeReihe} Teilungseinheiten je Reihe`, [['', `Auto (${e.reihenNoetig})`], ...reihen], halter().reihen)}</div>`
      + notiz(`${e.te} Teilungseinheiten belegt`) + selektivListe();
  },
  check() {
    const kreise = z.pruefung?.kreise ?? [], stufe = schlimmste(kreise.map((k) => k.stufe)), n = kreise.filter((k) => k.stufe !== 'ok').length;
    return bestandLeiste() + platzhalter() + regelHinweis()
      + (kreise.length ? `<div class="stufe ${stufe}"><span><b>${n ? `${n} von ${kreise.length} Stromkreisen ansehen` : 'Überlastschutz und Spannungsfall passen'}</b></span></div>` : '')
      + (z.pruefung?.verteiler ?? []).filter((v) => v.gruppen.length).map((v) => `<div class="stufe ${v.stufe}"><span><b>${esc(v.name)}: ${STUFEN[v.stufe]}</b></span></div>`).join('')
      + ((z.pruefung?.schaltungen.some((x) => x.stufe !== 'ok') || z.pruefung?.ohneSchaltung.length) ? '<h3>Schaltungen</h3>' + gruppenListe() + meldungen(z.pruefung.ohneSchaltung) : '')
      + umgebungListe(meldungen) + netzPruefliste(meldungen) + durchfuehrungListe() + ausstattungFelder()
      + `<button class="row" data-hakzeigen><span>Hausanschluss${z.pruefung?.anschluss ? `<div class="stufe ${z.pruefung.anschluss.stufe}"><span>${STUFEN[z.pruefung.anschluss.stufe]}</span></div>` : '<small>noch nicht erfasst</small>'}</span><b>ansehen</b></button>`
      + schutzZeile()
      + (z.pruefung?.anmeldungen.length ? `<button class="row" data-hakzeigen><span>Anmeldungen<small>${z.pruefung.anmeldungen.filter((a) => a.stand === 'offen').length} offen</small></span><b>ansehen</b></button>` : '')
      + stromkreise() + (verteiler(z.E) ? '' : '<p class="warn">Es fehlt ein Verteiler.</p>')
      + (offeneListe() || (z.S.cables.length ? '<p><b>Alle Geräte sind angeschlossen.</b></p>' : ''))
      + befundListe()
      + `<div style="margin-top:14px">${feld('waste', 'Zuschlag auf Leitungen in %', z.S.waste, 0, 50, 1)}</div>`
      + notiz('Geprüft werden Überlastschutz, Spannungsfall und die Belegung der Verteiler. Mit erfasstem Hausanschluss kommen Leistungsbilanz, Abschaltung, Kurzschlussschutz und ein vereinfachter Vergleich der Selektivität dazu. Schutzbereiche, Schutzart und Erdkabel werden nur dort geprüft, wo Raumart, Wanne, Dusche und Trasse eingezeichnet sind. Wege laufen 30 cm unter der Decke oder über dem Boden, vereinfacht nach DIN 18015-3.');
  },
  protokolle: () => protokollFelder(),
  unterlagen() {
    const m = z.material;
    if (!m) return platzhalter();
    const haken = (k: keyof typeof auswahlDruck, t: string) => `<label class="chk"><input type="checkbox" id="dr-${k}" data-druck="${k}"${auswahlDruck[k] ? ' checked' : ''}>${t}</label>`;
    const zeile = (k: string, t: string, v = '') => `<label>${t}<input id="f-${k}" data-f="${k}" maxlength="80" value="${esc(v)}"></label>`;
    return platzhalter() + zeile('kunde', 'Kunde', z.S.kunde) + zeile('adresse', 'Adresse', z.S.adresse)
      + `<button class="wide" data-act="mappe">Kundenmappe zusammenstellen</button>${notiz('Deckblatt, Pläne und Tabellen ohne Preise, dazu abgeschlossene Prüf-, Abnahme- und Übergabeprotokolle.')}`
      + haken('mappe', 'Deckblatt und abgeschlossene Protokolle') + haken('plan', 'Installationsplan') + haken('verteiler', 'Verteilerplan') + haken('uebersicht', 'Stromlaufplan der ganzen Anlage') + haken('verzeichnis', 'Stromkreisverzeichnis und Beschriftung') + haken('waende', 'Wandansichten mit Maßen') + haken('rohbau', 'Schlitze, Dosen und Durchbrüche') + haken('baustelle', 'Arbeitsstand, Bautagebuch und Regiebericht') + haken('kabel', 'Kabelliste, Klemmen und Kanäle') + haken('etiketten', 'Etiketten für Leitungen') + (mitBestand(z.S) ? haken('bestand', 'Bestand, Befunde und Rückbau') : '') + haken('anschluss', 'Hausanschluss, Erdung und Schutzgeräte') + haken('stromlauf', 'Stromlaufpläne der Schaltungen') + haken('schaltungen', 'Schaltungen') + (hatKnx() ? haken('knx', 'KNX-Gruppenadressen') : '') + (hatEnergie() ? haken('energie', 'Energie und Anmeldungen') : '') + haken('gross', 'Großverbraucher') + (hatLageplan() ? haken('lage', 'Lageplan') + (auswahlDruck.lage ? `<label>Norden, Grad im Uhrzeigersinn von oben<input id="f-nord" data-nord type="number" inputmode="decimal" min="0" max="360" value="${z.S.nord ?? ''}" placeholder="nicht angegeben"></label>` : '') : '') + haken('material', 'Materialliste') + haken('preise', 'Preise mitdrucken') + haken('angebot', 'Angebot') + haken('aufmass', 'Aufmaß')
      + '<button class="go" data-act="drucken">Drucken oder als PDF speichern</button>'
      + notiz('Für ein PDF im Druckfenster „Als PDF speichern“ wählen. Damit der Maßstab stimmt, dort die Skalierung auf 100 % lassen.')
      + (z.S.gruppen.some((g) => g.steuerung || g.dose) ? '<button class="wide" data-kabelact="smartcsv">Smart-Home-Geräteliste als CSV speichern</button>' : '')
      + knxFelder() + zeichnungFelder() + `<h3>Einzelpreise netto in €</h3>${preisFelder(m.positionen)}<dl class="werte"><dt>Summe netto${m.ohnePreis ? `, ${m.ohnePreis} ohne Preis` : ''}</dt><dd>${euro(m.summe)}</dd></dl>` + angebotFelder(m) + uebergabeFelder(m);
  },
};

const NAMEN = ['Wohnen', 'Küche', 'Bad', 'Schlafen', 'Flur', 'Kind', 'Büro', 'WC', 'Technik', 'Garage'];

/* Neuzeichnen: nie zwischen Drücken und Loslassen einer Schaltfläche, sonst geht der Klick verloren */
let gedrueckt = false, geplant = false, verzoegern = false;
function planen() {
  if (geplant) return;
  geplant = true;
  setTimeout(() => { geplant = false; seitenleiste(); });
}

export function seitenleiste() {
  if (gedrueckt) return;
  if (verzoegern) return planen();
  const l = schritte(), i = l.indexOf(z.step), weiter = l[i + 1], panel = $('panel');
  geschossListe(!['verteiler', 'unterlagen', 'protokolle'].includes(z.step));
  $('steps').innerHTML = l.map((k, j) => `<button data-step="${k}"${k === z.step ? ' aria-current="step"' : ''} class="${FERTIG[k]() ? 'ok' : ''}">${j + 1}. ${SCHRITTE[k].name}</button>`).join('');
  $('steps').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const fokus = panel.contains(document.activeElement) ? document.activeElement!.id : '';
  panel.innerHTML = (z.tool === 'schalt' ? schaltungFelder(meldungen) : ausgewaehlt()) + `<section style="padding-bottom:16px"><h2>${SCHRITTE[z.step].name}</h2>${INHALT[z.step]()}<p class="rueck"><button data-rueckmeldung>Rückmeldung geben</button></p></section>`
    + `<datalist id="names">${NAMEN.map((x) => `<option value="${x}">`).join('')}</datalist>`
    + `<div id="nav">${i > 0 ? `<button data-step="${l[i - 1]}">Zurück</button>` : ''}${weiter ? `<button class="go" data-step="${weiter}">Weiter: ${SCHRITTE[weiter].name}</button>` : '<button class="go" data-act="uebersicht">Fertig, zur Übersicht</button>'}</div>`;
  // Beim Ansehen bleiben Navigation, Auswahl und Drucken bedienbar
  if (z.nurLesen) {
    for (const x of panel.querySelectorAll<HTMLInputElement>('input,select,textarea,button')) {
      const d = x.dataset;
      x.disabled = !(d.step || d.rueckmeldung != null || d.sel || d.zu || d.hakzeigen != null || d.best === 'blick' || d.bestact === 'auf' || d.act === 'zuleitung' || d.gs || d.druck || d.kabelact === 'csv' || d.kabelact === 'matcsv' || d.kabelact === 'dxf' || d.kabelact === 'smartcsv' || d.act === 'drucken' || d.act === 'mappe' || d.act === 'uebersicht' || (d.protact && PROTOKOLL_LESEN.has(d.protact)));
    }
  }
  if (fokus) $(fokus)?.focus({ preventScroll: true });
}

/* Eingaben */

function kreisAendern(k: string, wert: string) {
  const p = z.pruefung?.kreise[z.kreise.vonLeitung.get(z.sel!) ?? -1], c = z.S.cables.find((x) => x.id === p?.kreis.wurzel);
  if (!c) return;
  const v: KreisVorgaben = { ...c.kreis }, n = wert === '' ? undefined : +wert;
  if (k === 'verlegeart') { if (wert) v.verlegeart = wert as Verlegeart; else delete v.verlegeart; }
  else if (k === 'A' || k === 'In' || k === 'temp' || k === 'gleich') v[k] = n;
  else if (k === 'kennlinie') { if (wert) v.kennlinie = wert as Kennlinie; else delete v.kennlinie; }
  else if (k === 'haeufung') v.haeufung = n && Math.round(n);
  // Standardwerte nicht speichern, damit das Projekt klein und eindeutig bleibt
  if (v.temp === STANDARD.temp) delete v.temp;
  if (v.gleich === gleichStandard(p!.kreis, z.regeln!)) delete v.gleich;
  c.kreis = v;
}

/** Felder, die leer sein dürfen: dann gilt wieder die Automatik oder Annahme */
const DARF_LEER = new Set(['p', 'khaeufung', 'ktemp', 'kgleich', 'cos']);

function eingabe(el: HTMLInputElement | HTMLSelectElement) {
  const S = z.S;
  if (el.id === 'f-vfi') return verschieben(z.sel!, el.value === 'ohne' ? null : +el.value);
  if (el.id === 'f-vleiter') return leiterSetzen(z.sel!, +el.value as Aussenleiter);
  if (el.id === 'f-fiAnzahl') { aendern(() => { const v = halter(); if (el.value) v.fiAnzahl = +el.value; else delete v.fiAnzahl; }); return; }
  if (el.id === 'f-reihen') { aendern(() => { const v = halter(); if (el.value) v.reihen = +el.value; else delete v.reihen; }); return; }
  if (el.id === 'f-bg') { aendern(() => { aktuell().bg!.on = (el as HTMLInputElement).checked; }); return; }
  if (el.id === 'f-unit') { aendern(() => { aktuell().bg!.s = +el.value; }); return einpassen(); }
  if (el.dataset.layer != null) {
    const x = el.dataset.layer;
    aendern(() => { const b = aktuell().bg!; b.off = b.off.filter((q) => q !== x); if (!(el as HTMLInputElement).checked) b.off.push(x); });
    return;
  }
  if (el.dataset.druck) {
    auswahlDruck[el.dataset.druck as keyof typeof auswahlDruck] = (el as HTMLInputElement).checked;
    if (el.dataset.druck === 'mappe' && auswahlDruck.mappe) return void mappeLaden().catch((e: Error) => toast(e.message, 7000));
    return zeichnen();
  }
  if (el.dataset.preis) {
    const key = el.dataset.preis, preis = parseFloat(el.value);
    if (el.validity.badInput) return seitenleiste();
    aendern(() => {
      const preise = { ...S.preise };
      if (Number.isFinite(preis)) preise[key] = Math.max(0, Math.min(100000, Math.round(preis * 100) / 100)); else delete preise[key];
      S.preise = preise;
    });
    return;
  }
  if (el.dataset.prot) return protokollEingabe(el);
  if (el.dataset.lager) return lagerEingabe(el as HTMLSelectElement);
  if (el.dataset.wandart) return wandartEingabe(el);
  if (el.dataset.bau) return baustellenEingabe(el);
  if (el.dataset.einheit) return einheitEingabe(el);
  if (el.dataset.nord != null) return aendern(() => { const v = parseFloat(el.value); if (Number.isFinite(v)) z.S.nord = Math.max(0, Math.min(360, v)); else delete z.S.nord; });
  if (el.dataset.uebergabe != null) return uebergabeEingabe(el as HTMLSelectElement);
  if (el.dataset.angebot) return angebotEingabe(el as HTMLInputElement);
  if (el.dataset.schutz) return schutzEingabe(el);
  if (el.id === 'f-afdd') { aendern(() => { const c = S.cables.find((x) => x.id === z.pruefung?.kreise[z.kreise.vonLeitung.get(z.sel!) ?? -1]?.kreis.wurzel); if (!c) return; const v = { ...c.kreis }; if ((el as HTMLInputElement).checked) v.afdd = true; else delete v.afdd; c.kreis = v; }); return; }
  if (el.dataset.kabel) return kabelEingabe(el);
  if (el.dataset.netz) return netzEingabe(el);
  if (el.dataset.umg) return umgebungEingabe(el);
  if (el.dataset.best) return bestandEingabe(el);
  if (el.dataset.energie) return energieEingabe(el);
  if (el.dataset.anm) return anmeldeEingabe(el);
  if (el.dataset.hak) return anschlussEingabe(el);
  if (el.dataset.gross) return grossEingabe(el);
  if (el.dataset.schaltfeld) return schaltEingabe(el);
  if (el.id === 'f-nSchalter') { aendern(() => { if ((el as HTMLInputElement).checked) S.nSchalter = true; else delete S.nSchalter; }); return; }
  if (el.id === 'f-klemmen') {
    aendern(() => { if (el.value) S.klemmen = 'abzweig'; else delete S.klemmen; });
    if (S.cables.length) toast('Gilt für neue Leitungen. Vorhandene ändern Sie mit „Alle Leitungen neu verlegen“.', 6000);
    return;
  }
  if (el.id === 'f-kreisart') {
    aendern(() => { if (el.value) S.kreisart = 'raum'; else delete S.kreisart; });
    if (S.cables.length) toast('Gilt für neue Leitungen. Vorhandene ändern Sie mit „Alle Leitungen neu verlegen“.', 6000);
    return;
  }
  if (el.dataset.raum) {
    const raum = S.labels.find((l) => l.id === +el.dataset.raum!), v = Math.round(parseFloat(el.value));
    if (!raum || el.validity.badInput) return seitenleiste();
    aendern(() => { if (Number.isFinite(v)) raum.max = Math.max(1, Math.min(100000, v)); else delete raum.max; });
    return;
  }
  if (el.id === 'f-steckdosenlage') { z.steckdosenlage = el.value as Hoehenart; return; }
  const k = el.dataset.f, t = finden(S, z.sel);
  if (!k) return;
  if (k.startsWith('hoehe-')) {
    const l = k.slice(6) as Hoehenart, h = parseFloat(el.value), feldEl = el as HTMLInputElement;
    if (!Number.isFinite(h)) return seitenleiste();
    let r = { mit: 0, geblieben: 0 };
    aendern(() => { r = hoeheSetzen(S, l, +Math.max(+feldEl.min, Math.min(+feldEl.max, h)).toFixed(2)); });
    const anzahl = (n: number) => `${n} ${l === 'schalter' ? 'Schalter' : n === 1 ? 'Steckdose' : 'Steckdosen'}`;
    if (r.mit || r.geblieben) toast([r.mit ? `${anzahl(r.mit)} angepasst.` : '', r.geblieben ? `${anzahl(r.geblieben)} nicht geändert: Dort ist in dieser Höhe ein Fenster, eine Tür oder die Decke.` : ''].filter(Boolean).join(' '), 6000);
    return;
  }
  let text = el.value.trim(), v = 0;
  if (el instanceof HTMLInputElement && el.type === 'number') {
    v = parseFloat(text);
    if (Number.isFinite(v)) text = String((v = Math.max(+el.min, Math.min(+el.max, v))));
    else if (el.validity.badInput || !DARF_LEER.has(k)) return seitenleiste();
    else text = '';
  } else if (!text && (k === 'name' || k === 'gname')) return seitenleiste();

  aendern(() => {
    if (k === 'H') { aktuell().H = v; for (const d of sicht().devs) if (d.t === 'dose') { if (!d.status) d.h = dosenHoehe(v); } else if (d.t !== 'lamp' && d.h > v - 0.1) d.h = v - 0.1; return; }
    if (k === 'decke') { aktuell().decke = v; return; }
    if (k === 'gname') { aktuell().name = text; return; }
    if (k === 'waste') { S.waste = v; return; }
    if (k === 'kunde' || k === 'adresse') { S[k] = text; return; }
    if (!t) return;
    if (t.k === 'walls' && k === 'len') strecken(S, t.o.g, richtung(t.o), [...t.o.b], v - laenge(t.o));
    else if (t.k === 'labels') {
      const r = t.o.r;
      if (k === 'name') t.o.name = text;
      else if (r && t.o.art === 'aussen' && (k === 'rw' || k === 'rh')) r[k === 'rw' ? 2 : 3] = r[k === 'rw' ? 0 : 1] + v;
      else if (r && k === 'rw') strecken(S, t.o.g, [1, 0], [r[2], r[3]], v + WANDDICKE - (r[2] - r[0]));
      else if (r && k === 'rh') strecken(S, t.o.g, [0, 1], [r[2], r[3]], v + WANDDICKE - (r[3] - r[1]));
    } else if (t.k === 'opens') { if (k === 'l' || k === 's') t.o[k] = v; }
    else if (t.k === 'cables') kreisAendern(k.slice(1), text);
    else if (t.k === 'devs') {
      const d = t.o;
      if (k === 'name') d.name = text;
      else if (k === 'p') { if (text) d.p = v; else delete d.p; }
      else if (k === 'cos') { if (text && (v < 1 || motorVon(d))) d.cos = v; else delete d.cos; }
      else if (k === 'fach' && d.t === 'socket') { if (+text > 1) d.fach = +text; else delete d.fach; }
      else if (k === 'ph') d.ph = text === '3' ? 3 : text === '2' ? 2 : 1;
      else if (d.t !== 'lamp' && (k === 'h' || k === 's')) d[k] = v;
    }
  });
  if (k === 'rw' || k === 'rh' || k === 'len') { einpassen(); ansichtAusrichten(); }
}

const AKTIONEN: Record<string, () => void> = {
  datei: () => $('file').click(),
  uebersicht: () => void startseite({ lokal: z.ablage.art === 'browser' }),
  raum() {
    const mass = (id: string) => Math.max(0.5, Math.min(50, parseFloat($<HTMLInputElement>(id).value) || 4)) + WANDDICKE;
    const name = $<HTMLInputElement>('n-name').value.trim(), w = mass('n-w'), h = mass('n-h');
    // Über oder unter vorhandenen Räumen beginnen
    const p = z.S.walls.flatMap((q) => [q.a, q.b]), x = p.length ? Math.min(...p.map((q) => q[0])) : 0, y = p.length ? Math.min(...p.map((q) => q[1])) : 0;
    aendern(() => { z.sel = raumAnlegen(z.S, z.g, [x, y, x + w, y + h], name).id; });
    werkzeugWaehlen('select');
    einpassen();
    ansichtAusrichten();
  },
  massstab() {
    const v = parseFloat($<HTMLInputElement>('f-cal').value), d = abstand(z.cal[0], z.cal[1]);
    if (!(v > 0)) return toast('Bitte die Länge in Metern eingeben.');
    if (d < 0.01) return toast('Die beiden Punkte liegen zu nah beieinander.');
    aendern(() => { const b = aktuell().bg!; b.s *= v / d; b.ok = true; });
    schrittWaehlen('rooms');
    if (!sicht().walls.length) werkzeugWaehlen('room');
    einpassen();
    toast('Maßstab gesetzt. Jetzt die Räume auf der Vorlage aufziehen.');
  },
  waende() {
    const b = aktuell().bg!, f = vorlagen[b.id];
    if (!f || !('layers' in f)) return;
    const linien = Object.entries(f.layers).filter((x) => !b.off.includes(x[0])).flatMap((x) => x[1]).map((l) => l.map((v) => v * b.s) as Linie);
    const { waende, tueren } = waendeErkennen(linien), S = z.S;
    if (!waende.length) return toast('Auf diesen Ebenen wurden keine Wände erkannt. Bitte andere Ebenen wählen oder die Einheit prüfen.', 6000);
    aendern(() => {
      for (const w of waende) wandAnlegen(S, z.g, w.a, w.b, w.t && +w.t.toFixed(3));
      for (const d of tueren) {
        const n = naechsteWand(S, z.g, d.p);
        if (n && n.dist < Math.max(0.2, dicke(n.w)) && !S.opens.some((o) => o.w === n.w.id && Math.abs(o.s - n.s) < (o.l + d.l) / 2)) {
          S.opens.push({ id: neueId(S), t: 'door', w: n.w.id, s: n.s, l: +d.l.toFixed(2) });
        }
      }
    });
    schrittWaehlen('rooms');
    einpassen();
    ansichtAusrichten();
    toast(`${waende.length} Wände und ${sicht().opens.length} ${sicht().opens.length === 1 ? 'Öffnung' : 'Öffnungen'} übernommen. Bitte kurz prüfen.`, 6000);
  },
  automatik,
  zuleitung() { const nr = z.kreise.vonGeraet.get(z.sel!); if (nr != null) zuleitungZeigen(z.kreise.liste[nr].wurzel); },
  geschoss() {
    const lage = $<HTMLSelectElement>('n-lage').value as 'oben' | 'unten', was = $<HTMLSelectElement>('n-was').value as Uebernahme;
    aendern(() => { z.g = geschossAnlegen(z.S, z.g, lage, was).id; z.sel = null; });
    einpassen();
    ansichtAusrichten();
    $('panel').scrollTop = 0;
    toast(`${aktuell().name} angelegt.`);
  },
  geschossWeg() {
    const { name, id } = aktuell(), i = z.S.geschosse.findIndex((g) => g.id === id);
    aendern(() => { geschossLoeschen(z.S, id); z.g = (z.S.geschosse[i - 1] ?? z.S.geschosse[0]).id; z.sel = z.from = null; });
    einpassen();
    ansichtAusrichten();
    toast(`${name} mit allen Räumen, Geräten und Leitungen gelöscht. Mit ↶ machen Sie das rückgängig.`, 6000);
  },
  drucken: async () => { if (auswahlDruck.mappe) try { await mappeAusgeben(); } catch (e) { return toast((e as Error).message, 7000); } drucken(auswahlDruck.mappe ? 'Kundenmappe' : undefined); },
  mappe: () => void mappeZusammenstellen().catch((e: Error) => toast(e.message, 7000)),
  regelstand: () => aendern(regelstandMerken),
  auto: () => aendern(() => offeneVerbinden(z.S, kreisgrenzen(z.regeln))),
  hoehe_normal: () => hoeheWaehlen('normal'),
  hoehe_arbeit: () => hoeheWaehlen('arbeit'),
  hoehe_schalter: () => hoeheWaehlen('schalter'),
  neuVerlegen() {
    aendern(() => { neuVerlegen(z.S, kreisgrenzen(z.regeln)); z.sel = null; });
    toast((z.S.cables.some((c) => c.status) ? 'Neue Leitungen neu verlegt, vorhandene sind geblieben.' : 'Leitungen neu verlegt. Eigene Vorgaben und Belegungen sind zurückgesetzt.') + ' Mit ↶ machen Sie das rückgängig.', 7000);
  },
};

/** Die Zuleitung selbst gehört in den Schritt „Leitungen“ */
function zuleitungZeigen(id: number) {
  schrittWaehlen('cables');
  werkzeugWaehlen('select');
  auswaehlen(id);
}

export function auswahlLoeschen() {
  const id = z.sel;
  // Im Verteiler wird nur eingebaut: Entf darf dort keine Leitung löschen
  if (z.nurLesen || id == null || z.step === 'verteiler' || !finden(z.S, id)) return;
  aendern(() => {
    if (entfernen(z.S, id)) toast('Als Rückbau vermerkt. Das Teil bleibt im Plan durchgestrichen, gerechnet wird ohne es.', 5000);
    else z.sel = null;
  });
}

export function seitenleisteStarten() {
  const panel = $('panel');
  panel.addEventListener('pointerdown', (e) => { gedrueckt = !!(e.target as Element).closest('button'); }, true);
  for (const art of ['pointerup', 'pointercancel']) addEventListener(art, () => { if (gedrueckt) { gedrueckt = false; planen(); } }, true);
  panel.addEventListener('toggle', (e) => { const d = e.target as HTMLDetailsElement; if (d.dataset.angauf) angebotKlappe(d); else if (d.dataset.merk === 'raeume') raumListeOffen = d.open; else if (d.dataset.merk) kabelToggle(d.dataset.merk, d.open); }, true);
  panel.addEventListener('change', (e) => {
    // Erst nach dem Fokuswechsel neu zeichnen, damit die Tabulatortaste weiterspringt
    verzoegern = true;
    try { eingabe(e.target as HTMLInputElement | HTMLSelectElement); } finally { verzoegern = false; }
    vorlageZeichnen();
  });
  panel.addEventListener('click', (e) => {
    const b = (e.target as Element).closest('button');
    if (!b) return;
    if (b.id === 'del') auswahlLoeschen();
    else if (b.dataset.einheitact) einheitKlick(b.dataset.einheitact, +(b.dataset.id ?? 0));
    else if (b.dataset.angact) angebotKlick(b);
    else if (b.dataset.bauact) baustellenKlick(b);
    else if (b.dataset.lager === 'laden') katalogWaehlen(zeichnen);
    else if (b.dataset.wandact) wandartKlick(b);
    else if (b.dataset.schutzact) schutzKlick(b.dataset.schutzact);
    else if (b.dataset.kabelact) kabelKlick(b);
    else if (b.dataset.netzact) netzKlick(b.dataset.netzact);
    else if (b.dataset.schalt) schaltKlick(b);
    else if (b.dataset.bestact) bestandKlick(b);
    else if (b.dataset.protact) void protokollKlick(b);
    else if (b.dataset.anmact) anmeldeKlick(b as HTMLButtonElement);
    else if (b.dataset.hakact === 'setzen') { schrittWaehlen('devices'); z.netzArt = z.S.netz?.some((n) => n.k === 'hak') ? 'zaehler' : 'hak'; werkzeugWaehlen('netz'); }
    else if (b.dataset.hakact) anschlussKlick(b.dataset.hakact);
    else if (b.dataset.hakzeigen != null) { schrittWaehlen('verteiler'); verteilerWaehlen(HAK); }
    else if (b.dataset.grossact) void grossKlick(b.dataset.grossact);
    else if (b.dataset.act) AKTIONEN[b.dataset.act]();
    else if (b.dataset.step) schrittWaehlen(b.dataset.step as Schritt);
    else if (b.dataset.sel) { auswaehlen(+b.dataset.sel); panel.scrollTop = 0; }
    else if (b.dataset.zu) zuleitungZeigen(+b.dataset.zu);
    else if (b.dataset.gs) geschossWaehlen(+b.dataset.gs);
  });
  panel.addEventListener('keydown', (e) => {
    const id = (e.target as Element).id;
    if (e.key !== 'Enter') return;
    if (id === 'f-cal') AKTIONEN.massstab();
    else if (/^n-/.test(id)) AKTIONEN.raum();
  });
  $('gs').onchange = (e) => geschossWaehlen(+(e.target as HTMLSelectElement).value);
  $('steps').onclick = (e) => {
    const k = (e.target as HTMLElement).dataset.step;
    if (k) schrittWaehlen(k as Schritt);
  };
}
