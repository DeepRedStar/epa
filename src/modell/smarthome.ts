/** Smart-Home-Systeme: Welche Bauarten es gibt und was sie zusätzlich brauchen. Bewusst ohne Bestellnummern und Höchstlasten. */
import type { Projekt, Schaltgruppe, SmartSystem } from './typen';

export type Bauart = 'bus' | 'funk' | 'dose';
interface System { name: string; arten: Bauart[]; zentrale?: Partial<Record<Bauart, string>>; hinweis: string }
const ueberall = (t: string) => ({ bus: t, funk: t, dose: t });
export const SYSTEME: Record<SmartSystem, System> = {
  knx: { name: 'KNX', arten: ['bus', 'funk', 'dose'], hinweis: 'Herstellerübergreifend, wird mit der ETS programmiert.' },
  loxone: { name: 'Loxone', arten: ['bus', 'funk', 'dose'], zentrale: ueberall('Loxone Miniserver'), hinweis: 'Bus heißt hier Tree, Funk heißt Air. Der Miniserver braucht Platz im Verteiler.' },
  hmip: { name: 'Homematic IP', arten: ['bus', 'funk', 'dose'], zentrale: { funk: 'Homematic IP Access Point oder Zentrale', dose: 'Homematic IP Access Point oder Zentrale' }, hinweis: 'Bus heißt hier Wired. Der Wired Access Point im Verteiler versorgt ihn.' },
  freeathome: { name: 'Busch-free@home', arten: ['bus', 'funk', 'dose'], zentrale: ueberall('Busch-free@home System Access Point'), hinweis: 'Bus und Funk lassen sich mischen.' },
  enet: { name: 'eNet (Gira, Jung)', arten: ['funk', 'dose'], zentrale: { funk: 'eNet Server', dose: 'eNet Server' }, hinweis: 'Reines Funksystem.' },
  eltako: { name: 'Eltako', arten: ['funk', 'dose'], zentrale: { funk: 'Eltako Funkantennenmodul' }, hinweis: 'Funktaster senden an das Antennenmodul im Verteiler.' },
  shelly: { name: 'Shelly', arten: ['funk', 'dose'], hinweis: 'Funkt über das WLAN, eine Zentrale ist nicht nötig. Im Verteiler ist der Empfang oft schwach, dort Geräte mit Netzwerkanschluss vorsehen.' },
};
export const SYSTEMARTEN = Object.keys(SYSTEME) as SmartSystem[];
export const bauart = (g: Schaltgruppe): Bauart | undefined => g.steuerung ?? (g.dose ? 'dose' : undefined);

/** Stellt eine Schaltung um. Das System bleibt nur, wenn es die Bauart gibt; sonst zählt das zuletzt im Projekt gewählte. */
export function bauartSetzen(g: Schaltgruppe, neu: Bauart | undefined, S?: Projekt) {
  delete g.steuerung;
  delete g.dose;
  if (!neu) { delete g.system; return; }
  if (neu === 'dose') {
    g.dose = true;
    if (g.art === 'wechsel' || g.art === 'kreuz' || g.art === 'uhr') { g.art = g.stellen.length > 1 ? 'stromstoss' : 'aus'; delete g.uhr; }
  } else g.steuerung = neu;
  const passt = (s?: SmartSystem) => !!s && SYSTEME[s].arten.includes(neu), vorher = S?.gruppen.map((x) => x.system).findLast(passt);
  if (!passt(g.system)) { if (vorher) g.system = vorher; else delete g.system; }
}
/** Verwendete Systeme und was sie als Zentrale brauchen */
export function zentralen(S: Projekt): string[] {
  return [...new Set(S.gruppen.flatMap((g) => { const b = bauart(g), t = g.system && b && SYSTEME[g.system].zentrale?.[b]; return t ? [t] : []; }))];
}
export const systemName = (g: Schaltgruppe) => (g.system ? SYSTEME[g.system].name : '');
