/** Bestand, Rückbau und Planung im selben Projekt. Ein Element ohne Status ist neu. */
import type { Baustatus, Befund, Geraet, Projekt, Projektart } from './typen';
import { NETZ, netzVerbinden } from './netz';
import { offeneAnschliessen, neuVerlegen as allesNeuVerlegen, type Kreisgrenzen } from './anschliessen';
import { aufraeumen, istVerteiler, loeschen, geraet, geraetName, verteiler } from './projekt';
import { gruppenAufraeumen } from './schaltung';

export const ARTEN: Record<Projektart, string> = { erweiterung: 'Erweiterung', aenderung: 'Änderung', teilneubau: 'Teilneubau', sanierung: 'Sanierung', bestand: 'Nur Bestandsaufnahme' };
export const STATUS: Record<Baustatus, string> = { bestand: 'Bestand, bleibt', aendern: 'Bestand, wird ersetzt', rueckbau: 'Rückbau', vermutet: 'Vermutet, vor Ort klären' };
/** Von schwer nach leicht */
export const BEFUNDE: Record<Befund['stufe'], string> = { gefahr: 'Gefahr, sofort handeln', mangel: 'Mangel', empfehlung: 'Empfehlung', ok: 'Unauffällig' };
/** Häufige Punkte im Bestand, als Vorschläge beim Eintippen */
export const TYPISCH = [
  'PEN-Leiter im Endstromkreis, klassische Nullung', 'Schutzleiter fehlt', 'FI-Schutzschalter fehlt', 'Alte Aderfarben', 'Aluminiumleitung', 'Leitung mit Stoffummantelung',
  'Stromkreis überlastet', 'Stromkreise vermischt', 'Kein freier Platz im Verteiler', 'Potentialausgleich fehlt', 'Teil beschädigt', 'Verdacht auf Asbest',
];

type MitStatus = { status?: Baustatus };
/** Wird neu beschafft und verlegt */
export const istNeu = (x: MitStatus) => !x.status || x.status === 'aendern';
/** Ist heute eingebaut, auch wenn es nur vermutet wird */
export const istDa = (x: MitStatus) => !!x.status;
export const mitBestand = (S: Projekt) => !!S.art || teile(S).some(istDa) || S.walls.some((w) => w.bau);
/** Wände im Umbau */
export const BAU = { neu: 'Neue Wand', abbruch: 'Abbruch' } as const;

const teile = (S: Projekt) => [...S.cables, ...S.devs, ...(S.netz ?? []), ...(S.netzleitungen ?? [])];
function ohne(S: Projekt, weg: (x: MitStatus) => boolean, bau: keyof typeof BAU): Projekt {
  const waende = S.walls.some((w) => w.bau === bau);
  if (!waende && !teile(S).some(weg)) return S;
  const T = structuredClone(S);
  for (const x of teile(S)) if (weg(x)) loeschen(T, x.id);
  const da = new Set([...T.devs, ...(T.netz ?? [])].map((x) => x.id));
  if (T.netzleitungen) T.netzleitungen = T.netzleitungen.filter((l) => da.has(l.a) && da.has(l.b));
  T.cables = T.cables.filter((c) => geraet(T, c.a) && geraet(T, c.b));
  gruppenAufraeumen(T);
  if (waende) { T.walls = T.walls.filter((w) => w.bau !== bau); aufraeumen(T); }
  return T;
}
/** Die Anlage nach den Arbeiten: alles außer dem Rückbau. Ohne Rückbau dasselbe Objekt, sonst eine Kopie. */
export const ergebnisProjekt = (S: Projekt) => ohne(S, (x) => x.status === 'rueckbau', 'abbruch');
/** Die Anlage vor den Arbeiten: alles außer dem Neuen */
export const bestandProjekt = (S: Projekt) => ohne(S, (x) => !istDa(x), 'neu');

