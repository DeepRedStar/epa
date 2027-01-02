/**
 * Stromlaufplan der ganzen Anlage, einpolig: Hausanschluss, Zähler, Verteiler, FI, Sicherungen und Abgänge.
 * Hier entstehen Blätter, Pfade und Querverweise, gezeichnet wird in `src/ui/uebersicht.ts`.
 */
import type { Stromkreise } from '../modell/leitungswege';
import { geraet } from '../modell/projekt';
import type { Projekt } from '../modell/typen';
import { ALLGEMEIN, zaehlerZahl } from './einheiten';
import type { Pruefung, VerteilerPruefung } from './pruefung';
import { relaisWort } from './schaltungen';
import { ERDER, SPD } from './schutz';
import { zahlText } from './stromkreis';
import { aufschrift, leiterText, type VKreis } from './verteiler';

export interface Verweis { blatt: number; pfad?: number }
export interface Pfad {
  art: 'kreis' | 'schutz' | 'netzteil' | 'leer';
  /** Nummer des Stromkreises, wie überall ab 1 */
  nr?: number;
  sicherung: string;
  leiter: string;
  leitung: string;
  laenge: string;
  /** Geräte im Verteiler hinter der Sicherung: Brandschutz, Vorrang, Schaltgerät */
  geraete: ('AFDD' | 'Q' | 'K')[];
  schaltgeraete: string;
  ziel: string;
  speist?: 'nur' | 'auch';
  /** Zuleitung: Unterverteiler und wo er weitergeht */
  nach?: Verweis & { name: string };
  /** Zuleitung einer Wohnung: kommt von deren Zähler statt von der Sammelschiene */
  zaehler?: Verweis & { name: string };
}
export interface Gruppe { fi: string[] | null; von: number; bis: number; /** Die Gruppe geht auf dem vorigen oder nächsten Blatt weiter */ davor?: number; danach?: number }
export interface VerteilerBlatt { art: 'verteiler'; nr: number; name: string; pfade: Pfad[]; gruppen: Gruppe[]; /** Was die Sammelschiene versorgt */ von: string[]; quelle?: Verweis; davor?: number; danach?: number }
export interface Abzweig { name: string; zaehler: string; schutz: string; ziele: { name: string; ort: Verweis }[] }
export interface EinspeisungBlatt { art: 'einspeisung'; nr: number; name: string; angaben: string[]; erdung: string; abzweige: Abzweig[]; davor?: number; danach?: number }
export type Stromlaufblatt = EinspeisungBlatt | VerteilerBlatt;

const A = (v: number) => zahlText(v).replace(/,0$/, ''), OFFEN = 'offen';

/** Trennt an Leerzeichen, zu lange Wörter hart. Was nicht passt, endet mit Auslassungszeichen. */
export function umbrechen(t: string, breite: number, zeilen: number): string[] {
  const l: string[] = [];
  let z = '';
  for (let w of t.split(/\s+/).filter(Boolean)) {
    if (z && z.length + 1 + w.length > breite) { l.push(z); z = ''; }
    while (w.length > breite) { l.push(w.slice(0, breite - 1) + '-'); w = w.slice(breite - 1); }
    z = z ? `${z} ${w}` : w;
  }
  if (z) l.push(z);
  return l.length > zeilen ? [...l.slice(0, zeilen - 1), l[zeilen - 1].slice(0, breite - 1) + '…'] : l;
}

type Einheitenfach = { pfade: Pfad[]; fi: string[] | null };
/** Teilt Gruppen auf Blätter auf. Eine Gruppe bleibt zusammen, solange sie auf ein Blatt passt. */
export function aufteilen(faecher: Einheitenfach[], spalten: number): { pfade: Pfad[]; gruppen: (Gruppe & { nr: number })[] }[] {
  const blaetter: { pfade: Pfad[]; gruppen: (Gruppe & { nr: number })[] }[] = [{ pfade: [], gruppen: [] }];
  faecher.forEach((f, nr) => {
    const frei = spalten - blaetter.at(-1)!.pfade.length;
    // Ohne FI hält nichts die Pfade zusammen, sie füllen das Blatt auf
    if (f.fi && f.pfade.length > frei && frei < spalten) blaetter.push({ pfade: [], gruppen: [] });
    for (let i = 0; i < f.pfade.length;) {
      if (blaetter.at(-1)!.pfade.length === spalten) blaetter.push({ pfade: [], gruppen: [] });
      const b = blaetter.at(-1)!, teil = f.pfade.slice(i, i + spalten - b.pfade.length);
      b.gruppen.push({ nr, fi: f.fi, von: b.pfade.length, bis: b.pfade.length + teil.length - 1 });
      b.pfade.push(...teil);
      i += teil.length;
    }
  });
  return blaetter;
}

