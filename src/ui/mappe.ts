/** Kundenmappe zur Übergabe: Deckblatt, Planunterlagen ohne Preise und die abgeschlossenen Dokumente in einem Ausdruck. */
import { PROTOKOLLE } from '../modell/protokoll';
import { tagText } from '../rechnen/dokument';
import { ruf } from './ablage';
import { esc } from './hilfen';
import { dokumentFuss, fuerMappe, protokolleHolen, type Dokument, type Info } from './protokolle';
import { auswahlDruck, type Blatt } from './unterlagen';
import { z, zeichnen } from './zustand';

let projekt = '', dokumente: (Dokument & { info: Info })[] = [];
const titel = (i: Info) => `${PROTOKOLLE[i.art].name} Nr. ${i.nr}`;
export const mappeDokumente = () => (auswahlDruck.mappe && projekt === z.P?.id ? dokumente : []);

/** Stellt die Auswahl so ein, wie sie an Kunden geht */
export function mappeZusammenstellen() {
  Object.assign(auswahlDruck, { plan: true, verteiler: true, schaltungen: true, stromlauf: true, uebersicht: true, anschluss: true, gross: true, energie: true, material: true, preise: false, kabel: false, etiketten: false, bestand: false, angebot: false, aufmass: false, waende: false, rohbau: false, baustelle: false, knx: false, verzeichnis: true, mappe: true });
  return mappeLaden();
}
export async function mappeLaden() {
  const id = z.P?.id ?? '';
  projekt = id;
  dokumente = [];
  zeichnen();
  if (z.ablage.art !== 'server') return;
  await protokolleHolen(true);
  const l = await Promise.all(fuerMappe().map(async (info) => ({ ...(await ruf<Dokument>('GET', 'dokumente/' + info.id)), info })));
  if (projekt !== id || z.P?.id !== id) return;
  dokumente = l;
  zeichnen();
}
/** Jede Ausgabe eines abgeschlossenen Dokuments steht in der Kette */
export const mappeAusgeben = () => Promise.all(mappeDokumente().map((d) => ruf('POST', `dokumente/${d.info.id}/ausgabe`, {})));

export function deckblatt(blaetter: Blatt[]): Blatt {
  const l = mappeDokumente(), naechste = l.map((d) => d.info.naechste).filter((d) => d).sort()[0], fi = z.pruefung?.verteiler.some((v) => v.gruppen.some((g) => g.fi)), melder = z.E.netz?.some((n) => n.k === 'rauch');
  const hinweise = [
    ...(fi ? ['Drücken Sie regelmäßig die Prüftaste der Fehlerstrom-Schutzschalter. Den Abstand nennt der Hersteller. Löst einer nicht aus, bitte sofort eine Elektrofachkraft rufen.'] : []),
    'Löst eine Sicherung immer wieder aus, liegt ein Fehler vor. Bitte nicht wieder einschalten, sondern prüfen lassen.',
    ...(melder ? ['Rauchwarnmelder brauchen eine jährliche Prüfung nach den Angaben des Herstellers.'] : []),
    'Bohren Sie nicht senkrecht oder waagerecht neben Steckdosen, Schaltern und Leuchten. Dort liegen Leitungen, siehe Installationsplan.',
    'Änderungen an der Anlage gehören in die Hand eines eingetragenen Elektrobetriebs. Bewahren Sie diese Mappe auf und geben Sie sie bei einem Verkauf weiter.',
    ...(naechste ? [`Nächste Prüfung empfohlen bis ${tagText(naechste)}.`] : []),
  ];
  return {
    titel: 'Unterlagen zur elektrischen Anlage',
    inhalt: `<table class="angaben"><tbody>${([['Projekt', z.S.name], ['Kunde', z.S.kunde], ['Adresse', z.S.adresse], ['Elektrobetrieb', z.konto?.firma]] as const).filter(([, v]) => v).map(([a, v]) => `<tr><th scope="row">${a}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table>`
      + `<h3>Inhalt</h3><ol>${[...blaetter.map((b) => b.titel), ...l.map((d) => titel(d.info))].map((t) => `<li>${esc(t)}</li>`).join('')}</ol><h3>Hinweise für den Betrieb</h3><ul>${hinweise.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`,
  };
}
export const dokumentBlaetter = () => mappeDokumente().map((d) => `<article class="blatt dokument"><header><div><h2>${esc(titel(d.info))}</h2><b>${esc(z.S.name)}</b></div><div>${esc(d.firma)}</div></header>${d.blatt}<footer>${dokumentFuss(d)}</footer></article>`).join('');