export type Blick = 'alles' | 'bestand' | 'rueckbau' | 'planung' | 'ergebnis';
export const BLICKE: Record<Blick, string> = { alles: 'Alles', bestand: 'Bestand', rueckbau: 'Rückbau', planung: 'Planung', ergebnis: 'Ergebnis' };
const ZEIGT: Record<Blick, (x: MitStatus) => boolean> = {
  alles: () => true, bestand: istDa, rueckbau: (x) => x.status === 'rueckbau' || x.status === 'aendern', planung: istNeu, ergebnis: (x) => x.status !== 'rueckbau',
};
/** Nur was der Blick zeigt; die Elemente selbst bleiben dieselben */
export function blickSicht(S: Projekt, b: Blick): Projekt {
  if (b === 'alles') return S;
  // Rückbau zeigt auch neue Wände nicht, Planung und Ergebnis keine abgebrochenen
  const weg = b === 'bestand' || b === 'rueckbau' ? 'neu' : 'abbruch', walls = S.walls.filter((w) => w.bau !== weg), da = new Set(walls.map((w) => w.id)), an = (x: { w?: number | null }) => x.w == null || da.has(x.w), zeigt = ZEIGT[b];
  return {
    ...S, walls, opens: S.opens.filter(an), devs: S.devs.filter((d) => zeigt(d) && (d.t === 'lamp' || an(d))), cables: S.cables.filter(zeigt),
    ...(S.netz ? { netz: S.netz.filter((n) => zeigt(n) && an(n)) } : {}), ...(S.netzleitungen ? { netzleitungen: S.netzleitungen.filter(zeigt) } : {}), ...(S.kanaele ? { kanaele: S.kanaele.filter(an) } : {}),
  };
}

/** Wendet `f` auf die Anlage ohne Rückbau an und übernimmt, was dabei neu entsteht. */
function imErgebnis(S: Projekt, f: (T: Projekt) => void) {
  const T = ergebnisProjekt(S);
  if (T === S) return f(S);
  const n = S.n;
  f(T);
  S.devs.push(...T.devs.filter((d) => d.id > n));
  S.cables.push(...T.cables.filter((c) => c.id > n));
  const netz = T.netzleitungen?.filter((l) => l.id > n) ?? [];
  if (netz.length) (S.netzleitungen ??= []).push(...netz);
  S.n = T.n;
}
export const offeneVerbinden = (S: Projekt, g?: Kreisgrenzen) => imErgebnis(S, (T) => offeneAnschliessen(T, g));
export const netzOffeneVerbinden = (S: Projekt) => imErgebnis(S, netzVerbinden);
/** Verlegt neu, was neu ist. Vorhandene Leitungen und Dosen bleiben, wo sie sind. */
export function neuVerlegen(S: Projekt, g?: Kreisgrenzen) {
  if (!S.cables.some(istDa) && !S.devs.some(istDa)) return allesNeuVerlegen(S, g);
  S.cables = S.cables.filter(istDa);
  // Eine neue Dose an einer vorhandenen Leitung bleibt, sonst risse die Leitung ab
  S.devs = S.devs.filter((d) => d.t !== 'dose' || istDa(d) || S.cables.some((c) => c.a === d.id || c.b === d.id));
  offeneVerbinden(S, g);
}

/** Löschen im Bestand heißt zurückbauen; erst ein zweites Mal entfernt den Eintrag. Meldet, ob nur markiert wurde. */
export function entfernen(S: Projekt, id: number): boolean {
  const x = teile(S).find((d) => d.id === id), w = S.walls.find((v) => v.id === id);
  if (w && S.art && !S.aufnahme && !w.bau) { w.bau = 'abbruch'; return true; }
  if (!S.aufnahme && (x?.status === 'bestand' || x?.status === 'aendern')) { x.status = 'rueckbau'; return true; }
  loeschen(S, id);
  return false;
}
/** Beim Erfassen gilt alles Neue als Bestand, beim Planen im Umbau jede neue Wand als neu */
export function aufnahmeMarkieren(S: Projekt, abId: number) {
  if (S.aufnahme) for (const x of teile(S)) if (x.id > abId && !x.status) x.status = 'bestand';
  if (S.art && !S.aufnahme) for (const w of S.walls) if (w.id > abId) w.bau ??= 'neu';
}
export function allesAlsBestand(S: Projekt) { for (const x of teile(S)) x.status ??= 'bestand'; }

