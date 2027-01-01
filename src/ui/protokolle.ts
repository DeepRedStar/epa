/** Schritt „Protokolle“: Entwürfe ausfüllen, unterschreiben, abschließen und Abgeschlossenes ansehen. */
import { baustellenFelder } from './baustelle';
import { messwerteLesen, type Einlesen } from '../rechnen/messwerte';
import type { Protokoll, ProtokollArt } from '../modell/typen';
import { DATENMESSUNGEN, DREHFELD, ERGEBNISSE, FELDER, GERAETEURTEIL, istPruefung, mitKreisen, MESSUNGEN, VERDRAHTUNG, PROTOKOLLE, protokollAnlegen, UNTERSCHRIFTEN, type FeldInfo, type Messgroesse } from '../modell/protokoll';
import { dokumentHtml, tagText, zeitText } from '../rechnen/dokument';
import { inhaltSumme, kreiszeilen, messfelder, protokollPruefen, umfangVorschlag, type ProtokollStand } from '../rechnen/protokoll';
import { datenfelder, datenwerteLesen, strecken, streckenVorschlag, ZIELE, zielKategorie, type DatenEinlesen } from '../rechnen/datenmessung';
import { regelSperre } from '../rechnen/regeln';
import { fensterId, geladeneVersion, ruf } from './ablage';
import { $, esc, toast } from './hilfen';
import { neuLaden } from './teilen';
import { drucken, vorschauAnpassen, warntext } from './unterlagen';
import { unterschreiben } from './unterschrift';
import { aendern, z, zeichnen, type Messgeraet } from './zustand';

export interface Info { id: string; nr: number; art: ProtokollArt; datum: string; erstellt: string; ersteller: string; summe: string; ersetzt_durch: number | null; naechste: string | null; aufbewahren_bis: string | null; leer: boolean; abgelaufen: boolean; gestempelt: boolean }
export interface Dokument { blatt: string; protokoll: Protokoll; zeit: string; wer: string; firma: string; summe: string; fotos: Record<string, string> }

let projekt = '', liste: Info[] = [], geraete: Messgeraet[] = [], offen: number | null = null, dokument: (Dokument & { info: Info }) | null = null, kreisAuf: number | null = null, sicher = '', einlesen: Einlesen | null = null, datenEinlesen: DatenEinlesen | null = null, streckeAuf = '';
const entwurf = () => z.S.protokolle?.find((x) => x.id === offen);
const server = () => z.ablage.art === 'server';

