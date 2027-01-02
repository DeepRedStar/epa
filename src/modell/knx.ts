/** KNX-Gruppenadressen aus den Schaltungen: dreistufig, mit einer festen Nummer je Schaltung. */
import { geschoss, geschossVon } from './geschosse';
import { antriebVon } from './grossgeraete';
import { geraet, geraetName } from './projekt';
import { raumVon } from './raeume';
import { kennung } from './schaltung';
import { bauart } from './smarthome';
import type { Projekt, Schaltgruppe } from './typen';

export interface Gruppenadresse {
  haupt: number; mittel: number; unter: number;
  name: string;
  /** Datenpunkttyp als Haupt- und Untertyp, 1.001 ist [1, 1] */
  dpt: [number, number];
  /** Kennbuchstabe der Schaltung; fehlt bei zentralen Adressen */
  kennung?: string;
  text: string;
}
export interface KnxPlan {
  adressen: Gruppenadresse[];
  /** Nummer je Schaltung, auch vorgeschlagene */
  nummern: Map<number, number>;
  /** Mindestens eine Nummer ist noch nicht festgeschrieben */
  vorlaeufig: boolean;
  /** Schaltungen, für die keine Nummer mehr frei ist */
  ohneNummer: number;
}

/** Die letzte Stelle einer Adresse reicht bis 255 */
export const KNX_MAX = 255;
const LICHT = 1, ANTRIEB = 2, STECKDOSE = 3, ZENTRAL = 5;
const SCHALTEN = { 0: 'Schalten', 1: 'Dimmen', 2: 'Helligkeit', 3: 'Status Schalten', 4: 'Status Helligkeit' };
export const KNX_GRUPPEN: Record<number, { name: string; mittel: Record<number, string> }> = {
  [LICHT]: { name: 'Beleuchtung', mittel: SCHALTEN },
  [ANTRIEB]: { name: 'Rollladen und Sonnenschutz', mittel: { 0: 'Auf und Ab', 1: 'Stopp', 2: 'Position', 3: 'Status Position', 4: 'Lamelle', 5: 'Status Lamelle' } },
  [STECKDOSE]: { name: 'Steckdosen', mittel: SCHALTEN },
  [ZENTRAL]: { name: 'Zentral', mittel: { 0: 'Beleuchtung', 1: 'Rollladen und Sonnenschutz' } },
};
export const adressText = (a: Gruppenadresse) => `${a.haupt}/${a.mittel}/${a.unter}`;
export const dptText = ([h, u]: [number, number]) => `${h}.${String(u).padStart(3, '0')}`;

export const istKnx = (g: Schaltgruppe) => g.system === 'knx' && !!bauart(g) && g.lasten.length > 0;

/** Festgeschriebene Nummern bleiben, neue zählen hinter der höchsten je vergebenen weiter. So bekommt keine Adresse später eine andere Bedeutung. */
function nummernVergeben(S: Projekt) {
  let n = Math.max(S.knxNr ?? 0, ...S.gruppen.map((g) => g.knx ?? 0));
  const nummern = new Map<number, number>();
  let vorlaeufig = false, ohneNummer = 0;
  for (const g of S.gruppen.filter(istKnx)) {
    if (g.knx == null && n >= KNX_MAX) { ohneNummer++; continue; }
    if (g.knx == null) vorlaeufig = true;
    nummern.set(g.id, g.knx ?? ++n);
  }
  return { nummern, vorlaeufig, ohneNummer };
}
export function knxFestschreiben(S: Projekt, nummern: Map<number, number>) {
  for (const g of S.gruppen) { const n = nummern.get(g.id); if (n != null) g.knx = n; }
  S.knxNr = Math.max(S.knxNr ?? 0, ...nummern.values());
}
export function knxFreigeben(S: Projekt) {
  for (const g of S.gruppen) delete g.knx;
  delete S.knxNr;
}

export function knxPlan(S: Projekt): KnxPlan {
  const r = nummernVergeben(S), adressen: Gruppenadresse[] = [], gruppen = S.gruppen.filter((g) => r.nummern.has(g.id));
  const einmal = (l: string[]) => [...new Set(l.filter(Boolean))];
  for (const g of gruppen) {
    const nr = r.nummern.get(g.id)!, lasten = g.lasten.map((id) => geraet(S, id)!), licht = lasten.some((d) => d.t === 'lamp'), antriebe = lasten.map(antriebVon).filter((a) => !!a);
    const haupt = g.art === 'jalousie' ? ANTRIEB : licht ? LICHT : STECKDOSE, k = kennung(S, g);
    const ort = (ids: number[]) => einmal(ids.map((id) => { const d = geraet(S, id)!; return [S.geschosse.length > 1 ? geschoss(S, geschossVon(S, d))?.name : '', raumVon(S, d)?.name].filter(Boolean).join(' '); }));
    const name = [ort(g.lasten).slice(0, 2).join(' + '), einmal(lasten.map(geraetName)).slice(0, 2).join(' + '), nr].filter(Boolean).join(' ');
    const stellen = ort(g.stellen), text = `Schaltung ${k}${stellen.length ? `, bedient in ${stellen.join(', ')}` : ''}`;
    const neu = (mittel: number, dpt: [number, number]) => void adressen.push({ haupt, mittel, unter: nr, name: `${name} ${KNX_GRUPPEN[haupt].mittel[mittel]}`, dpt, kennung: k, text });
    if (haupt === ANTRIEB) {
      const lamelle = antriebe.some((a) => a.art === 'jalousie');
      // Bei Jalousien verstellt derselbe Befehl auch die Lamelle schrittweise
      neu(0, [1, 8]); neu(1, lamelle ? [1, 7] : [1, 10]); neu(2, [5, 1]); neu(3, [5, 1]);
      if (lamelle) { neu(4, [5, 1]); neu(5, [5, 1]); }
      continue;
    }
    const dimmen = licht && !!g.dimmen;
    neu(0, [1, 1]);
    if (dimmen) { neu(1, [3, 7]); neu(2, [5, 1]); }
    neu(3, [1, 11]);
    if (dimmen) neu(4, [5, 1]);
  }
  const zentral = (mittel: number, unter: number, name: string, dpt: [number, number], text: string) => void adressen.push({ haupt: ZENTRAL, mittel, unter, name, dpt, text });
  if (adressen.some((a) => a.haupt === LICHT)) zentral(0, 1, 'Zentral Licht Schalten', [1, 1], 'Für alle Leuchten, zum Beispiel Alles aus');
  const beteiligt = (f: 'zentral' | 'waechter') => gruppen.filter((g) => g.art === 'jalousie' && g[f]).map((g) => kennung(S, g)).join(', ');
  if (beteiligt('zentral')) zentral(1, 1, 'Zentral Antriebe Auf und Ab', [1, 8], `Schaltungen ${beteiligt('zentral')}`);
  if (beteiligt('waechter')) zentral(1, 2, 'Zentral Antriebe Alarm vom Wächter', [1, 5], `Schaltungen ${beteiligt('waechter')}`);
  adressen.sort((a, b) => a.haupt - b.haupt || a.mittel - b.mittel || a.unter - b.unter);
  return { adressen, ...r };
}
