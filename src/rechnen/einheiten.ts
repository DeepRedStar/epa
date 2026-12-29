/** Mehrfamilienhaus: Wohnungen mit eigenem Zähler. Was direkt am Hauptverteiler hängt, läuft über den Allgemeinzähler. */
import type { Stromkreise } from '../modell/leitungswege';
import { geraet, geraetName, hatFlaeche } from '../modell/projekt';
import { raumVon } from '../modell/raeume';
import type { Projekt } from '../modell/typen';
import type { KreisPruefung, VerteilerPruefung } from './pruefung';
import { schlimmste, type Meldung, type Stufe } from './stromkreis';
import { aussenleiter } from './verteiler';

export interface EinheitErgebnis {
  /** null: Allgemeinstrom */
  id: number | null;
  name: string;
  zaehler?: string;
  verteiler: string[];
  kreise: number;
  /** Strom je Außenleiter in A, die Gleichzeitigkeit der Zuleitung eingerechnet */
  strom: [number, number, number];
  /** Vorsicherungen im Zählerschrank in A */
  In: number[];
}
export interface Einheiten { liste: EinheitErgebnis[]; meldungen: Meldung[]; stufe: Stufe }
export const ALLGEMEIN = 'Allgemeinstrom';

export function einheitenPruefen(S: Projekt, kreise: Stromkreise, ergebnis: KreisPruefung[], verteiler: VerteilerPruefung[]): Einheiten | undefined {
  if (!S.einheiten?.length) return undefined;
  const leer = (id: number | null, name: string, zaehler?: string): EinheitErgebnis => ({ id, name, ...(zaehler ? { zaehler } : {}), verteiler: [], kreise: 0, strom: [0, 0, 0], In: [] });
  const liste = S.einheiten.map((e) => leer(e.id, e.name, e.zaehler)), allgemein = leer(null, ALLGEMEIN), meldungen: Meldung[] = [];
  const melde = (stufe: Stufe, text: string) => void meldungen.push({ stufe, text }), haupt = verteiler[0];
  const zu = (uv?: number) => { const d = uv == null ? undefined : geraet(S, uv); return (d?.t === 'sub' && liste.find((x) => x.id === d.einheit)) || allgemein; };
  for (const k of kreise.liste) {
    const q = ergebnis[k.nr];
    if (k.speist != null) {
      const x = zu(k.speist);
      x.verteiler.push(geraetName(geraet(S, k.speist)!));
      x.In.push(q.In);
      (q.strom ?? [0, 0, 0]).forEach((i, L) => { x.strom[L] += i; });
    } else {
      const x = k.verteiler === haupt?.id ? allgemein : zu(k.verteiler);
      x.kreise++;
      if (x === allgemein && k.verteiler === haupt?.id && !(q.quelle === 'nur')) for (const L of aussenleiter(q, haupt.leiter[k.wurzel])) x.strom[L - 1] += q.Ib;
    }
  }
  for (const x of liste) if (!x.verteiler.length) melde('pruefen', `${x.name}: noch kein angeschlossener Unterverteiler zugeordnet.`);
  const ohne = S.devs.filter((d) => d.t === 'sub' && !S.einheiten!.some((e) => e.id === d.einheit));
  if (ohne.length) melde('pruefen', `Ohne Zuordnung, gezählt als ${ALLGEMEIN}: ${ohne.map(geraetName).join(', ')}.`);
  // In einem Raum darf nicht der Strom zweier Zähler liegen, sonst zahlt der Falsche
  const jeRaum = new Map<number, Set<EinheitErgebnis>>();
  for (const [id, nr] of kreise.vonGeraet) {
    const d = geraet(S, id), k = kreise.liste[nr], raum = d && d.t !== 'dose' && d.t !== 'sub' && d.t !== 'board' ? raumVon(S, d) : undefined;
    if (!raum || !hatFlaeche(raum)) continue;
    jeRaum.set(raum.id, (jeRaum.get(raum.id) ?? new Set()).add(k.verteiler === haupt?.id ? allgemein : zu(k.verteiler)));
  }
  for (const [id, l] of jeRaum) if (l.size > 1) melde('pruefen', `„${S.labels.find((x) => x.id === id)!.name}“ hängt an mehreren Zählern: ${[...l].map((x) => x.name).join(' und ')}. Bitte prüfen, wer diesen Strom bezahlt.`);
  const nummern = S.einheiten.flatMap((e) => (e.zaehler ? [e.zaehler] : []));
  if (new Set(nummern).size !== nummern.length) melde('unzulaessig', 'Eine Zählernummer ist doppelt eingetragen.');
  if (!meldungen.length) melde('ok', 'Jede Wohnung hat ihren eigenen Verteiler und Zähler');
  return { liste: [...liste, ...(allgemein.kreise || allgemein.verteiler.length ? [allgemein] : [])], meldungen, stufe: schlimmste(meldungen.map((m) => m.stufe)) };
}
/** Wohnungen und Zähler, solange beim Hausanschluss nichts anderes eingetragen ist */
export const zaehlerZahl = (S: Projekt) => (S.einheiten?.length ? S.einheiten.length + (S.devs.some((d) => d.t === 'board' && S.cables.some((c) => (c.a === d.id || c.b === d.id) && S.devs.find((x) => x.id === (c.a === d.id ? c.b : c.a))?.t !== 'sub')) ? 1 : 0) : undefined);
