/** Übergabe an Handwerkersoftware im Schritt „Unterlagen“ */
import type { Materialliste } from '../rechnen/material';
import { csv } from '../rechnen/kabel';
import { gaebX83, leistungen, tabelle, xlsx, type Mengen } from '../rechnen/uebergabe';
import { zipBauen } from '../rechnen/zip';
import { dxfPlan } from './dxfplan';
import { toast } from './hilfen';
import { speichern } from './kabel';
import { warntext } from './unterlagen';
import { z, zeichnen } from './zustand';

/** JJJJ-MM-TT nach der Uhr des Geräts */
const heute = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const mitWaenden = () => z.S.geschosse.filter((f) => z.S.walls.some((w) => w.g === f.id));
export const zeichnungFelder = () => {
  const l = mitWaenden(), passend = l.some((f) => f.bg?.k === 'dxf' && f.bg.o);
  return `<h3>Zeichnung für CAD-Programme</h3><button class="wide" data-kabelact="dxf"${l.length ? '' : ' disabled'}>Installationsplan als DXF speichern</button><p class="note">${l.length > 1 ? 'Je Geschoss eine Datei, zusammen in einem ZIP-Archiv. ' : ''}Maßstäblich, mit Ebenen zum Ausblenden. ${passend ? 'Liegt genau auf dem eingelesenen DXF-Plan, in dessen Einheit und Lage.' : 'Eine Einheit ist ein Millimeter.'} Kunde und Anschrift gehen nicht mit, Projekt- und Raumnamen schon.</p>`;
};
export function dxfAusgeben() {
  const p = z.pruefung, l = mitWaenden();
  if (!l.length || !z.regeln) return toast('Es gibt noch keinen Grundriss.');
  const daten = { wege: z.wege, netzwege: z.netzwege, ...z.kreise, ip: p?.umgebung, kreise: p?.kreise.map((k) => ({ nr: k.kreis.nr, A: k.A, In: k.In })) ?? [], hinweis: warntext(z.regeln.platzhalter, z.regeln.richtwerte), datum: heute(), version: __VERSION__ };
  const plaene = l.map((f) => dxfPlan(z.S, f, daten));
  if (l.length === 1) return speichern('Installationsplan', plaene[0], 'dxf', 'image/vnd.dxf');
  speichern('Installationspläne DXF', zipBauen(plaene.map((t, i) => ({ name: `${i + 1} ${l[i].name.replace(/[\\/:*?"<>|\p{Cc}]/gu, '_')}.dxf`, inhalt: t }))), 'zip', 'application/zip');
}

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
  const l = leistungen(z.S, z.material, mengen());
  if (!l.length) return toast('Es gibt noch keine Positionen.');
  if (was === 'x83') speichern('Leistungsverzeichnis', gaebX83(z.S, l, { datum: heute(), version: __VERSION__, hinweis: warntext(!!z.regeln?.platzhalter, !!z.regeln?.richtwerte) }), 'x83', 'application/xml');
  else if (was === 'xlsx') speichern('Materialliste', xlsx('Materialliste', tabelle(l)), 'xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  else speichern('Materialliste', csv(tabelle(l)));
}
