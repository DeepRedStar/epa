/** Gemeinsamer Zustand der Oberfläche, Speicherung und Rückgängig. */
import type { Projekt, Punkt } from '../modell/typen';
import type { Ebenen } from '../import/dxf';
import { stromkreiseBilden, wegeBerechnen, type Stromkreise, type Weg } from '../modell/leitungswege';
import { aufraeumen, leeresProjekt } from '../modell/projekt';
import { projektPruefen, type Pruefung } from '../rechnen/pruefung';
import { materialErmitteln, type Materialliste } from '../rechnen/material';
import type { Regeln } from '../rechnen/regeln';
import { verteilerPruefen, vKreise, type VerteilerErgebnis } from '../rechnen/verteiler';
import { toast } from './hilfen';

export type Schritt = 'import' | 'rooms' | 'openings' | 'devices' | 'cables' | 'verteiler' | 'check' | 'unterlagen';
export type Werkzeug =
  | 'select' | 'room' | 'wall' | 'name' | 'scale' | 'door' | 'window' | 'socket' | 'switch' | 'lamp' | 'big' | 'board' | 'cable';

export interface Eintrag { id: string; user: string; t: number; S: Projekt; step: Schritt }
interface Datenbank { user: string; users: string[]; projects: Eintrag[] }

export type Ziehen =
  | { k: 'room' | 'wall'; p: Punkt; q: Punkt }
  | { k: 'pan'; x: number; y: number; cx: number; cy: number }
  | { k: 'move'; id: number; s0: string; x: number; y: number; on?: boolean };

export type VorlagenDatei = { src: string } | { layers: Ebenen };

const KEY = 'elektroplaner-2';

function laden(): Datenbank {
  try {
    const db = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (db?.projects) return db;
  } catch { /* nicht lesbar: leer beginnen */ }
  return { user: '', users: [], projects: [] };
}

export const db = laden();
/** Geladene Vorlagen nach ID */
export const vorlagen: Record<string, VorlagenDatei> = {};

export const z = {
  S: leeresProjekt(),
  /** Offenes Projekt, null in der Übersicht */
  P: null as Eintrag | null,
  step: 'rooms' as Schritt,
  tool: 'select' as Werkzeug,
  /** Ausgewähltes Element */
  sel: null as number | null,
  /** Erstes Gerät beim Leitungziehen */
  from: null as number | null,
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
  verteiler: null as VerteilerErgebnis | null,
  material: null as Materialliste | null,
};

export function berechnen() {
  z.wege = wegeBerechnen(z.S);
  z.kreise = stromkreiseBilden(z.S);
  z.pruefung = z.regeln && projektPruefen(z.S, z.wege, z.kreise, z.regeln);
  z.verteiler = z.pruefung && z.regeln && verteilerPruefen(vKreise(z.pruefung), z.S.belegung, z.S.reihen, z.regeln);
  z.material = z.pruefung && z.verteiler && z.regeln && materialErmitteln(z.S, z.wege, z.pruefung, z.verteiler, z.regeln);
}

let voll = false;
export function dbSpeichern() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
    voll = false;
  } catch {
    if (!voll) toast('Der Browserspeicher ist voll oder gesperrt. Änderungen gehen beim Schließen verloren.');
    voll = true;
  }
}
export function speichern() {
  if (z.P) { Object.assign(z.P, { S: z.S, t: Date.now(), step: z.step }); dbSpeichern(); }
}

/** Wird von main.ts gesetzt und zeichnet alle Ansichten neu. */
let zeichner: () => void = () => {};
export const zeichnerSetzen = (f: () => void) => { zeichner = f; };
export const zeichnen = () => zeichner();

/** Jede Änderung am Projekt läuft hier durch: merken, ändern, aufräumen, speichern, zeichnen. */
export function aendern(f: () => void) {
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
  const s = von.pop();
  if (s == null) return;
  nach.push(JSON.stringify(z.S));
  z.S = JSON.parse(s);
  z.sel = z.from = null;
  speichern();
  zeichnen();
}