const heute = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const knopf = (was: string, text: string, mehr = '', art = 'wide') => `<button class="${art}" data-protact="${was}" ${mehr}>${text}</button>`;
const eingabe = (k: string, titel: string, wert = '', mehr = '') => `<label>${titel}<input id="p-${k}" data-prot="${k}" value="${esc(wert)}" ${mehr}></label>`;
const wahl = (k: string, titel: string, werte: [string, string][], wert = '') => `<label>${titel}<select id="p-${k}" data-prot="${k}">${werte.map(([w, t]) => `<option value="${w}"${w === wert ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
const datum = (k: string, titel: string, wert = '') => eingabe(k, titel, wert, 'type="date" max="2999-12-31"');

/** Lädt Liste und Messgeräte beim Betreten des Schritts */
export async function protokolleHolen(neu = false) {
  const id = z.P?.id;
  if (!id || (projekt === id && !neu)) return;
  if (projekt !== id) { offen = null; dokument = null; liste = []; }
  projekt = id;
  const [l, g] = await Promise.all([server() ? ruf<Info[]>('GET', `projekte/${id}/dokumente`).catch(() => liste) : [], z.ablage.messgeraete().catch(() => geraete)]);
  if (z.P?.id !== id) return;
  liste = l;
  geraete = g;
  zeichnen();
}
export function protokolleVergessen() { projekt = ''; offen = null; dokument = null; }

function feld(x: Protokoll, f: FeldInfo) {
  const v = x.angaben[f.k] ?? '', titel = esc(f.name) + (f.pflicht ? '' : ', freiwillig'), k = 'a-' + f.k;
  if (f.werte) return wahl(k, titel, [['', 'Bitte wählen'], ...f.werte], v);
  if (f.art === 'datum') return datum(k, titel, v);
  if (f.art === 'lang') return `<label>${titel}<textarea id="p-${k}" data-prot="${k}" rows="3" maxlength="2000">${esc(v)}</textarea></label>`;
  return eingabe(k, titel, v, 'maxlength="300"');
}

function messen(x: Protokoll, stand: ProtokollStand) {
  const alle = kreiszeilen(z.S, z.pruefung!, z.regeln!);
  if (einlesen) {
    const e = einlesen;
    return `<h3>Messwerte einlesen</h3><p>${e.werte.size} von ${alle.length} Stromkreisen gefunden. Erkannte Spalten:</p><ul>${e.spalten.map((s) => `<li>${esc(s.name)} → ${MESSUNGEN[s.groesse].name}</li>`).join('')}</ul>`
      + `<table class="einlesen"><tbody>${alle.filter((k) => e.werte.has(k.wurzel)).map((k) => `<tr><th>${k.nr}</th><td>${Object.entries(e.werte.get(k.wurzel)!).map(([g, v]) => `${MESSUNGEN[g as Messgroesse].kurz} ${String(v).replace('.', ',')} ${MESSUNGEN[g as Messgroesse].einheit}`).join(', ')}</td></tr>`).join('')}</tbody></table>`
      + einlesenEnde(e.hinweise);
  }
  return '<h3>Messen</h3><button class="wide" data-protact="einlesen">Messwerte aus CSV-Datei einlesen</button><p class="note">Haken heißt: Dieser Stromkreis gehört zum Prüfumfang.</p>' + alle.map((k) => {
    const dabei = !!x.kreise?.includes(k.wurzel), m = x.messung?.[k.wurzel], ms = stand.meldungen.get(k.wurzel) ?? [], fertig = dabei && !stand.fehlt.some((t) => t.startsWith(`Stromkreis ${k.nr}:`)), auf = kreisAuf === k.wurzel && dabei;
    const zahlen = messfelder(k).map((g: Messgroesse) => eingabe(`m-${k.wurzel}-${g}`, `${MESSUNGEN[g].name} in ${MESSUNGEN[g].einheit}`, m?.werte[g] == null ? '' : String(m.werte[g]), 'type="number" inputmode="decimal" min="0" max="1000000" step="any"')).join('');
    return `<div class="kreis"><input type="checkbox" id="p-k-${k.wurzel}" data-prot="k-${k.wurzel}"${dabei ? ' checked' : ''} aria-label="Stromkreis ${k.nr} prüfen"><button class="row" data-protact="kreis" data-id="${k.wurzel}" aria-expanded="${auf}"${dabei ? '' : ' disabled'}><span>${k.nr}: ${esc(k.name)}<small>${esc(k.schutz)}, ${esc(k.leitung)}${k.fi ? ', ' + esc(k.fi) : ''}</small></span><b>${!dabei ? 'nicht geprüft' : fertig ? '✓' : 'offen'}</b></button></div>`
      + (auf ? `<div class="befund"><div class="two">${zahlen}</div>${k.dreiphasig ? wahl(`m-${k.wurzel}-drehfeld`, 'Drehfeld', [['', 'Bitte wählen'], ...Object.entries(DREHFELD)], m?.drehfeld) : ''}${ms.map((q) => `<div class="stufe ${q.stufe}"><span>${esc(q.text)}</span></div>`).join('')}${eingabe(`m-${k.wurzel}-grund`, 'Bemerkung, nötig bei leeren Feldern oder Abweichungen', m?.grund, 'maxlength="500"')}</div>` : '');
  }).join('');
}

/** Knöpfe und Hinweise unter jeder Vorschau eingelesener Werte */
const einlesenEnde = (hinweise: string[]) => (hinweise.length ? `<div class="stufe pruefen"><span>${hinweise.slice(0, 8).map(esc).join('<br>')}${hinweise.length > 8 ? `<br>und ${hinweise.length - 8} weitere` : ''}</span></div>` : '')
  + '<p class="note">Vorhandene Werte in diesen Feldern werden ersetzt. Bitte Spalten und Einheiten mit dem Messgerät vergleichen.</p>' + knopf('einlesenja', 'Werte übernehmen', '', 'go') + knopf('einlesennein', 'Abbrechen');
const mitKomma = (v: number) => String(v).replace('.', ',');

function streckenMessen(x: Protokoll, stand: ProtokollStand) {
  const alle = strecken(z.S, z.regeln!);
  if (!alle.length) return '<h3>Messen</h3><p class="note">Im Plan gibt es noch keine Datenleitung. Legen Sie das Datennetz in den Schritten „Geräte“ und „Leitungen“ an.</p>';
  if (datenEinlesen) {
    const e = datenEinlesen;
    return `<h3>Messwerte einlesen</h3><p>${e.werte.size} von ${alle.length} Strecken gefunden. Erkannte Spalten:</p><ul>${e.spalten.map((s) => `<li>${esc(s.name)} → ${ZIELE[s.ziel]}</li>`).join('')}</ul>`
      + `<table class="einlesen"><tbody>${alle.filter((k) => e.werte.has(k.k)).map((k) => { const m = e.werte.get(k.k)!; return `<tr><th>${esc(k.nr)}</th><td>${[...datenfelder(k).filter((g) => m.werte[g] != null).map((g) => `${DATENMESSUNGEN[g].name} ${mitKomma(m.werte[g])} ${DATENMESSUNGEN[g].einheit}`), ...(m.verdrahtung ? [`Verdrahtung: ${VERDRAHTUNG[m.verdrahtung]}`] : []), ...(m.geraet ? [`Messgerät: ${GERAETEURTEIL[m.geraet]}`] : [])].join(', ')}</td></tr>`; }).join('')}</tbody></table>` + einlesenEnde(e.hinweise);
  }
  return '<h3>Messen</h3><button class="wide" data-protact="einlesen">Messwerte aus CSV-Datei einlesen</button><p class="note">Haken heißt: Diese Strecke gehört zum Umfang. Gemessen wird zwischen Patchfeld und Dose, ohne Patchkabel.</p>' + alle.map((k) => {
    const dabei = !!x.strecken?.includes(k.k), m = x.messung?.[k.k], ms = stand.datenmeldungen.get(k.k) ?? [], fertig = dabei && !stand.fehlt.some((t) => t.startsWith(`Strecke ${k.nr}:`)), auf = streckeAuf === k.k && dabei;
    const zahlen = datenfelder(k).map((g) => eingabe(`m-${k.k}-${g}`, `${DATENMESSUNGEN[g].name} in ${DATENMESSUNGEN[g].einheit}${g === 'reserve' ? ', freiwillig' : ''}`, m?.werte[g] == null ? '' : String(m.werte[g]), `type="number" inputmode="decimal" min="${g === 'reserve' ? -1000 : 0}" max="1000000" step="any"`)).join('');
    return `<div class="kreis"><input type="checkbox" id="p-s-${k.k}" data-prot="s-${k.k}"${dabei ? ' checked' : ''} aria-label="Strecke ${esc(k.nr)} messen"><button class="row" data-protact="strecke" data-id="${k.k}" aria-expanded="${auf}"${dabei ? '' : ' disabled'}><span>${esc(k.nr)}: ${esc(k.nach)}<small>${esc(k.von)}, ${esc(k.typ)}</small></span><b>${!dabei ? 'nicht gemessen' : fertig ? '✓' : 'offen'}</b></button></div>`
      + (auf ? `<div class="befund"><div class="two">${zahlen}</div>${wahl(`m-${k.k}-verdrahtung`, k.lwl ? 'Zuordnung der Fasern' : 'Verdrahtung', [['', 'Bitte wählen'], ...Object.entries(VERDRAHTUNG)], m?.verdrahtung)}${k.lwl ? '' : wahl(`m-${k.k}-geraet`, 'Ergebnis des Messgeräts', [['', 'Bitte wählen'], ...Object.entries(GERAETEURTEIL)], m?.geraet)}${ms.map((q) => `<div class="stufe ${q.stufe}"><span>${esc(q.text)}</span></div>`).join('')}${eingabe(`m-${k.k}-grund`, 'Bemerkung, nötig bei leeren Feldern oder Abweichungen', m?.grund, 'maxlength="500"')}</div>` : '');
  }).join('');
}

function messgeraeteFelder(x: Protokoll) {
  const frei = geraete.filter((g) => !x.messgeraete?.some((m) => m.nr === g.nr));
  return '<h3>Messgeräte</h3>' + (x.messgeraete ?? []).map((m, i) => `<div class="row"><span>${esc(m.name)}<small>Nr. ${esc(m.nr)}, kalibriert bis ${tagText(m.bis)}${m.bis < x.datum ? ' <span class="warn">abgelaufen</span>' : ''}</small></span><button data-protact="geraetraus" data-id="${i}" aria-label="${esc(m.name)} entfernen">×</button></div>`).join('')
    + (frei.length ? wahl('geraet', 'Messgerät verwenden', [['', 'Bitte wählen'], ...frei.map((g): [string, string] => [g.id, `${g.name}, Nr. ${g.nr}${g.bis < heute() ? ', Kalibrierung abgelaufen' : ''}`])]) : '')
    + `<details${geraete.length || x.messgeraete?.length ? '' : ' open'}><summary>Messgerät anlegen oder Kalibrierung ändern</summary><label>Hersteller und Typ<input id="mg-name" maxlength="120"></label><label>Seriennummer<input id="mg-nr" maxlength="80"></label><label>Nächste Kalibrierung<input id="mg-bis" type="date" max="2999-12-31"></label>${knopf('geraetneu', 'Messgerät speichern')}</details>`;
}

function entwurfFelder(x: Protokoll): string {
  const stand = protokollPruefen(z.S, x, z.pruefung!, z.regeln!, heute()), bereiche = [...new Set(stand.punkte.map((q) => q.bereich))];
  const kopf = FELDER[x.art].filter((f) => !['urteil', 'naechste', 'nichtGeprueft'].includes(f.k)), ende = FELDER[x.art].filter((f) => ['urteil', 'naechste', 'nichtGeprueft'].includes(f.k));
  const punkte = bereiche.map((b) => `<h3>${b}</h3>` + stand.punkte.filter((q) => q.bereich === b).map((q) => {
    const e = x.punkte[q.k];
    return `<div class="pruefpunkt"><span id="pt-${q.k}">${esc(q.text)}</span><div class="seg" role="group" aria-labelledby="pt-${q.k}">${Object.entries(ERGEBNISSE).map(([w, t]) => `<button data-protact="punkt" data-id="${q.k}" data-wert="${w}" aria-pressed="${e?.e === w}">${t}</button>`).join('')}</div>${e && e.e !== 'ok' ? eingabe('q-' + q.k, 'Begründung', e.text, 'maxlength="500"') : ''}</div>`;
  }).join('')).join('');
  const maengel = istPruefung(x.art) || x.art === 'abnahme' ? '<h3>Mängel</h3>' + (x.maengel ?? []).map((m, i) => `<div class="befund">${eingabe(`mt-${i}`, 'Beschreibung', m.text, 'maxlength="500"')}${datum(`mf-${i}`, 'Zu beheben bis', m.frist)}${knopf('mangelweg', 'Mangel entfernen', `data-id="${i}"`)}</div>`).join('') + knopf('mangel', 'Mangel eintragen') + (z.S.befunde?.some((b) => b.stufe === 'mangel' && !b.erledigt) ? knopf('ausbefunden', 'Offene Mängel aus den Befunden übernehmen') : '') : '';
  const unterschriften = '<h3>Unterschriften</h3>' + UNTERSCHRIFTEN[x.art].map((u) => {
    const v = x.unterschriften?.find((y) => y.k === u.k), alt = stand.ungueltig.includes(u.k);
    return `<div class="row"><span>${esc(u.name)}<small>${v ? (alt ? '<span class="warn">gilt nicht mehr, der Inhalt wurde geändert</span>' : `${esc(v.name)}, ${zeitText(v.zeit)}`) : 'fehlt'}</small></span><button data-protact="unterschrift" data-id="${u.k}">${v ? 'Neu unterschreiben' : 'Unterschreiben'}</button></div>`;
  }).join('') + '<p class="note">Zuerst alles ausfüllen. Jede spätere Änderung am Protokoll oder am Projekt macht Unterschriften ungültig.</p>';
  const sperre = istPruefung(x.art) ? regelSperre(z.regeln!) : null, darf = istPruefung(x.art) ? z.konto?.pruefer : x.art === 'arbeit' || z.konto?.rolle !== 'mitarbeiter' || z.konto?.pruefer;
  const abschluss = !server() ? '<p class="note">Ohne Server gibt es nur Entwürfe. Sie lassen sich drucken, aber nicht unveränderlich ablegen.</p>'
    : sperre ? `<p class="warn">${esc(sperre)}</p>`
    : !darf ? `<p class="note">${istPruefung(x.art) ? 'Abschließen können nur Personen, die ein Admin unter „Nutzer verwalten“ als Prüfer eingetragen hat.' : 'Abschließen können Meister, Admins und Prüfer.'}</p>`
    : knopf('abschliessen', sicher === 'abschliessen' ? 'Endgültig abschließen? Danach ist nichts mehr änderbar' : 'Protokoll abschließen', stand.fehlt.length ? 'disabled' : '', 'go');
  return `${knopf('zurueck', '‹ Alle Protokolle')}<h3>${PROTOKOLLE[x.art].name}, Entwurf</h3>` + (x.korrektur ? eingabe('korrektur', `Berichtigt Nr. ${x.korrektur.nr}. Grund`, x.korrektur.grund, 'maxlength="500"') : '')
    + datum('datum', 'Datum', x.datum) + kopf.map((f) => feld(x, f)).join('') + punkte + (istPruefung(x.art) ? (x.art === 'daten' ? streckenMessen(x, stand) : messen(x, stand)) + messgeraeteFelder(x) : '') + maengel + (ende.length ? '<h3>Ergebnis</h3>' + ende.map((f) => feld(x, f)).join('') : '')
    + unterschriften + (stand.fehlt.length ? `<details><summary>${stand.fehlt.length} ${stand.fehlt.length === 1 ? 'Angabe fehlt' : 'Angaben fehlen'} noch</summary><ul>${stand.fehlt.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></details>` : '') + abschluss
    + knopf('drucken', 'Entwurf drucken') + knopf('weg', sicher === 'weg' ? 'Entwurf wirklich löschen?' : 'Entwurf löschen');
}

export function protokollFelder(): string {
  if (!z.pruefung || !z.regeln) return `<p>${esc(z.regelFehler || 'Regeldatei wird geladen …')}</p>`;
  void protokolleHolen();
  const x = entwurf();
  if (dokument) {
    const i = dokument.info;
    return `${knopf('zurueck', '‹ Alle Protokolle')}<h3>${PROTOKOLLE[i.art].name} Nr. ${i.nr}</h3><p>Abgeschlossen am ${zeitText(i.erstellt)} von ${esc(i.ersteller)}.</p>${i.ersetzt_durch ? `<p class="warn">Berichtigt durch Nr. ${i.ersetzt_durch}.</p>` : ''}<p class="note">${i.aufbewahren_bis ? `Aufbewahrung bis ${tagText(i.aufbewahren_bis)}.` : 'Aufbewahrung ohne Ende.'}${i.gestempelt ? ' Mit externem Zeitstempel.' : ''}</p>`
      + knopf('ausgeben', 'Drucken oder als PDF speichern', '', 'go') + (i.ersetzt_durch || z.nurLesen ? '' : knopf('berichtigen', 'Berichtigen')) + (i.abgelaufen && z.konto?.rolle === 'admin' ? knopf('leeren', sicher === 'leeren' ? 'Inhalt wirklich endgültig löschen?' : 'Aufbewahrung abgelaufen: Inhalt löschen') : '');
  }
  if (x) return entwurfFelder(x);
  const entwuerfe = z.S.protokolle ?? [];
  return baustellenFelder() + '<h3>Protokolle</h3><p>Entwürfe gehören zum Projekt und lassen sich auch ohne Netz ausfüllen.</p>'
    + (entwuerfe.length ? '<h3>Entwürfe</h3>' + entwuerfe.map((e) => `<button class="row" data-protact="oeffnen" data-id="${e.id}"><span>${PROTOKOLLE[e.art].name}<small>${tagText(e.datum)}${e.korrektur ? `, berichtigt Nr. ${e.korrektur.nr}` : ''}</small></span><b>öffnen</b></button>`).join('') : '')
    + '<h3>Neu beginnen</h3>' + (Object.keys(PROTOKOLLE) as ProtokollArt[]).map((a) => `<button class="row" data-protact="neu" data-id="${a}"><span>${PROTOKOLLE[a].name}<small>${PROTOKOLLE[a].zweck}</small></span><b>anlegen</b></button>`).join('')
    + (server() ? '<h3>Abgeschlossen</h3>' + (liste.map((i) => `<button class="row" data-protact="dokument" data-id="${i.id}"${i.leer ? ' disabled' : ''}><span>Nr. ${i.nr}: ${PROTOKOLLE[i.art].name}<small>${tagText(i.datum)}, ${esc(i.ersteller)}${i.ersetzt_durch ? `, berichtigt durch Nr. ${i.ersetzt_durch}` : ''}${i.naechste ? `, nächste Prüfung ${tagText(i.naechste)}` : ''}${i.leer ? ', Inhalt nach Fristablauf gelöscht' : ''}</small></span><b>ansehen</b></button>`).join('') || '<p class="note">Noch nichts abgeschlossen.</p>')
      + (liste.length && z.konto?.rolle !== 'mitarbeiter' ? `<a class="knopf" href="api/projekte/${esc(z.P?.id ?? '')}/archiv.zip" download="Archiv.zip">Archiv mit allen Dokumenten herunterladen</a>` : '') : '');
}

/** Abgeschlossene Dokumente für die Kundenmappe: nur gültige, nichts Internes */
export const fuerMappe = () => liste.filter((i) => !i.ersetzt_durch && !i.leer && (istPruefung(i.art) || i.art === 'abnahme' || i.art === 'uebergabe')).sort((a, b) => a.nr - b.nr);
export const dokumentFuss = (d: Dokument) => `<span>Abgeschlossen am ${zeitText(d.zeit)} von ${esc(d.wer)}. Prüfsumme ${d.summe}<br>Echtheit prüfen: ${esc(location.origin + location.pathname)}#beleg=${d.summe}</span>`;

/** Vorschau in der Mitte */
export function protokolleZeichnen() {
  if (z.step !== 'protokolle' || !z.P) return;
  const x = entwurf(), flaeche = $('ul'), blatt = (titel: string, inhalt: string, fuss: string, art = '') => `<article class="blatt ${art}"><header><div><h2>${esc(titel)}</h2><b>${esc(z.S.name)}</b></div><div>${esc(dokument?.firma ?? z.konto?.firma ?? '')}</div></header>${inhalt}<footer>${fuss}</footer></article>`;
  if (dokument) {
    const d = dokument, i = d.info;
    flaeche.innerHTML = blatt(`${PROTOKOLLE[i.art].name} Nr. ${i.nr}`, d.blatt, dokumentFuss(d), 'dokument');
    for (const b of flaeche.querySelectorAll<HTMLImageElement>('img[data-foto]')) b.src = d.fotos[b.dataset.foto!] ?? '';
  } else if (x && z.pruefung && z.regeln) {
    flaeche.innerHTML = blatt(PROTOKOLLE[x.art].name, `<p class="achtung">Entwurf, nicht abgeschlossen. ${istPruefung(x.art) ? warntext(z.regeln.platzhalter, z.regeln.richtwerte) : ''}</p>` + dokumentHtml(z.S, x, z.pruefung, z.regeln), '<span>Entwurf ohne Prüfsumme</span>', 'entwurf');
    for (const b of flaeche.querySelectorAll<HTMLImageElement>('img[data-foto]')) void z.ablage.vorlageLaden(z.P.id, b.dataset.foto!).then((f) => { if (f && 'src' in f) b.src = f.src; }, () => {});
  } else flaeche.innerHTML = '<p>Öffnen Sie rechts ein Protokoll oder beginnen Sie ein neues.</p>';
  vorschauAnpassen();
}

export function protokollEingabe(el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) {
  const x = entwurf(), k = el.dataset.prot!, wert = el.value.trim();
  if (!x || (el instanceof HTMLInputElement && el.validity.badInput)) return zeichnen();
  sicher = '';
  const [art, a, b] = k.split('-');
  aendern(() => {
    if (k === 'datum') { if (wert) x.datum = wert; }
    else if (k === 'korrektur') x.korrektur!.grund = wert;
    else if (k === 'geraet') { const g = geraete.find((y) => y.id === wert); if (g) (x.messgeraete ??= []).push({ name: g.name, nr: g.nr, bis: g.bis }); }
    else if (art === 'a') { if (wert) x.angaben[a] = wert; else delete x.angaben[a]; }
    else if (art === 'q') { const q = x.punkte[k.slice(2)]; if (q) { if (wert) q.text = wert; else delete q.text; } }
    else if (art === 'k') { const n = +a; x.kreise = (x.kreise ?? []).filter((y) => y !== n); if ((el as HTMLInputElement).checked) { x.kreise.push(n); kreisAuf = n; } }
    else if (art === 's') { x.strecken = (x.strecken ?? []).filter((y) => y !== a); if ((el as HTMLInputElement).checked) { x.strecken.push(a); streckeAuf = a; } }
    else if (art === 'mt') x.maengel![+a].text = wert;
    else if (art === 'mf') { if (wert) x.maengel![+a].frist = wert; else delete x.maengel![+a].frist; }
    else if (art === 'm') {
      const m = ((x.messung ??= {})[a] ??= { werte: {} });
      if (b === 'grund') { if (wert) m.grund = wert; else delete m.grund; }
      else if (b === 'drehfeld') { if (wert) m.drehfeld = wert as 'rechts'; else delete m.drehfeld; }
      else if (b === 'verdrahtung') { if (wert) m.verdrahtung = wert as 'ok'; else delete m.verdrahtung; }
      else if (b === 'geraet') { if (wert) m.geraet = wert as 'ok'; else delete m.geraet; }
      else if (wert === '') delete m.werte[b]; else m.werte[b] = Math.max(b === 'reserve' ? -1000 : 0, Math.min(1e6, +wert));
    }
  });
}

async function abschliessen(x: Protokoll) {
  const id = z.P!.id;
  if (!(await z.ablage.sichern())) throw Error('Die letzten Änderungen sind noch nicht gespeichert. Abschließen geht nur mit Verbindung zum Server.');
  if (z.P?.id !== id) throw Error('Ihr Stand wurde als Kopie gesichert. Bitte dort noch einmal abschließen.');
  const r = await ruf<{ id: string; nr: number }>('POST', `projekte/${id}/dokumente`, { protokoll: x.id, version: geladeneVersion(), fenster: fensterId, regelSumme: z.regelSumme });
  offen = null;
  await neuLaden(id);
  await protokolleHolen(true);
  await dokumentOeffnen(r.id);
  toast(`${PROTOKOLLE[x.art].name} Nr. ${r.nr} ist abgeschlossen.`);
}
async function dokumentOeffnen(id: string) {
  const info = liste.find((i) => i.id === id)!;
  dokument = { ...(await ruf<Dokument>('GET', 'dokumente/' + id)), info };
  zeichnen();
}

const AKTIONEN: Record<string, (id: string, el: HTMLButtonElement) => unknown> = {
  einlesen() {
    const feldDatei = document.createElement('input');
    feldDatei.type = 'file';
    feldDatei.accept = '.csv,.txt,text/csv';
    feldDatei.id = 'messdatei';
    feldDatei.hidden = true;
    feldDatei.onchange = async () => {
      const f = feldDatei.files?.[0];
      feldDatei.remove();
      if (!f) return;
      try {
        if (f.size > 5e6) throw Error('Die Datei ist größer als 5 MB.');
        const roh = await f.arrayBuffer(), utf = new TextDecoder().decode(roh);
        const text = utf.includes('\uFFFD') ? new TextDecoder('windows-1252').decode(roh) : utf;
        if (entwurf()?.art === 'daten') datenEinlesen = datenwerteLesen(text, strecken(z.S, z.regeln!)); else einlesen = messwerteLesen(text, kreiszeilen(z.S, z.pruefung!, z.regeln!));
        zeichnen();
      } catch (e) { toast((e as Error).message, 7000); }
    };
    document.body.append(feldDatei);
    feldDatei.click();
  },
  einlesennein() { einlesen = datenEinlesen = null; zeichnen(); },
  einlesenja() {
    if (datenEinlesen) {
      const { werte } = datenEinlesen;
      datenEinlesen = null;
      aendern(() => {
        const x = entwurf()!;
        for (const [id, m] of werte) {
          const { werte: w, ...rest } = m, ziel = ((x.messung ??= {})[id] ??= { werte: {} });
          Object.assign(ziel.werte, w);
          Object.assign(ziel, rest);
          if (!x.strecken?.includes(id)) (x.strecken ??= []).push(id);
        }
      });
      return toast(`Messwerte für ${werte.size} ${werte.size === 1 ? 'Strecke' : 'Strecken'} übernommen.`);
    }
    const e = einlesen!;
    einlesen = null;
    aendern(() => {
      const x = entwurf()!;
      for (const [id, w] of e.werte) {
        Object.assign(((x.messung ??= {})[id] ??= { werte: {} }).werte, w);
        if (!x.kreise?.includes(id)) (x.kreise ??= []).push(id);
      }
    });
    toast(`Messwerte für ${e.werte.size} ${e.werte.size === 1 ? 'Stromkreis' : 'Stromkreise'} übernommen.`);
  },
  zurueck() { einlesen = datenEinlesen = null; offen = null; streckeAuf = ''; dokument = null; kreisAuf = null; zeichnen(); },
  oeffnen(id) { einlesen = datenEinlesen = null; offen = +id; zeichnen(); $('panel').scrollTop = 0; },
  dokument: (id) => dokumentOeffnen(id),
  neu(id) {
    aendern(() => {
      const x = protokollAnlegen(z.S, id as ProtokollArt, umfangVorschlag(z.S, z.pruefung!, id as ProtokollArt), heute(), id === 'daten' ? streckenVorschlag(z.S, z.regeln!) : []), j = z.regeln!.pruefung?.naechstePruefungJahre;
      if (x.art === 'daten') { const k = zielKategorie(z.S); if (k) x.angaben.klasse = k; }
      if (mitKreisen(x.art) && j) x.angaben.naechste = String(+x.datum.slice(0, 4) + j) + (x.datum.endsWith('02-29') ? '-02-28' : x.datum.slice(4));
      offen = x.id;
    });
    $('panel').scrollTop = 0;
  },
  kreis(id) { kreisAuf = kreisAuf === +id ? null : +id; zeichnen(); },
  strecke(id) { streckeAuf = streckeAuf === id ? '' : id; zeichnen(); },
  punkt(id, el) { const x = entwurf()!; aendern(() => { const e = el.dataset.wert as 'ok', t = x.punkte[id]?.text; if (x.punkte[id]?.e === e) delete x.punkte[id]; else x.punkte[id] = { e, ...(t && e !== 'ok' ? { text: t } : {}) }; }); },
  mangel() { aendern(() => { (entwurf()!.maengel ??= []).push({ text: '' }); }); },
  mangelweg(id) { aendern(() => { const x = entwurf()!; x.maengel!.splice(+id, 1); if (!x.maengel!.length) delete x.maengel; }); },
  ausbefunden() {
    aendern(() => {
      const x = entwurf()!, l = (x.maengel ??= []);
      for (const b of z.S.befunde ?? []) if ((b.stufe === 'mangel' || b.stufe === 'gefahr') && !b.erledigt && b.text && !l.some((m) => m.text === b.text)) l.push({ text: b.text, ...(b.frist ? { frist: b.frist } : {}) });
    });
  },
  geraetraus(id) { aendern(() => { const x = entwurf()!; x.messgeraete!.splice(+id, 1); if (!x.messgeraete!.length) delete x.messgeraete; }); },
  async geraetneu() {
    const [name, nr, bis] = ['mg-name', 'mg-nr', 'mg-bis'].map((i) => $<HTMLInputElement>(i).value.trim());
    if (!name || !nr || !bis) throw Error('Bitte Typ, Seriennummer und Datum eintragen.');
    await z.ablage.messgeraetSpeichern({ name, nr, bis });
    geraete = await z.ablage.messgeraete();
    aendern(() => { const x = entwurf()!; x.messgeraete = [...(x.messgeraete ?? []).filter((m) => m.nr !== nr), { name, nr, bis }]; });
  },
  async unterschrift(id) {
    const x = entwurf()!, u = UNTERSCHRIFTEN[x.art].find((y) => y.k === id)!, betrieb = id !== 'auftraggeber';
    const v = await unterschreiben(u.name, betrieb ? z.konto?.name ?? '' : x.angaben.auftraggeber ?? '', u.quali ? z.konto?.qualifikation ?? '' : undefined);
    if (!v || entwurf() !== x || z.nurLesen) return;
    aendern(() => { x.unterschriften = [...(x.unterschriften ?? []).filter((y) => y.k !== id), { k: id, ...v, zeit: new Date().toISOString(), summe: inhaltSumme(z.S, x, z.regeln!) }]; });
  },
  abschliessen() { if (sicher !== 'abschliessen') { sicher = 'abschliessen'; return zeichnen(); } sicher = ''; return abschliessen(entwurf()!); },
  weg() { if (sicher !== 'weg') { sicher = 'weg'; return zeichnen(); } sicher = ''; aendern(() => { z.S.protokolle = z.S.protokolle!.filter((x) => x.id !== offen); if (!z.S.protokolle.length) delete z.S.protokolle; offen = null; }); },
  drucken: () => drucken('Entwurf'),
  async ausgeben() { const d = dokument!; await ruf('POST', `dokumente/${d.info.id}/ausgabe`, {}); drucken(`${PROTOKOLLE[d.info.art].name} ${d.info.nr}`); },
  berichtigen() {
    const { protokoll, info } = dokument!;
    aendern(() => {
      const neu = protokollAnlegen(z.S, info.art, [], heute()), { unterschriften: _, id: __, korrektur: ___, ...rest } = structuredClone(protokoll);
      Object.assign(neu, rest, { datum: heute(), korrektur: { id: info.id, nr: info.nr, grund: '' } });
      offen = neu.id;
      dokument = null;
    });
  },
  async leeren() {
    if (sicher !== 'leeren') { sicher = 'leeren'; return zeichnen(); }
    sicher = '';
    await ruf('POST', `dokumente/${dokument!.info.id}/leeren`, {});
    dokument = null;
    await protokolleHolen(true);
  },
};
/** Auch beim Ansehen erlaubt */
export const PROTOKOLL_LESEN = new Set(['zurueck', 'oeffnen', 'dokument', 'kreis', 'strecke', 'drucken', 'ausgeben']);
export async function protokollKlick(el: HTMLButtonElement) {
  const was = el.dataset.protact!;
  if (z.nurLesen && !PROTOKOLL_LESEN.has(was)) return;
  if (was !== sicher) sicher = '';
  try { await AKTIONEN[was](el.dataset.id ?? '', el); } catch (e) { toast((e as Error).message, 7000); }
}
