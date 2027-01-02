/** Gemeinsamer Zustand der Oberfläche, Speicherung und Rückgängig. */
import { LEER, type Katalog } from '../modell/katalog';
import { mitArtikeln } from '../rechnen/selektivitaet';
import type { Hoehenart } from '../modell/hoehen';
import { kabelPlanen, type Kabelplan } from '../rechnen/kabel';
import { netzWege } from '../rechnen/netz';
import type { NetzArt } from '../modell/typen';
import type { GeraeteVorlage, Projekt, Punkt } from '../modell/typen';
import type { Ebenen } from '../import/dxf';
import { geschoss, geschossSicht, startGeschoss } from '../modell/geschosse';
import { stromkreiseBilden, wegeBerechnen, type Stromkreise, type Weg } from '../modell/leitungswege';
import { aufraeumen, leeresProjekt } from '../modell/projekt';
import { projektPruefen, type Pruefung, type VerteilerPruefung } from '../rechnen/pruefung';
import { materialErmitteln, type Materialliste } from '../rechnen/material';
import type { AnschlussPruefung } from '../rechnen/anschluss';
import { aufnahmeMarkieren, bestandProjekt, blickSicht, ergebnisProjekt, istDa, type Blick } from '../modell/bestand';
import type { Regeln } from '../rechnen/regeln';
import { browserAblage, type Ablage } from './ablage';

export type Schritt = 'import' | 'rooms' | 'openings' | 'devices' | 'cables' | 'verteiler' | 'check' | 'unterlagen' | 'protokolle';
/** Messgerät der Firma, `bis` ist die nächste Kalibrierung */
export interface Messgeraet { id: string; name: string; nr: string; bis: string }
export type Werkzeug =
  'netz' | 'kanal' | 'select' | 'room' | 'wall' | 'name' | 'scale' | 'door' | 'window' | 'socket' | 'switch' | 'lamp' | 'big' | 'board' | 'sub' | 'dose' | 'schalt' | 'cable' | 'steig' | 'wanne' | 'dusche' | 'becken' | 'ofen' | 'aussen' | 'erd';

/** Angemeldeter Nutzer; im Browser-Modus gibt es nur den Namen */
export interface Konto { id?: string; name: string; email?: string; rolle?: 'admin' | 'meister' | 'mitarbeiter'; betreiber?: boolean; firma?: string; pruefer?: boolean; qualifikation?: string; zweitfaktor?: boolean; frist?: Frist }
/** Nutzungszeitraum der Firma, nur auf gehosteten Servern */
export interface Frist { bis: string | null; probe: boolean; loeschenAm: string | null; nurLesen: boolean }

export type Ziehen =
  | { k: 'room' | 'wall'; p: Punkt; q: Punkt }
  | { k: 'pan'; x: number; y: number; cx: number; cy: number }
  | { k: 'move'; id: number; s0: string; x: number; y: number; on?: boolean; griff?: { i: number; neu: boolean; zone: 'o' | 'u' } };

export type VorlagenDatei = { src: string } | { layers: Ebenen };

/** Geladene Vorlagen nach ID */
export const vorlagen: Record<string, VorlagenDatei> = {};

