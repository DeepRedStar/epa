/** Auswahlfeld für das Geschoss neben den Schritten; bei nur einem Geschoss unsichtbar. */
import { $, esc } from './hilfen';
import { z } from './zustand';

export function geschossListe(zeigen: boolean, mitGanz = false) {
  const gs = $<HTMLSelectElement>('gs'), l = [...z.S.geschosse].reverse();
  gs.hidden = !zeigen || l.length < 2;
  gs.innerHTML = (mitGanz ? '<option value="0">Ganzes Haus</option>' : '') + l.map((g) => `<option value="${g.id}">${esc(g.name)}</option>`).join('');
  gs.value = String(mitGanz && z.ganz ? 0 : z.g);
}