/** Was vor Ort noch zu klären ist */
export function offenePunkte(S: Projekt): string[] {
  const name = (d: Geraet) => geraetName(d), punkte: string[] = [];
  for (const d of S.devs) if (d.status === 'vermutet') punkte.push(`${name(d)}: nur vermutet`);
  const n = S.cables.filter((c) => c.status === 'vermutet').length;
  if (n) punkte.push(`${n} ${n === 1 ? 'Leitung' : 'Leitungen'}: Verlauf nur vermutet`);
  // Eine Leitung zu einem ausgebauten Teil fällt aus der Rechnung, liegt aber noch in der Wand
  const raus = new Set(S.devs.filter((d) => d.status === 'rueckbau').map((d) => d.id)), tot = S.cables.filter((c) => c.status !== 'rueckbau' && istDa(c) && (raus.has(c.a) || raus.has(c.b))).length;
  if (tot) punkte.push(`${tot} ${tot === 1 ? 'vorhandene Leitung führt' : 'vorhandene Leitungen führen'} zu Teilen im Rückbau: ausbauen, neu anschließen oder stilllegen`);
  const ohneLeistung = S.devs.filter((d) => d.t === 'big' && istDa(d) && d.status !== 'rueckbau' && d.p == null && d.motor?.I == null);
  for (const d of ohneLeistung) punkte.push(`${name(d)}: Leistung unbekannt`);
  const abbruch = new Set(S.walls.filter((w) => w.bau === 'abbruch').map((w) => w.id));
  for (const d of S.devs) if (d.t !== 'lamp' && abbruch.has(d.w) && d.status !== 'rueckbau') punkte.push(`${name(d)}: sitzt an einer Wand, die abgebrochen wird, und zählt deshalb nicht mit`);
  const b = verteiler(S);
  if (S.devs.some(istDa) && !S.anschluss) punkte.push('Hausanschluss nicht erfasst');
  if (S.devs.some(istDa) && !b) punkte.push('Verteiler nicht erfasst');
  return punkte;
}

export interface Rueckbauteil { name: string; menge: number; einheit: 'Stück' | 'm' }
/** Was ausgebaut wird. `laenge` liefert die Länge einer Leitung in m, null ohne Weg. */
export function rueckbauListe(S: Projekt, laenge: (id: number) => number | null): Rueckbauteil[] {
  const mengen = new Map<string, number>(), raus = (x: MitStatus) => x.status === 'rueckbau' || x.status === 'aendern';
  for (const d of S.devs) if (raus(d)) { const n = d.t === 'big' || istVerteiler(d) ? geraetName(d) : geraetName({ ...d, name: undefined }); mengen.set(n, (mengen.get(n) ?? 0) + 1); }
  for (const n of S.netz ?? []) if (raus(n)) mengen.set(NETZ[n.k].name, (mengen.get(NETZ[n.k].name) ?? 0) + 1);
  const kabel = [...S.cables, ...(S.netzleitungen ?? [])].filter(raus), m = kabel.reduce((s, c) => s + (laenge(c.id) ?? 0), 0);
  return [...[...mengen].map(([name, menge]): Rueckbauteil => ({ name, menge, einheit: 'Stück' })), ...(kabel.length ? [{ name: `Leitung, ${kabel.length} ${kabel.length === 1 ? 'Strecke' : 'Strecken'}`, menge: Math.ceil(m - 1e-6), einheit: 'm' as const }] : [])];
}
const RANG = Object.keys(BEFUNDE);
/** Offenes zuerst, darin das Schwerste */
export const befundeSortiert = (S: Projekt) => [...(S.befunde ?? [])].sort((a, b) => +!!a.erledigt - +!!b.erledigt || RANG.indexOf(a.stufe) - RANG.indexOf(b.stufe));
