/** Übergabe an Handwerkersoftware im Schritt „Unterlagen“ */
import type { Materialliste } from '../rechnen/material';
import { csv } from '../rechnen/kabel';
import { gaebX83, leistungen, tabelle, xlsx, type Mengen } from '../rechnen/uebergabe';
import { toast } from './hilfen';
import { speichern } from './kabel';
import { warntext } from './unterlagen';
import { z, zeichnen } from './zustand';

let gewaehlt: Mengen = 'plan';
/** Ohne Aufmaß gelten immer die geplanten Mengen. */
const mengen = (): Mengen => (z.S.aufmass?.length ? gewaehlt : 'plan');

export function uebergabeFelder(m: Materialliste): string {
  const n = leistungen(z.S, m, mengen()).length, aus = n ? '' : ' disabled';
  return '<h3>An Handwerkersoftware übergeben</h3>'
    + (z.S.aufmass?.length ? `<label>Mengen<select id="f-uebergabe" data-uebergabe><option value="plan">aus dem Plan</option><option value="aufmass"${mengen() === 'aufmass' ? ' selected' : ''}>aus dem Aufmaß</option></select></label>` : '')
    + `<button class="wide" data-kabelact="x83"${aus}>GAEB-Datei (X83) speichern</button><button class="wide" data-kabelact="xlsx"${aus}>Excel-Datei speichern</button><button class="wide" data-kabelact="matcsv"${aus}>CSV-Datei speichern</button>`
    + '<p class="note">GAEB enthält Positionen und Mengen ohne Preise, zum Kalkulieren im eigenen Programm. Excel und CSV enthalten auch Ihre Preise. Kunde und Anschrift gehen nicht mit, der Projektname schon.</p>';
}
export function uebergabeEingabe(el: HTMLSelectElement) { gewaehlt = el.value as Mengen; zeichnen(); }

export function uebergeben(was: 'x83' | 'xlsx' | 'matcsv') {
  if (!z.material) return;
  const l = leistungen(z.S, z.material, mengen()), jetzt = new Date(), datum = `${jetzt.getFullYear()}-${String(jetzt.getMonth() + 1).padStart(2, '0')}-${String(jetzt.getDate()).padStart(2, '0')}`;
  if (!l.length) return toast('Es gibt noch keine Positionen.');
  if (was === 'x83') speichern('Leistungsverzeichnis', gaebX83(z.S, l, { datum, version: __VERSION__, hinweis: warntext(!!z.regeln?.platzhalter, !!z.regeln?.richtwerte) }), 'x83', 'application/xml');
  else if (was === 'xlsx') speichern('Materialliste', xlsx('Materialliste', tabelle(l)), 'xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  else speichern('Materialliste', csv(tabelle(l)));
}