/** `ziel` nennt Verbraucher und Ort eines Stromkreises, `spalten` ist die Zahl der Pfade je Blatt. */
export function stromlaufBlaetterBauen(S: Projekt, p: Pruefung, kreise: Stromkreise, ziel: (k: VKreis) => string, spalten: number): Stromlaufblatt[] {
  const haupt = p.verteiler[0];
  if (!haupt?.id) return [];
  const a = S.anschluss, einheitVon = (uv: number) => { const d = geraet(S, uv); return d?.t === 'sub' ? p.einheiten?.liste.find((e) => e.id != null && e.id === d.einheit) : undefined; };

  // Blätter der Verteiler, noch ohne Nummern
  const teile = p.verteiler.map((v) => {
    const eigene = (nr: number) => p.schaltungen.filter((x) => x.relais && x.kreis === nr), leer: Pfad = { art: 'leer', sicherung: '', leiter: '', leitung: '', laenge: '', geraete: [], schaltgeraete: '', ziel: 'frei' };
    const pfad = (k: VKreis): Pfad => {
      const q = p.kreise[k.nr], hat = (key: string) => v.relais.some((x) => x.key === key && x.kennung === String(k.nr + 1)), schalt = eigene(k.nr);
      const worte = [...new Set(schalt.map((x) => relaisWort(x.relais!.key)))].map((w) => `${w} ${schalt.filter((x) => relaisWort(x.relais!.key) === w).map((x) => x.kennung).join(', ')}`);
      return {
        art: 'kreis', nr: k.nr + 1, sicherung: aufschrift(k), leiter: leiterText(k, v.leiter[k.id], ' '),
        leitung: `${(k.zuleitung ? [5] : p.adern.get(k.id)?.verlegt ?? []).join(' + ') || '?'} × ${A(q.A)} mm²`, laenge: q.laenge == null ? OFFEN : `${zahlText(q.laenge)} m`,
        geraete: [...(hat('afdd') ? ['AFDD' as const] : []), ...(hat('vorrang') ? ['Q' as const] : []), ...(schalt.length ? ['K' as const] : [])],
        schaltgeraete: [...(hat('vorrang') ? ['Vorrang'] : []), ...worte].join(', '), ziel: ziel(k), ...(k.quelle ? { speist: k.quelle } : {}),
      };
    };
    const spd = v.relais.find((x) => x.key === 'spd-typ1' || x.key === 'spd-typ2');
    let fiNr = 0;
    const faecher: Einheitenfach[] = [
      ...(spd ? [{ fi: null, pfade: [{ ...leer, art: 'schutz' as const, ziel: `Überspannungsschutz ${SPD[spd.key === 'spd-typ1' ? 'typ1' : 'typ2']}` }] }] : []),
      ...v.gruppen.map((g) => ({
        fi: g.fi ? [`FI ${++fiNr}`, `${A(g.fi.In)} A, 4-polig`, [g.fiArt ? `Typ ${g.fiArt}` : '', g.fi.selektiv ? 'selektiv (S)' : ''].filter(Boolean).join(', ')].filter(Boolean) : null,
        pfade: g.kreise.length ? g.kreise.map(pfad) : [leer],
      })),
      ...v.relais.filter((x) => x.key === 'busversorgung').map((x) => ({ fi: null, pfade: [{ ...leer, art: 'netzteil' as const, ziel: x.name }] })),
    ];
    return { v, seiten: aufteilen(faecher, spalten) };
  });

  // Einspeisung: je Zähler ein Abzweig, breiter als ein Pfad
  const jeBlatt = Math.max(1, Math.floor(spalten / 2)), zahl = Math.max(1, Math.ceil((p.einheiten?.liste.length ?? 1) / jeBlatt));
  const ersteVon = new Map<number, number>();
  let n = zahl + 1;
  for (const t of teile) { ersteVon.set(t.v.id, n); n += t.seiten.length; }
  const verteilerBlaetter = teile.flatMap(({ v, seiten }) => seiten.map((s, i): VerteilerBlatt & { roh: typeof s.gruppen; v: VerteilerPruefung } => ({ art: 'verteiler', nr: ersteVon.get(v.id)! + i, name: v.name, pfade: s.pfade, gruppen: [], roh: s.gruppen, v, von: [], ...(i ? { davor: ersteVon.get(v.id)! + i - 1 } : {}), ...(i < seiten.length - 1 ? { danach: ersteVon.get(v.id)! + i + 1 } : {}) })));
  /** Wo ein Stromkreis gezeichnet ist */
  const ort = new Map(verteilerBlaetter.flatMap((b) => b.pfade.flatMap((x, i): [number, Verweis][] => (x.nr == null ? [] : [[x.nr, { blatt: b.nr, pfad: i + 1 }]]))));

  const schutz = a?.sls == null ? OFFEN : `${A(a.sls)} A`, hauptziel = { name: haupt.name, ort: { blatt: zahl + 1 } };
  const abzweige: Abzweig[] = p.einheiten ? p.einheiten.liste.map((e) => ({
    name: e.name, zaehler: e.zaehler ? `Zähler ${e.zaehler}` : 'Zähler', schutz,
    ziele: e.id == null ? [hauptziel] : p.verteiler.slice(1).filter((v) => einheitVon(v.id) === e).map((v) => ({ name: v.name, ort: ort.get(v.zuleitung! + 1)! })),
  })) : [{ name: 'Anlage', zaehler: ((x) => (x > 1 ? `${x} Zähler` : 'Zähler'))(a?.zaehler ?? zaehlerZahl(S) ?? 1), schutz, ziele: [hauptziel] }];
  const PEN = { hak: 'im Hausanschlusskasten', zaehler: 'am Zählerplatz', verteiler: 'im Hauptverteiler' };
  const angaben = [
    `Hausanschlusskasten${a?.kasten ? ` ${a.kasten}` : ''}, Sicherung ${a?.In == null ? OFFEN : `${A(a.In)} A`}`,
    `Netzform ${a?.netz ?? OFFEN}${a ? `, ${a.ph === 1 ? 'einphasig' : 'dreiphasig'}` : ''}${a?.netz === 'TN-C-S' ? `, PEN-Aufteilung ${a.pen ? PEN[a.pen] : OFFEN}` : ''}`,
    `Hauptleitung: Querschnitt ${a?.A == null ? OFFEN : `${A(a.A)} mm²`}, Länge ${a?.l == null ? OFFEN : `${zahlText(a.l)} m`}`,
  ];
  const einspeisung = Array.from({ length: zahl }, (_, i): EinspeisungBlatt => ({
    art: 'einspeisung', nr: i + 1, name: 'Einspeisung', angaben, erdung: `Erder: ${S.schutz?.erder ? ERDER[S.schutz.erder] : OFFEN}`, abzweige: abzweige.slice(i * jeBlatt, (i + 1) * jeBlatt),
    ...(i ? { davor: i } : {}), ...(i < zahl - 1 ? { danach: i + 2 } : {}),
  }));

  return [...einspeisung, ...verteilerBlaetter.map(({ roh, v, ...b }): VerteilerBlatt => {
    const zu = v.zuleitung, vor = zu == null ? undefined : p.kreise[zu], allgemein = abzweige.findIndex((x) => x.ziele.includes(hauptziel));
    return {
      ...b,
      gruppen: roh.map(({ nr, ...g }) => ({ ...g, ...(roh[0].nr === nr && g.fi && verteilerBlaetter.some((x) => x.v === v && x.nr === b.nr - 1 && x.roh.at(-1)!.nr === nr) ? { davor: b.nr - 1 } : {}), ...(roh.at(-1)!.nr === nr && g.fi && verteilerBlaetter.some((x) => x.v === v && x.nr === b.nr + 1 && x.roh[0].nr === nr) ? { danach: b.nr + 1 } : {}) })),
      // Ein Zähler je Wohnung: Der Hauptverteiler selbst hängt am Allgemeinzähler, falls es einen gibt
      ...(b.davor ? { von: ['Fortsetzung'], quelle: { blatt: b.davor } } : vor ? { von: [`Zuleitung ${zu! + 1}`, `5 × ${A(vor.A)} mm²`], quelle: ort.get(zu! + 1)! }
        : allgemein < 0 ? { von: ['keine eigenen Stromkreise'] } : { von: [p.einheiten ? ALLGEMEIN : 'Einspeisung'], quelle: { blatt: 1 + Math.floor(allgemein / jeBlatt) } }),
      pfade: b.pfade.map((x, i) => {
        const uv = x.nr == null ? undefined : kreise.liste[x.nr - 1]?.speist, e = uv == null ? undefined : einheitVon(uv), ohneFi = roh.some((g) => !g.fi && i >= g.von && i <= g.bis);
        return uv == null ? x : {
          ...x, ...(ersteVon.has(uv) ? { nach: { blatt: ersteVon.get(uv)!, name: p.verteiler.find((v) => v.id === uv)!.name } } : {}),
          ...(e && ohneFi ? { zaehler: { name: e.name, blatt: 1 + Math.floor(p.einheiten!.liste.indexOf(e) / jeBlatt) } } : {}),
        };
      }),
    };
  })];
}
