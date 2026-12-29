/** Projekt als einzelne Datei: zum Sichern, Weitergeben und für den Umzug auf ein anderes Gerät. */
import { DatenFehler, projektLesen, vorlagenDateiLesen, vorlagenId } from './pruefen';
import type { Projekt } from './typen';

type Datei = ReturnType<typeof vorlagenDateiLesen>;
const FORMAT = 'elektroplaner-projekt';
export const ENDUNG = '.elektroplan.json';

/** Eingelesene Pläne und Fotos, auf die das Projekt verweist */
export const dateienVon = (S: Projekt) => [...S.geschosse.flatMap((g) => (g.bg ? [g.bg.id] : [])), ...(S.befunde ?? []).flatMap((b) => b.fotos ?? []), ...(S.durchgaenge ?? []).flatMap((x) => x.fotos ?? []), ...Object.values(S.anmeldungen ?? {}).flatMap((a) => a.fotos ?? [])];

export const projektdateiSchreiben = (S: Projekt, schritt: string, dateien: Record<string, Datei>, version: string, zeit: string) =>
  JSON.stringify({ format: FORMAT, version, gesichert: zeit, schritt, projekt: S, dateien });

const teile = (v: string) => v.split('.').map(Number);
const neuer = (a: string, b: string) => { const x = teile(a), y = teile(b), i = [0, 1, 2].find((k) => x[k] !== y[k]); return i != null && x[i] > y[i]; };

export interface Projektdatei { S: Projekt; schritt: string; dateien: Record<string, Datei>; /** Pläne und Fotos, die schon beim Sichern fehlten */ fehlend: number }
/** Liest streng wie der Server. Pläne und Fotos bekommen neue Kennungen, sonst teilten sich Original und Kopie eine Datei. */
export function projektdateiLesen(text: string, version: string, neueId: (i: number) => string): Projektdatei {
  let o: Record<string, unknown>;
  try { o = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new DatenFehler('Diese Datei ist beschädigt oder keine Projektdatei.'); }
  if (!o || typeof o !== 'object' || o.format !== FORMAT) throw new DatenFehler('Das ist keine Projektdatei des Elektroplaners.');
  // Unbekannte Angaben gingen beim Lesen still verloren
  if (typeof o.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(o.version)) throw new DatenFehler('In der Projektdatei fehlt die Version.');
  if (neuer(o.version, version)) throw new DatenFehler(`Die Projektdatei stammt aus Version ${o.version}, hier läuft ${version}. Bitte zuerst die App aktualisieren.`);
  const S = projektLesen(o.projekt), alt = [...new Set(dateienVon(S))], roh = (o.dateien && typeof o.dateien === 'object' ? o.dateien : {}) as Record<string, unknown>, dateien: Projektdatei['dateien'] = {};
  const neu = new Map(alt.map((id, i) => [id, vorlagenId(neueId(i))])), tausch = (l?: string[]) => l?.forEach((id, i) => { l[i] = neu.get(id)!; });
  let fehlend = 0;
  for (const id of alt) if (Object.hasOwn(roh, id)) dateien[neu.get(id)!] = vorlagenDateiLesen(roh[id]); else fehlend++;
  for (const g of S.geschosse) if (g.bg) g.bg.id = neu.get(g.bg.id)!;
  for (const x of [...(S.befunde ?? []), ...(S.durchgaenge ?? []), ...Object.values(S.anmeldungen ?? {})]) tausch(x.fotos);
  return { S, schritt: typeof o.schritt === 'string' ? o.schritt : 'rooms', dateien, fehlend };
}