export const z = {
  S: leeresProjekt(),
  /** Anlage nach den Arbeiten, also ohne Rückbau; damit wird gerechnet. Ohne Rückbau dasselbe Objekt wie S. */
  E: leeresProjekt(),
  /** Welchen Teil der Anlage Plan und 3D zeigen */
  blick: 'alles' as Blick,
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
  /** Was das Werkzeug „Daten“ setzt */
  netzArt: 'daten' as NetzArt,
  /** Höhe, auf der das Werkzeug „Steckdose“ setzt */
  steckdosenlage: 'normal' as Hoehenart,
  /** Ausgewähltes Element */
  sel: null as number | null,
  /** Erstes Gerät beim Leitungziehen */
  from: null as number | null,
  katalog: LEER as Katalog,
  /** Wie viele Angaben geladener Richtwerte noch aus den erfundenen Platzhaltern stammen */
  nochErfunden: 0,
  /** Leitung, deren Ende beim nächsten Antippen an ein anderes Gerät kommt */
  umhaengen: null as { id: number; ende: 'a' | 'b' } | null,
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
  /** Ausgeblendete Ebenen und der einzige gezeigte Stromkreis */
  aus: new Set<string>(),
  nurKreis: null as number | null,
  undo: [] as string[],
  redo: [] as string[],
  // Berechnetes
  wege: new Map() as Map<number, Weg | null>,
  netzwege: new Map() as Map<number, Weg | null>,
  kreise: { liste: [], vonLeitung: new Map(), vonGeraet: new Map() } as Stromkreise,
  regeln: null as Regeln | null,
  /** Prüfsumme der geladenen Regeldatei */
  regelSumme: '',
  regelFehler: '',
  pruefung: null as Pruefung | null,
  /** Hausanschluss mit der Last des Bestands, nur bei Umbauten */
  heute: null as AnschlussPruefung | null,
  /** Geräte-ID des Verteilers, den der Schritt „Verteiler“ zeigt */
  v: 0,
  /** Dessen Ergebnis; alle stehen in z.pruefung.verteiler */
  verteiler: null as VerteilerPruefung | null,
  material: null as Materialliste | null,
  kabel: null as Kabelplan | null,
};

/** Geschoss, an dem gearbeitet wird, und das Projekt mit nur diesem Geschoss */
export const aktuell = () => geschoss(z.S, z.g) ?? z.S.geschosse[0];
export const sicht = () => geschossSicht(z.S, aktuell().id);
/** Dasselbe, aber nur was der gewählte Blick zeigt */
export const planSicht = () => blickSicht(sicht(), z.blick);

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
  z.netzwege = netzWege(z.S);
  z.E = ergebnisProjekt(z.S);
  z.kreise = stromkreiseBilden(z.E);
  z.pruefung = z.regeln && projektPruefen(z.E, z.wege, z.kreise, z.regeln);
  z.verteiler = z.pruefung && (z.pruefung.verteiler.find((v) => v.id === z.v) ?? z.pruefung.verteiler[0]);
  z.kabel = z.pruefung && z.regeln && kabelPlanen(z.E, z.wege, z.kreise, z.pruefung, z.regeln);
  z.material = z.pruefung && z.regeln && mitArtikeln(materialErmitteln(z.E, z.wege, z.pruefung, z.regeln), z.S, z.katalog);
  const B = z.regeln && z.S.anschluss && z.S.devs.some(istDa) ? bestandProjekt(z.S) : null;
  z.heute = B && (projektPruefen(B, z.wege, stromkreiseBilden(B), z.regeln!).anschluss ?? null);
}

export function speichern() {
  if (z.P && !z.nurLesen) z.ablage.speichern(z.P.id, z.S, z.step);
}

/** Wird von main.ts gesetzt und zeichnet alle Ansichten neu. */
let zeichner: () => void = () => {};
export const zeichnerSetzen = (f: () => void) => { zeichner = f; };
export const zeichnen = () => zeichner();

/** Das Projekt merkt sich, mit welcher freigegebenen Regeldatei es geplant ist. Platzhalter zählen nicht. */
export function regelstandMerken() {
  if (z.regeln && !z.regeln.platzhalter && z.regeln.stand) z.S.regelstand = { summe: z.regelSumme, stand: z.regeln.stand, seit: new Date().toISOString().slice(0, 10) };
}
/** Jede Änderung am Projekt läuft hier durch: merken, ändern, aufräumen, speichern, zeichnen. */
export function aendern(f: () => void) {
  if (z.nurLesen) return zeichnen(); // setzt auch Eingabefelder zurück
  schrittMerken(JSON.stringify(z.S));
  const n = z.S.n;
  f();
  aufnahmeMarkieren(z.S, n);
  if (!z.S.regelstand) regelstandMerken();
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
