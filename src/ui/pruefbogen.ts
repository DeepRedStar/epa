/** Druckt den Prüfbogen für Grenzwerte. Er steht neben der App und ist nur auf dem Papier zu sehen. */
import { pruefbogen, type Bogenabschnitt } from '../rechnen/pruefbogen';
import { BELASTUNG, type Regeldaten } from '../rechnen/regelfelder';
import { esc } from './hilfen';

const KOPF = '<thead><tr><th>Angabe</th><th>Wert in der App</th><th>Richtiger Wert</th><th>Quelle mit Ausgabe und Abschnitt</th><th>Geprüft</th></tr></thead>', HAKEN = '<td class="kaestchen">☐</td>';
function teil(l: Bogenabschnitt[]): string {
  return l.map((a) => `<h3>${esc(a.titel)}</h3>`
    + (a.belastung ? `<p>Strombelastbarkeit in A</p><table class="belastung"><thead><tr><th>mm²</th>${BELASTUNG.map((b) => `<th>${b.v}, ${b.a === 'zweiAdern' ? 2 : 3} Adern</th>`).join('')}<th>Quelle</th><th>Geprüft</th></tr></thead><tbody>${a.belastung.map((x) => `<tr><td>${esc(x.q)}</td>${x.werte.map((w) => `<td>${esc(w)}</td>`).join('')}<td></td>${HAKEN}</tr>`).join('')}</tbody></table><p>${[...new Map(BELASTUNG.map((b) => [b.v, b.name]))].map(([k, n]) => `${k}: ${n}`).join(', ')}</p>` : '')
    + (a.zeilen.length ? `<table class="werteliste">${KOPF}<tbody>${a.zeilen.map((x) => `<tr><td>${esc(x.titel)}</td><td>${esc(x.wert).replace(/\n/g, '<br>')}${x.einheit ? ` ${esc(x.einheit)}` : ''}</td><td></td><td></td>${HAKEN}</tr>`).join('')}</tbody></table>` : '')).join('');
}

/** `vorlage` ist null, wenn der Server eine geprüfte Datei mitbringt */
export function bogenHtml(d: Regeldaten, vorlage: Regeldaten | null, stand: string): string {
  const b = pruefbogen(d, vorlage), feld = (t: string) => `<tr><th scope="row">${t}</th><td></td></tr>`;
  return `<article class="blatt bogen"><header><div><h2>Prüfbogen für Grenzwerte</h2><b>${esc(stand)}</b></div><div>${new Date().toLocaleDateString('de-DE')}</div></header>`
    + `<p>Für eine Elektrofachkraft mit Zugang zu den gültigen Normen. Bitte jeden Wert vergleichen, Abweichungen und Quelle eintragen und abhaken.</p><p>Herkunft laut Datei: ${esc(d.quelle || 'keine Angabe')}</p>`
    + (b.anzahl.erfunden ? `<h2>1. Noch wie in den erfundenen Platzhaltern (${b.anzahl.erfunden})</h2><p class="achtung">Diese Werte sind erfunden. Einzelne können zufällig stimmen.</p>${teil(b.erfunden)}` : '')
    + (b.anzahl.eigene ? `<h2>${b.anzahl.erfunden ? '2. ' : ''}${vorlage ? 'Eigene oder belegte' : 'Alle'} Werte (${b.anzahl.eigene})</h2>${teil(b.eigene)}` : '')
    + (b.weggelassen.length ? `<h3>Weggelassen, wird nicht geprüft</h3><p>${b.weggelassen.map(esc).join(', ')}</p>` : '')
    + `<div class="schluss"><h3>Bestätigung</h3><table class="angaben"><tbody>${['Name', 'Qualifikation', 'Betrieb', 'Ort, Datum', 'Unterschrift'].map(feld).join('')}</tbody></table><p>Der Bogen gibt in der App nichts frei. Danach die Werte eintragen und dort bestätigen. Ausgefüllte Bögen mit Normwerten bitte nicht veröffentlichen.</p></div></article>`;
}

export function bogenDrucken(d: Regeldaten, vorlage: Regeldaten | null, stand: string) {
  document.getElementById('bogen')?.remove();
  const e = document.createElement('div'), titel = document.title;
  e.id = 'bogen';
  e.innerHTML = bogenHtml(d, vorlage, stand);
  document.body.append(e);
  document.title = 'Prüfbogen Grenzwerte';
  addEventListener('afterprint', () => { document.title = titel; e.remove(); }, { once: true });
  print();
}
