/** Großverbraucher: Grundkatalog, eigene Vorlagen und Angaben für Motoren. */
import type { Anlaufart, FiArt, Geraet, GeraeteVorlage, Geraetewerte, Motor, WandGeraet } from './typen';

export const ANLAUF: Record<Anlaufart, string> = {
  direkt: 'Direkt', stern: 'Stern-Dreieck, Anlasser an der Maschine', sternv: 'Stern-Dreieck, Anlasser im Verteiler', sanft: 'Sanftanlauf', fu: 'Frequenzumrichter',
};
export const MOTORSCHUTZ: Record<NonNullable<Motor['schutz']>, string> = { schalter: 'Motorschutzschalter am Motor', eingebaut: 'Im Gerät eingebaut' };
/** Von wenig nach viel: Ein Typ erkennt auch die Fehlerströme der Typen davor */
export const FI_ARTEN: FiArt[] = ['A', 'F', 'B'];
export const hoechsteFiArt = (l: (FiArt | undefined)[]): FiArt | undefined => FI_ARTEN.filter((a) => l.includes(a)).at(-1);

type Eintrag = Omit<GeraeteVorlage, 'id'>;
const fest = (name: string, p: number, ph: 1 | 2 | 3, mehr: Partial<Eintrag> = {}): Eintrag => ({ name, p, ph, eigen: true, ...mehr });
const steck = (name: string, p: number, mehr: Partial<Eintrag> = {}) => fest(name, p, 1, { steck: true, ...mehr });
/** Motoren bringen keine Werte mit, die stehen auf dem Typenschild */
const motor = (name: string, ph: 1 | 3): Eintrag => ({ name, ph, eigen: true, motor: {} });

/** Neutraler Grundkatalog mit üblichen Leistungen; maßgeblich ist immer das Typenschild. */
export const KATALOG: { titel: string; geraete: Eintrag[] }[] = [
  { titel: 'Einphasig', geraete: [
    steck('Backofen', 3600), steck('Geschirrspüler', 2200), steck('Waschmaschine', 2200), steck('Trockner', 2500), steck('Mikrowelle', 1500, { h: 1.15 }),
    steck('Kühlschrank', 200), steck('Gefriergerät', 200),
  ] },
  { titel: 'Dreiphasig', geraete: [fest('Herd', 11000, 3), fest('Durchlauferhitzer', 21000, 3), fest('Sauna', 9000, 3), fest('CEE-Steckdose', 11000, 3, { steck: true, h: 1.15 })] },
  { titel: 'Ein- oder dreiphasig', geraete: [fest('Kochfeld', 7400, 3), fest('Kochfeld, zweiphasig', 7400, 2), fest('Wallbox', 11000, 3, { h: 1.15, dauer: true, energie: { art: 'wallbox' } }), fest('Wärmepumpe', 5000, 3, { dauer: true, energie: { art: 'waermepumpe' } }), fest('Klimaanlage', 2000, 1, { energie: { art: 'klima' } })] },
  { titel: 'Rollladen und Sonnenschutz', geraete: ([['Rollladen', 'rollladen'], ['Jalousie', 'jalousie'], ['Markise', 'markise']] as const).map(([name, art]): Eintrag => ({ name, p: art === 'markise' ? 300 : 200, ph: 1, h: 2.2, antrieb: { art } })) },
  { titel: 'Erzeuger und Speicher', geraete: [fest('PV-Wechselrichter', 8000, 3, { h: 1.4, energie: { art: 'pv' } }), fest('Batteriespeicher', 5000, 3, { h: 1.15, dauer: true, energie: { art: 'speicher' } })] },
  { titel: 'Motor', geraete: [motor('Pumpe', 1), motor('Lüftung', 1), motor('Torantrieb', 1), motor('Werkstattmaschine', 3), motor('Aufzug', 3)] },
];

const WERTE = ['name', 'p', 'ph', 'cos', 'typ', 'link', 'eigen', 'dauer', 'steck', 'fi', 'motor', 'energie', 'antrieb', 'ip', 'sk'] as const satisfies readonly (keyof Geraetewerte)[];

/** Übernimmt alle Angaben einer Vorlage; was sie nicht nennt, wird entfernt. */
export function vorlageAnwenden(d: WandGeraet, v: Eintrag, hMax: number) {
  for (const k of WERTE) delete d[k];
  for (const k of WERTE) if (v[k] != null) Object.assign(d, { [k]: structuredClone(v[k]) });
  if (v.h != null) d.h = Math.min(v.h, hMax);
}
export function alsVorlage(d: WandGeraet, name: string): Eintrag {
  return { ...Object.fromEntries(WERTE.flatMap((k) => (d[k] == null ? [] : [[k, structuredClone(d[k])]]))), name, h: d.h };
}

export const motorVon = (d: Geraet): Motor | undefined => (d.t === 'big' ? d.motor : undefined);
export const fiArtVon = (d: Geraet): FiArt | undefined => (d.t === 'big' ? d.fi : undefined);
export const antriebVon = (d?: Geraet) => (d?.t === 'big' ? d.antrieb : undefined);
/** Nur Webadressen; andere Schemata könnten beim Antippen etwas ausführen */
export const istLink = (v: string) => /^https?:\/\/[^\s"'<>]+$/.test(v);
