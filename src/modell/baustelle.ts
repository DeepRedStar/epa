/** Arbeitsstand je Raum und Bautagebuch. */
import type { Arbeitsschritt, Beschriftung, Projekt, Tageseintrag } from './typen';
import { raumVon } from './raeume';
import { alsGeraet } from './netz';

export const SCHRITTE: Record<Arbeitsschritt, string> = {
  anzeichnen: 'Angezeichnet', dosen: 'Schlitze und Dosen fertig', leitungen: 'Leitungen verlegt', fotos: 'Fotos vor dem Verputzen', einbau: 'Geräte eingebaut', geprueft: 'Geprüft',
};
export const SCHRITTFOLGE = Object.keys(SCHRITTE) as Arbeitsschritt[];

/** Räume, in denen etwas zu tun ist */
export function arbeitsraeume(S: Projekt): Beschriftung[] {
  const mit = new Set([...S.devs, ...(S.netz ?? []).map(alsGeraet)].map((d) => raumVon(S, d)?.id));
  return S.labels.filter((l) => mit.has(l.id));
}
export function schrittSetzen(S: Projekt, raum: number, schritt: Arbeitsschritt, an: boolean) {
  const alle = { ...S.arbeiten }, l = SCHRITTFOLGE.filter((x) => (x === schritt ? an : alle[raum]?.includes(x)));
  if (l.length) alle[raum] = l; else delete alle[raum];
  if (Object.keys(alle).length) S.arbeiten = alle; else delete S.arbeiten;
}
/** Erledigt und insgesamt; gelöschte Räume zählen nicht */
export function fortschritt(S: Projekt): { fertig: number; gesamt: number; ohneFotos: Beschriftung[] } {
  const raeume = arbeitsraeume(S), von = (l: Beschriftung) => S.arbeiten?.[l.id] ?? [];
  return {
    fertig: raeume.reduce((s, l) => s + von(l).length, 0), gesamt: raeume.length * SCHRITTFOLGE.length,
    // Nach dem Verputzen lässt sich das nicht nachholen
    ohneFotos: raeume.filter((l) => von(l).includes('leitungen') && !von(l).includes('fotos')),
  };
}

export const tagebuchSortiert = (S: Projekt): (Tageseintrag & { i: number })[] => (S.tagebuch ?? []).map((x, i) => ({ ...x, i })).sort((a, b) => a.datum.localeCompare(b.datum) || a.i - b.i);
export const stunden = (S: Projekt) => (S.tagebuch ?? []).reduce((s, x) => ({ alle: s.alle + x.stunden, regie: s.regie + (x.regie ? x.stunden : 0) }), { alle: 0, regie: 0 });
