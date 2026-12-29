/**
 * Arbeiten ohne Netz: Geöffnete Server-Projekte liegen samt Dateien auch auf diesem Gerät. Was ohne Verbindung
 * geändert wird, bleibt hier als „offen“ stehen, bis der Server es angenommen hat.
 */
import type { Projekt } from '../modell/typen';
import { alle, holen, merken, schluessel, vergessen } from './speicher';
import type { Konto, VorlagenDatei } from './zustand';

export interface Mitgenommen {
  id: string;
  /** Konto, dem der Stand gehört; auf geteilten Geräten sieht ihn sonst niemand */
  email: string;
  /** Wie an den Server: { daten, schritt } als JSON */
  text: string;
  version: number;
  /** Noch nicht übertragen */
  offen: boolean;
  bearbeiten: boolean;
  t: number;
}
interface Datei { d: VorlagenDatei; offen: boolean }
/** So viele übertragene Projekte bleiben auf dem Gerät */
const HOECHSTENS = 15;
const P = 'projekt/', D = 'datei/';
const dateiKey = (projekt: string, id: string) => `${D}${projekt}/${id}`;

/** Ohne Netz angelegt, der Server kennt es noch nicht */
export const istNeuesProjekt = (id: string) => id.startsWith('neu-');
export const neueProjektId = () => 'neu-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);

export const projektHolen = (id: string) => holen<Mitgenommen>(P + id).catch(() => undefined);
/** false, wenn der Browser nichts speichern lässt */
export const projektMerken = (m: Mitgenommen) => merken(P + m.id, m).then(() => true, () => false);
export async function projektVergessen(id: string) {
  await vergessen(P + id).catch(() => {});
  for (const k of await schluessel(`${D}${id}/`).catch(() => [])) await vergessen(k);
}
export const mitgenommene = async (email: string) => (await alle<Mitgenommen>(P).catch(() => [])).filter((m) => m.email === email).sort((a, b) => b.t - a.t);

export async function aufraeumen(email: string, ausser?: string) {
  for (const m of (await mitgenommene(email)).filter((m) => !m.offen && m.id !== ausser).slice(HOECHSTENS)) await projektVergessen(m.id);
}
/** Beim Abmelden; Offenes bleibt liegen, bis dasselbe Konto wieder da ist */
export async function allesVergessen() {
  await vergessen('konto').catch(() => {});
  for (const m of await alle<Mitgenommen>(P).catch(() => [])) if (!m.offen) await projektVergessen(m.id);
}

export const dateiMerken = (projekt: string, id: string, d: VorlagenDatei, offen: boolean) => merken(dateiKey(projekt, id), { d, offen } satisfies Datei).then(() => true, () => false);
export const dateiHolen = async (projekt: string, id: string) => (await holen<Datei>(dateiKey(projekt, id)).catch(() => undefined))?.d ?? null;
export async function offeneDateien(projekt: string) {
  const l: { id: string; d: VorlagenDatei }[] = [];
  for (const k of await schluessel(`${D}${projekt}/`).catch(() => [])) {
    const x = await holen<Datei>(k);
    if (x?.offen) l.push({ id: k.slice(`${D}${projekt}/`.length), d: x.d });
  }
  return l;
}

/** Wer zuletzt angemeldet war, damit die App auch ohne Netz startet */
export const kontoMerken = (k: Konto) => merken('konto', k).catch(() => {});
export const kontoHolen = () => holen<Konto>('konto').catch(() => undefined);

/** Alle Dateien, auf die ein Projekt verweist: Pläne der Geschosse und Fotos */
export const dateienVon = (S: Projekt) => [...S.geschosse.flatMap((g) => (g.bg ? [g.bg.id] : [])), ...(S.befunde ?? []).flatMap((b) => b.fotos ?? []), ...(S.durchgaenge ?? []).flatMap((x) => x.fotos ?? [])];
