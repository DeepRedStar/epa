/** Kundenansicht einer freigegebenen Version: 3D-Ansicht, Installationsplan, Materialliste ohne Preise. */
import type { Aenderung } from '../rechnen/nachtrag';
import { aufNeuenStand } from '../modell/geschosse';
import type { Kundenstand } from '../rechnen/freigabe';
import { ruf } from './ablage';
import { ansichtAusrichten, ansichtBauen, ansichtGroesse } from './ansicht3d';
import { geschossListe } from './geschossliste';
import { $, esc } from './hilfen';
import { blaetterHtml, drucken, installationsplaene, netzplaene, materialblatt, vorschauAnpassen, warntext } from './unterlagen';
import { berechnen, z, zeichnerSetzen } from './zustand';

/** Was der Kunde zu einer Version geantwortet hat */
export interface Antwort { ja: boolean; name: string; bemerkung: string; zeit: string }
interface Ansicht { nr: number; erstellt: string; anfrage: string | null; antwort?: Antwort | null; seit?: number | null; aenderungen?: Aenderung[]; stand: Kundenstand; firma: string; telefon: string; email: string; rechtliches?: { impressum?: string; datenschutz?: string } }
const REITER = { d3: '3D-Ansicht', plan: 'Installationsplan', material: 'Materialliste' };
let reiter: keyof typeof REITER = 'd3', a: Ansicht, token = '', name = '', bemerkung = '', fehler = '';

const menge = (n: number, einheit: string) => `${n.toLocaleString('de-DE')} ${esc(einheit)}`;
function zustimmung() {
  if (a.anfrage == null) return '';
  const l = a.aenderungen ?? [], w = a.antwort;
  return `<section id="zustimmung"><h2>${a.seit == null ? 'Bitte um Zustimmung' : 'Änderung zur Zustimmung'}</h2>${a.anfrage ? `<p>${esc(a.anfrage).replace(/\n/g, '<br>')}</p>` : ''}`
    + (a.seit == null ? '' : l.length ? `<details${l.length < 9 ? ' open' : ''}><summary>${l.length} ${l.length === 1 ? 'Unterschied' : 'Unterschiede'} im Material zu Version ${a.seit}</summary><ul>${l.map((x) => `<li>${esc(x.name)}: ${x.alt ? `${menge(x.neu, x.einheit)} statt bisher ${menge(x.alt, x.einheit)}` : `neu, ${menge(x.neu, x.einheit)}`}</li>`).join('')}</ul></details>` : `<p>Das Material ist gleich wie in Version ${a.seit}. Es kann sich trotzdem etwas im Plan verschoben haben.</p>`)
    + (w ? `<p><b>${w.ja ? 'Zugestimmt' : 'Abgelehnt'}</b> von ${esc(w.name)} am ${new Date(w.zeit).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}${w.bemerkung ? `<br>„${esc(w.bemerkung)}“` : ''}</p>`
      : !token ? '<p class="note">Vorschau: Hier antwortet der Kunde.</p>'
        : `<label>Ihr Name<input id="zName" maxlength="100" autocomplete="name" value="${esc(name)}"></label><label>Bemerkung, freiwillig<textarea id="zText" rows="2" maxlength="1000">${esc(bemerkung)}</textarea></label><p class="warn" role="alert">${esc(fehler)}</p><div class="knoepfe links"><button class="go" data-ja="1">Version ${a.nr} zustimmen</button><button data-ja="">Ablehnen</button></div><p class="note">Ihre Antwort sieht Ihr Elektrobetrieb. Sie lässt sich danach nicht mehr ändern. Preise stehen hier nicht, dafür gilt Ihr Angebot.</p>`) + '</section>';
}
async function antworten(knopf: HTMLButtonElement) {
  for (const k of document.querySelectorAll<HTMLButtonElement>('#zustimmung button')) k.disabled = true;
  try { a.antwort = await ruf<Antwort>('POST', 'kunde/zustimmung', { token, nr: a.nr, ja: !!knopf.dataset.ja, name, bemerkung }); fehler = ''; } catch (e) { fehler = (e as Error).message; }
  zeichnen();
}

