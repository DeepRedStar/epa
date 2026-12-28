/** Gemeinsamer Zustand der Oberfläche, Speicherung und Rückgängig. */
import type { GeraeteVorlage, Projekt, Punkt } from '../modell/typen';
import type { Ebenen } from '../import/dxf';
import { geschoss, geschossSicht, startGeschoss } from '../modell/geschosse';
import { stromkreiseBilden, wegeBerechnen, type Stromkreise, type Weg } from '../modell/leitungswege';
import { aufraeumen, leeresProjekt } from '../modell/projekt';
import { projektPruefen, type Pruefung, type VerteilerPruefung } from '../rechnen/pruefung';
import { materialErmitteln, type Materialliste } from '../rechnen/material';
import type { Regeln } from '../rechnen/regeln';
import { browserAblage, type Ablage } from './ablage';

export type Schritt = 'import' | 'rooms' | 'openings' | 'devices' | 'cables' | 'verteiler' | 'check' | 'unterlagen';
export type Werkzeug =
  | 'select' | 'room' | 'wall' | 'name' | 'scale' | 'door' | 'window' | 'socket' | 'switch' | 'lamp' | 'big' | 'board' | 'sub' | 'dose' | 'schalt' | 'cable' | 'steig';

/** Angemeldeter Nutzer; im Browser-Modus gibt es nur den Namen */
export interface Konto { name: string; email?: string; rolle?: 'admin' | 'meister' | 'mitarbeiter'; betreiber?: boolean; firma?: string }

export type Ziehen =
  | { k: 'room' | 'wall'; p: Punkt; q: Punkt }
  | { k: 'pan'; x: number; y: number; cx: number; cy: number }
  | { k: 'move'; id: number; s0: string; x: number; y: number; on?: boolean };

export type VorlagenDatei = { src: string } | { layers: Ebenen };

/** Geladene Vorlagen nach ID */
export const vorlagen: Record<string, VorlagenDatei> = {};

export const z = {
  S: leeresProjekt(),
  /** Offenes Projekt, null in der Übersicht */
  P: null as { id: string } | null,
  ablage: browserAblage as Ablage,
  konto: null as Konto | null,
  /** Eigene Vorlagen für Großverbraucher */
  eigene: [] as GeraeteVorlage[],
  /** Projekt nur ansehen: kein Recht oder jemand anderes bearbeitet gerade */
  nurLesen: false,
  /** Geschoss, das der Plan zeigt */
  g: 0,
  /** 3D zeigt alle Geschosse */
  ganz: false,
  step: 'rooms' as Schritt,
  tool: 'select' as Werkzeug,
  /** Ausgewähltes Element */
  sel: null as number | null,
  /** Erstes Gerät beim Leitungziehen */
  from: null as number | null,
  /** Schaltgruppe, die das Werkzeug „Schaltung“ gerade zusammenstellt */
  gruppe: null as number | null,
  /** Punkte für den Maßstab */
  cal: [] as Punkt[],
  drag: null as Ziehen | null,
  /** Mauszeiger für die Vorschau */
  ptr: null as Punkt | null,
  cam: { x: 4, y: 3, k: 60 },
  view: (innerWidth <= 620 ? 'plan' : 'both') as 'plan' | 'both' | 'd3',
  xray: true,
  undo: [] as string[],
  redo: [] as string[],
  // Berechnetes
  wege: new Map() as Map<number, Weg | null>,
  kreise: { liste: [], vonLeitung: new Map(), vonGeraet: new Map() } as Stromkreise,
  regeln: null as Regeln | null,
  regelFehler: '',
  pruefung: null as Pruefung | null,
  /** Geräte-ID des Verteilers, den der Schritt „Verteiler“ zeigt */
  v: 0,
  /** Dessen Ergebnis; alle stehen in z.pruefung.verteiler */
  verteiler: null as VerteilerPruefung | null,
  material: null as Materialliste | null,
};

/** Geschoss, an dem gearbeitet wird, und das Projekt mit nur diesem Geschoss */
export const aktuell = () => geschoss(z.S, z.g) ?? z.S.geschosse[0];
export const sicht = () => geschossSicht(z.S, aktuell().id);

/** Lädt fehlende Vorlagen aller Geschosse */
export async function vorlagenHolen(id: string, S: Projekt) {
  await Promise.all(S.geschosse.map(async ({ bg }) => {
    if (!bg || vorlagen[bg.id]) return;
    const f = await z.ablage.vorlageLaden(id, bg.id);
    if (f) vorlagen[bg.id] = f;
  }));
}

export function berechnen() {
  if (!geschoss(z.S, z.g)) z.g = startGeschoss(z.S);
  z.wege = wegeBerechnen(z.S);
  z.kreise = stromkreiseBilden(z.S);
  z.pruefung = z.regeln && projektPruefen(z.S, z.wege, z.kreise, z.regeln);
  z.verteiler = z.pruefung && (z.pruefung.verteiler.find((v) => v.id === z.v) ?? z.pruefung.verteiler[0]);
  z.material = z.pruefung && z.regeln && materialErmitteln(z.S, z.wege, z.pruefung, z.regeln);
}

export function speichern() {
  if (z.P && !z.nurLesen) z.ablage.speichern(z.P.id, z.S, z.step);
}

/** Wird von main.ts gesetzt und zeichnet alle Ansichten neu. */
let zeichner: () => void = () => {};
export const zeichnerSetzen = (f: () => void) => { zeichner = f; };
export const zeichnen = () => zeichner();

/** Jede Änderung am Projekt läuft hier durch: merken, ändern, aufräumen, speichern, zeichnen. */
export function aendern(f: () => void) {
  if (z.nurLesen) return zeichnen(); // setzt auch Eingabefelder zurück
  schrittMerken(JSON.stringify(z.S));
  f();
  aufraeumen(z.S);
  speichern();
  zeichnen();
}
export function schrittMerken(vorher: string) {
  z.undo.push(vorher);
  if (z.undo.length > 80) z.undo.shift();
  z.redo = [];
}
export function zurueck(von: string[], nach: string[]) {
  if (z.nurLesen) return;
  const s = von.pop();
  if (s == null) return;
  nach.push(JSON.stringify(z.S));
  z.S = JSON.parse(s);
  z.sel = z.from = null;
  speichern();
  zeichnen();
}
