/** Datenmodell eines Projekts. Längen in Metern, Leistungen in Watt. */

export type Punkt = [number, number];
export type Punkt3 = [number, number, number];
/** x0, y0, x1, y1 auf den Wandmitten */
export type Rechteck = [number, number, number, number];

export interface Wand {
  id: number;
  a: Punkt;
  b: Punkt;
  /** Wanddicke, sonst gilt WANDDICKE */
  t?: number;
}

export interface Oeffnung {
  id: number;
  t: 'door' | 'window';
  /** Wand-ID */
  w: number;
  /** Mitte ab Wandanfang */
  s: number;
  /** Breite */
  l: number;
}

export type WandGeraetTyp = 'socket' | 'switch' | 'big' | 'board';
export type GeraetTyp = WandGeraetTyp | 'lamp';

/** Elektrische Angaben; fehlt p, gilt die Annahme aus der Regeldatei. */
interface Elektrisch {
  name?: string;
  /** Leistung in W */
  p?: number;
  /** Anzahl Phasen */
  ph?: 1 | 3;
  /** Leistungsfaktor */
  cos?: number;
}

export interface WandGeraet extends Elektrisch {
  id: number;
  t: WandGeraetTyp;
  w: number;
  s: number;
  /** Wandseite */
  d: 1 | -1;
  /** Höhe über dem Boden */
  h: number;
}

export interface Leuchte extends Elektrisch {
  id: number;
  t: 'lamp';
  x: number;
  y: number;
}

export type Geraet = WandGeraet | Leuchte;

export type Verlegeart = 'A2' | 'B2' | 'C';

/** Vorgaben des Nutzers für einen Stromkreis; was fehlt, bestimmt die App. */
export interface KreisVorgaben {
  /** Querschnitt in mm² */
  A?: number;
  /** Nennstrom der Sicherung in A */
  In?: number;
  verlegeart?: Verlegeart;
  /** Umgebungstemperatur in °C */
  temp?: number;
  /** Anzahl gehäufter Stromkreise, sonst aus dem Plan ermittelt */
  haeufung?: number;
  /** Gleichzeitigkeitsfaktor */
  gleich?: number;
}

export interface Leitung {
  id: number;
  a: number;
  b: number;
  /** Nur an der ersten Leitung ab Verteiler: Vorgaben für den ganzen Stromkreis */
  kreis?: KreisVorgaben;
}

export interface Beschriftung {
  id: number;
  x: number;
  y: number;
  name: string;
  r?: Rechteck;
}

export interface Vorlage {
  id: string;
  k: 'dxf' | 'img';
  w: number;
  h: number;
  /** Meter je Zeichnungseinheit */
  s: number;
  on: boolean;
  /** ausgeblendete Ebenen */
  off: string[];
  /** Maßstab wurde gesetzt */
  ok?: boolean;
}

export type Aussenleiter = 1 | 2 | 3;

export interface FiGruppe {
  id: number;
  /** Nennstrom in A */
  In: number;
  /** Stromkreise in Einbaureihenfolge, benannt nach ihrer ersten Leitung */
  kreise: number[];
}

/** Von Hand gewählte Belegung des Verteilers */
export interface Belegung {
  fis: FiGruppe[];
  /** Außenleiter einphasiger Stromkreise */
  leiter: Record<number, Aussenleiter>;
}

export interface Projekt {
  name: string;
  /** Raumhöhe */
  H: number;
  /** Zuschlag auf Leitungen in % */
  waste: number;
  /** zuletzt vergebene ID */
  n: number;
  walls: Wand[];
  opens: Oeffnung[];
  devs: Geraet[];
  cables: Leitung[];
  labels: Beschriftung[];
  bg?: Vorlage;
  /** Fehlt sie, verteilt die App automatisch */
  belegung?: Belegung;
  /** Reihen im Verteiler, sonst so viele wie nötig */
  reihen?: number;
  kunde?: string;
  adresse?: string;
  /** Einzelpreise netto in € je Materialposition */
  preise?: Record<string, number>;
}