function zeichnen() {
  const datum = new Date(a.erstellt).toLocaleDateString('de-DE'), warnung = warntext(a.stand.platzhalter);
  $('steps').innerHTML = (Object.keys(REITER) as (keyof typeof REITER)[]).map((k) => `<button data-reiter="${k}"${k === reiter ? ' aria-current="step"' : ''}>${REITER[k]}</button>`).join('');
  $('d3').hidden = reiter !== 'd3';
  $('ul').hidden = reiter === 'd3';
  geschossListe(reiter === 'd3', true);
  if (reiter === 'd3') { ansichtGroesse(); ansichtBauen(); } else {
    const blaetter = reiter === 'plan' ? [...installationsplaene(a.stand.kreise), ...netzplaene()] : [materialblatt({ positionen: a.stand.positionen, hinweise: [], summe: 0, ohnePreis: 0 }, false)];
    $('ul').innerHTML = blaetterHtml(blaetter, warnung, `${esc([a.firma, a.telefon, a.email].filter(Boolean).join(', '))}`, `Version ${a.nr} vom ${datum}`);
    vorschauAnpassen();
  }
  $('panel').innerHTML = `<section><h2>${esc(z.S.name)}</h2>${z.S.adresse ? `<p>${esc(z.S.adresse)}</p>` : ''}<p>Version ${a.nr} vom ${datum}</p>${reiter === 'd3' ? '' : '<button class="go" id="kundePdf">Drucken oder als PDF speichern</button>'}<p class="note">${warnung}</p></section>${zustimmung()}`
    + `<section><h2>Ihr Elektrobetrieb</h2><p><b>${esc(a.firma)}</b></p>${a.telefon ? `<p><a href="tel:${esc(a.telefon.replace(/[^\d+]/g, ''))}">${esc(a.telefon)}</a></p>` : ''}${a.email ? `<p><a href="mailto:${esc(a.email)}">${esc(a.email)}</a></p>` : ''}</section>`
    + `<section><p class="note">Erstellt mit Elektroplaner, freie Software unter AGPL-3.0. <a href="${esc(__QUELLCODE__)}">Quellcode</a>${[[a.rechtliches?.impressum, 'Impressum'], [a.rechtliches?.datenschutz, 'Datenschutz']].map(([u, t]) => (u ? ` · <a href="${esc(u)}">${t}</a>` : '')).join('')}</p></section>`;
}

/** Zeigt Kundenlink oder interne Vorschau, wenn die Adresse darauf zeigt. Sonst false. */
export async function kundenansicht(): Promise<boolean> {
  const [, art, wert] = /^#(plan|version)=(.+)$/.exec(location.hash) ?? [];
  if (!art) return false;
  document.body.classList.add('kunde');
  if (art === 'plan') token = wert;
  try {
    const [projekt, nr] = wert.split('/');
    a = art === 'plan' ? await ruf<Ansicht>('POST', 'kunde', { token: wert }) : await ruf<Ansicht>('GET', `projekte/${encodeURIComponent(projekt)}/versionen/${encodeURIComponent(nr)}`);
  } catch (e) {
    $('app').inert = true;
    $('home').innerHTML = `<div class="top b"><div class="in"><h1>Plan nicht verfügbar</h1><p>${esc((e as Error).message)}</p></div></div>`;
    return true;
  }
  z.S = aufNeuenStand(a.stand.projekt);
  z.ganz = z.S.geschosse.length > 1;
  z.nurLesen = true;
  $('home').hidden = $('p2').hidden = true;
  document.title = z.S.name;
  $<HTMLInputElement>('pname').value = z.S.name;
  $<HTMLInputElement>('pname').disabled = true;
  $('msg3').innerHTML = '<span>Ziehen zum Drehen, mit zwei Fingern oder dem Mausrad vergrößern</span>';
  berechnen();
  zeichnerSetzen(zeichnen);
  zeichnen();
  ansichtAusrichten();
  $('gs').onchange = (e) => {
    const g = +(e.target as HTMLSelectElement).value;
    z.ganz = !g;
    if (g) z.g = g;
    zeichnen();
    ansichtAusrichten();
  };
  $('steps').onclick = (e) => {
    const k = (e.target as HTMLElement).dataset.reiter as keyof typeof REITER | undefined;
    if (k) { reiter = k; zeichnen(); $('ul').scrollTop = 0; }
  };
  $('panel').addEventListener('input', (e) => { const t = e.target as HTMLInputElement; if (t.id === 'zName') name = t.value; else if (t.id === 'zText') bemerkung = t.value; });
  $('panel').addEventListener('click', (e) => { const k = (e.target as Element).closest<HTMLButtonElement>('[data-ja]'); if (k) void antworten(k); else if ((e.target as Element).id === 'kundePdf') drucken(REITER[reiter]); });
  return true;
}
