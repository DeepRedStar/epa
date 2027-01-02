/** Aufwendige Berechnungen des Servers. Sie laufen im Rechenthread, in den Tests direkt. */
import type { Projekt } from '../src/modell/typen';
import { dokumentHtml } from '../src/rechnen/dokument';
import { freigabeErstellen } from '../src/rechnen/freigabe';
import { allesRechnen, protokollPruefen } from '../src/rechnen/protokoll';
import type { Regeln } from '../src/rechnen/regeln';

export const aufgaben = {
  freigabe: (e: { projekt: Projekt; regeln: Regeln }) => freigabeErstellen(e.projekt, e.regeln),
  /** Prüft einen Entwurf und baut das Dokument, wenn nichts mehr fehlt */
  dokument({ projekt: S, protokoll, regeln, heute }: { projekt: Projekt; protokoll: number; regeln: Regeln; heute: string }) {
    const x = S.protokolle!.find((y) => y.id === protokoll)!, p = allesRechnen(S, regeln), stand = protokollPruefen(S, x, p, regeln, heute);
    return { fehlt: stand.fehlt, blatt: stand.fehlt.length ? '' : dokumentHtml(S, x, p, regeln, stand) };
  },
};
export type Aufgaben = typeof aufgaben;
export type Rechner = <K extends keyof Aufgaben>(art: K, eingabe: Parameters<Aufgaben[K]>[0]) => Promise<ReturnType<Aufgaben[K]>>;
export type Antwort = { ergebnis: unknown } | { fehler: string; stapel?: string };
/** Rechnet an Ort und Stelle */
export const direktRechnen: Rechner = async (art, eingabe) => aufgaben[art](eingabe as never) as never;
