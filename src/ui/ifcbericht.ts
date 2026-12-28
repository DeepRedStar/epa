/** Zeigt nach einem IFC-Import, was übernommen wurde und was fehlt. */
import type { IfcErgebnis } from '../import/ifcprojekt';
import { $, esc } from './hilfen';

export function berichtZeigen({ zahlen, hinweise }: IfcErgebnis, neuesProjekt: boolean) {
  const d = $<HTMLDialogElement>('ifcDialog');
  d.innerHTML = `<h2>Gebäudemodell übernommen</h2>${neuesProjekt ? '<p>Es liegt in einem neuen Projekt, Ihr bisheriges ist unverändert.</p>' : ''}
    <dl class="werte">${zahlen.map(([t, n]) => `<dt>${esc(t)}</dt><dd>${n}</dd>`).join('')}</dl>
    ${hinweise.length ? `<h3>Bitte prüfen</h3><ul>${hinweise.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    <p class="note">Türanschläge stehen nicht sicher im Modell. Möbel, Treppen und andere Bauteile erscheinen blass im Plan, die IFC-Datei selbst wird nicht gespeichert.</p>
    <form method="dialog" class="knoepfe"><button class="go">Zum Plan</button></form>`;
  d.showModal();
}
