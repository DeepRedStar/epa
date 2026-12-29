/** Prüfseite für die Prüfsumme auf einem gedruckten Dokument, ohne Anmeldung. */
import { PROTOKOLLE } from '../modell/protokoll';
import type { ProtokollArt } from '../modell/typen';
import { zeitText } from '../rechnen/dokument';
import { ruf } from './ablage';
import { $, esc } from './hilfen';

export async function belegseite(): Promise<boolean> {
  const summe = /^#beleg=([0-9a-f]{64})$/.exec(location.hash)?.[1];
  if (!summe) return false;
  let titel = 'Dokument ist echt', text: string;
  try {
    const d = await ruf<{ nr: number; art: ProtokollArt; erstellt: string; firma: string; ersetzt_durch: number | null; stand: string }>('POST', 'beleg', { summe });
    text = `${PROTOKOLLE[d.art].name} Nr. ${d.nr} von ${d.firma}, abgeschlossen am ${zeitText(d.erstellt)}. `;
    if (d.stand === 'veraendert') { titel = 'Dokument wurde verändert'; text += 'Der gespeicherte Inhalt passt nicht mehr zur Prüfsumme.'; }
    else text += d.stand === 'geloescht' ? 'Der Inhalt wurde nach Ablauf der Aufbewahrung gelöscht.' : 'Es liegt unverändert auf diesem Server. Vergleichen Sie Nummer, Datum und Inhalt mit Ihrem Ausdruck.';
    if (d.ersetzt_durch) text += ` Es wurde durch Nr. ${d.ersetzt_durch} berichtigt.`;
  } catch (e) { titel = 'Nicht bestätigt'; text = (e as Error).message; }
  $('app').inert = true;
  $('home').hidden = false;
  $('home').innerHTML = `<div class="top b"><div class="in"><h1>${titel}</h1><p>${esc(text)}</p></div></div><div class="b"><div class="in"><p>Prüfsumme</p><p><code style="overflow-wrap:anywhere">${summe}</code></p></div></div>`;
  return true;
}
