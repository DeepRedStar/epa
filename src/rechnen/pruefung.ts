/** Verbindet das Projekt mit dem Rechenkern: Plan → Teilstücke → Ergebnis je Leitung. */
import { verlegeartEntlang } from '../modell/bauform';
import { einheitenPruefen, type Einheiten } from './einheiten';
import { vorrangFaelle, vorrangHinweise } from './vorrang';
import { aussenleiter } from './verteiler';
import { schutzPruefen } from './schutz';
import type { Aussenleiter, Baustatus, FiArt, Geraet, Hausanschluss, Kennlinie, KreisVorgaben, Projekt, Verlegeart, WandGeraet } from '../modell/typen';
import type { Stromkreis, Stromkreise, Weg } from '../modell/leitungswege';
import { geraet, geraetName, istVerteiler, verteiler } from '../modell/projekt';
import { adernErmitteln, umwege, verlegteAdern, type Adern } from '../modell/schaltung';
import { fiArtVon, hoechsteFiArt, motorVon } from '../modell/grossgeraete';
import { energieVon, istGesteuert, istQuelle, nurErzeuger } from '../modell/energie';
import { anmeldungen, einspeisungPruefen, energieHinweise, zuteilen, type AnmeldePunkt, type Zuteilung } from './energie';
import { netzPruefen, type NetzErgebnis } from './netz';
import { anlaufPruefen, aufnahme, motorHinweise } from './motor';
import { anschlussPruefen, fehlerfallPruefen, selektiv, type AnschlussPruefung, type Fehlerfall, type Leiterstroeme } from './anschluss';
import type { Regeln } from './regeln';
import { ohneSchaltung, relaisIn, schaltungenPruefen, type SchaltPruefung } from './schaltungen';
import { kreisBerechnen, leistung, schlimmste, strom, zahlText, type Bedingungen, type KreisErgebnis, type Meldung, type Stufe, type TeilErgebnis, type Verbraucher } from './stromkreis';
import { verteilerPruefen, vKreise, type VerteilerErgebnis } from './verteiler';
import { geraetLeistung, raumFaktor, raumlasten } from './raumlast';
import { raumVon } from '../modell/raeume';
import { umgebungPruefen, type UmgebungErgebnis } from './umgebung';
import { zuleitungBerechnen } from './zuleitung';

export const STANDARD: { verlegeart: Verlegeart; temp: number; gleich: number } = { verlegeart: 'C', temp: 30, gleich: 1 };

export interface KreisPruefung extends KreisErgebnis {
  kreis: Stromkreis;
  vorgaben: KreisVorgaben;
  bedingungen: Bedingungen;
  /** Aus dem Plan ermittelte Häufung, unabhängig von der Vorgabe */
  haeufungPlan: number;
  /** Gerätearten mit eigener Leistung */
  arten: ('socket' | 'lamp' | 'big')[];
  /** Nur bei Zuleitungen: Strom je Außenleiter */
  strom?: [number, number, number];
  /** Nur mit Motor oder nach Vorgabe */
  kennlinie?: Kennlinie;
  /** Strecke bis zum entferntesten Punkt in m, Umwege über Schalter eingerechnet; null ohne Weg */
  laenge: number | null;
  /** Nur mit erfasstem Hausanschluss */
  fehlerfall?: Fehlerfall;
  /** Räume, die der Stromkreis versorgt */
  raeume?: number[];
  /** Nur Zuleitungen: Im Unterverteiler sitzen weitere FI */
  fiDahinter?: true;
  /** Höchster FI-Typ, den ein Gerät verlangt */
  fiArt?: FiArt;
  /** Erzeuger oder Speicher am Stromkreis, siehe `VKreis` */
  quelle?: 'nur' | 'auch';
  zurueck?: Leiterstroeme;
}

export interface VerteilerPruefung extends VerteilerErgebnis {
  /** Geräte-ID, 0 ohne Verteiler */
  id: number;
  name: string;
  /** Nummer der Zuleitung, nur bei Unterverteilern */
  zuleitung?: number;
}

export interface Pruefung {
  kreise: KreisPruefung[];
  leitungen: Map<number, TeilErgebnis>;
  /** Hauptverteiler zuerst, dann die angeschlossenen Unterverteiler */
  verteiler: VerteilerPruefung[];
  /** Benötigte Leiter und verlegte Adern je Leitung; ohne Anschluss an den Verteiler fehlt sie */
  adern: Map<number, Adern>;
  schaltungen: SchaltPruefung[];
  /** Schalter und Leuchten ohne Schaltung */
  ohneSchaltung: Meldung[];
  /** Fehlende Angaben je Großverbraucher */
  geraete: Map<number, Meldung[]>;
  anschluss?: AnschlussPruefung;
  /** Schutzbereiche, Schutzart und Erdkabel, je Gerät oder Trasse */
  umgebung: Map<number, UmgebungErgebnis>;
  /** Geräte am Lastmanagement in der Reihenfolge ihres Rangs */
  zuteilung: Zuteilung[];
  anmeldungen: AnmeldePunkt[];
  netz: NetzErgebnis;
  /** Erst wenn der Abschnitt erfasst ist */
  schutz?: { meldungen: Meldung[]; stufe: Stufe };
  einheiten?: Einheiten;
}

/**
 * Häufung je Stromkreis: die größte Anzahl n, für die mindestens n Stromkreise
 * über mehr als `abLaenge` Meter denselben Weg nehmen.
 */
export function haeufungErmitteln(kreise: Stromkreis[], wege: Map<number, Weg | null>, abLaenge: number): number[] {
  const belegung = new Map<string, { l: number; kreise: Set<number> }>();
  for (const k of kreise) for (const a of k.abschnitte) for (const e of wege.get(a.leitung)?.kanten ?? []) {
    const b = belegung.get(e.id) ?? { l: e.l, kreise: new Set() };
    b.kreise.add(k.nr);
    belegung.set(e.id, b);
  }
  return kreise.map((k) => {
    const eigene = [...belegung.values()].filter((b) => b.kreise.has(k.nr));
    for (let n = kreise.length; n > 1; n--) {
      if (eigene.reduce((s, b) => s + (b.kreise.size >= n ? b.l : 0), 0) > abLaenge) return n;
    }
    return 1;
  });
}

/** Voreinstellung aus der Bauform der Wände, durch die der Stromkreis läuft */
export const verlegeartVon = (S: Projekt, kreis: Stromkreis, wege: Map<number, Weg | null>): Verlegeart => (kreis.abschnitte.some((a) => verlegeartEntlang(S, wege.get(a.leitung)) === 'A2') ? 'A2' : STANDARD.verlegeart);

export function projektPruefen(S: Projekt, wege: Map<number, Weg | null>, kreise: Stromkreise, r: Regeln): Pruefung {
  const haeufung = haeufungErmitteln(kreise.liste, wege, r.haeufungAbLaenge);
  const vorgabenVon = (kreis: Stromkreis) => S.cables.find((c) => c.id === kreis.wurzel)?.kreis ?? {};
  const bedingungenVon = (kreis: Stromkreis, v: KreisVorgaben): Bedingungen => ({
    verlegeart: v.verlegeart ?? verlegeartVon(S, kreis, wege), temp: v.temp ?? STANDARD.temp,
    haeufung: v.haeufung ?? haeufung[kreis.nr], gleich: v.gleich ?? gleichStandard(kreis, r), A: v.A, In: v.In, ...(kreis.abschnitte.some((a) => wege.get(a.leitung)?.erd) ? { erde: true } : {}),
  });
  const raeume = raumlasten(S, r), raumJe = new Map(S.devs.map((d) => [d.id, raeume.get(raumVon(S, d)?.id ?? -1)]));
  /** Was ein Raum über einen Stromkreis höchstens zieht, samt Hinweisen */
  const raumTeile = (kreis: Stromkreis) => {
    const summen = new Map<number, { W: number; groesstes: number }>(), faktoren = new Map<number, number>(), hinweise: Meldung[] = [];
    for (const a of kreis.abschnitte) {
      const l = raumJe.get(a.nach);
      if (!l) continue;
      const s = summen.get(l.raum.id) ?? { W: 0, groesstes: 0 }, W = geraetLeistung(geraet(S, a.nach)!, r);
      summen.set(l.raum.id, { W: s.W + W, groesstes: Math.max(s.groesstes, W) });
    }
    for (const [id, s] of summen) {
      const l = raeume.get(id)!, f = raumFaktor(l, s.W), w = (v: number) => zahlText(v, 0);
      faktoren.set(id, f);
      if (l.max < s.groesstes) hinweise.push({ stufe: 'pruefen', text: `Höchstlast von „${l.raum.name}“ mit ${w(l.max)} W ist kleiner als das größte Gerät mit ${w(s.groesstes)} W.` });
      if (f !== 1) hinweise.push({ stufe: 'ok', text: `Raum „${l.raum.name}“: gerechnet mit ${w(s.W * f)} W statt ${w(s.W)} W, nach der Höchstlast des Raums` });
    }
    return { faktoren, hinweise };
  };
  const verbraucher = (id: number, faktoren: Map<number, number>): Verbraucher => {
    const d = geraet(S, id)!;
    return { name: geraetName(d), art: istVerteiler(d) || d.t === 'dose' ? 'switch' : (d.t as Verbraucher['art']), p: aufnahme(d, r), ph: d.ph, ...(d.t === 'big' && d.steck ? { steck: true } : {}), cos: d.cos, f: faktoren.get(raumJe.get(id)?.raum.id ?? -1) };
  };
  const istDauer = (id: number) => { const d = geraet(S, id); return d?.t === 'big' && (!!d.dauer || istGesteuert(d)); };
  const faelle = vorrangFaelle(S, kreise), vorrang = vorrangHinweise(S, kreise);
  type Anteil = 'alle' | 'dauer' | 'gesteuert' | 'quelle';
  const zaehlt = (id: number, was: Anteil) => { const d = geraet(S, id); return was === 'quelle' ? istQuelle(d) : !nurErzeuger(d) && (was === 'alle' || (was === 'dauer' ? istDauer(id) : istGesteuert(d))); };
  /** Strom je Außenleiter für die Zuleitung: Je Außenleiter zählt ein Raum höchstens mit seiner Höchstlast. Auf Wunsch nur der Anteil der Dauerläufer, der geregelten Geräte oder der Erzeuger. */
  const zuleitungStrom = (eigene: KreisPruefung[], leiter: Record<number, Aussenleiter>, was: Anteil = 'alle') => [1, 2, 3].map((L) => Math.max(...faelle.map((aus) => {
    const jeRaum = new Map<number, { W: number; I: number }>();
    for (const k of eigene) {
      if (!aussenleiter(k, leiter[k.kreis.wurzel]).includes(L as Aussenleiter)) continue;
      const { faktoren } = raumTeile(k.kreis);
      for (const a of k.kreis.abschnitte) {
        const v = verbraucher(a.nach, faktoren), id = raumJe.get(a.nach)?.raum.id ?? 0, s = jeRaum.get(id) ?? { W: 0, I: 0 }, g = k.bedingungen.gleich;
        if (was !== 'quelle' && aus.has(a.nach)) continue;
        if (was !== 'quelle' && nurErzeuger(geraet(S, a.nach))) continue;
        jeRaum.set(id, { W: s.W + (leistung(v, r) * g) / (v.ph ?? 1), I: s.I + (zaehlt(a.nach, was) ? strom(v, r) * g : 0) });
      }
    }
    return [...jeRaum].reduce((summe, [id, s]) => summe + s.I * (s.W && was !== 'quelle' ? Math.min(1, (raeume.get(id)?.max ?? Infinity) / s.W) : 1), 0);
  }))) as [number, number, number];
  const rechnen = (kreis: Stromkreis, vor?: number | null, zuleitung?: { l: number; A: number }): KreisPruefung => {
    const vorgaben = vorgabenVon(kreis), bedingungen = bedingungenVon(kreis, vorgaben);
    const { faktoren, hinweise } = raumTeile(kreis), index = new Map(kreis.abschnitte.map((a, j) => [a.nach, j])), umweg = umwege(S, kreis, wege);
    const teile = kreis.abschnitte.map((a) => {
      return { id: a.leitung, vor: index.get(a.von) ?? null, l: wege.get(a.leitung)?.l ?? null, last: verbraucher(a.nach, faktoren), umweg: umweg.get(a.nach) };
    });
    const e = kreisBerechnen(teile, bedingungen, r, vor);
    // Motoren und Geräte, die allein bleiben sollen
    const geraete = kreis.abschnitte.map((a) => geraet(S, a.nach)!);
    const strecke = (i: number): number | null => { const t = teile[i], davor = t.vor == null ? 0 : strecke(t.vor); return t.l == null || davor == null ? null : t.l + davor; };
    const motoren = geraete.flatMap((d, i) => { const k = motorVon(d)?.k; return k == null ? [] : [{ v: teile[i].last, k, l: strecke(i), du: e.teile[i].du }]; });
    const anlauf = anlaufPruefen(motoren, { In: e.In, A: e.A, Ib: e.Ib, gleich: bedingungen.gleich, kennlinie: vorgaben.kennlinie, zuleitung }, r);
    hinweise.push(...geraete.flatMap((d) => [...motorHinweise(d, geraetName(d)), ...energieHinweise(d, geraetName(d), r), ...(vorrang.get(d.id) ?? [])]), ...anlauf.meldungen);
    const verbrauchen = geraete.filter((_, i) => leistung(teile[i].last, r) > 0);
    if (verbrauchen.length > 1) for (const d of verbrauchen) if ((d.t === 'big' || d.t === 'socket') && d.eigen) hinweise.push({ stufe: 'pruefen', text: `„${geraetName(d)}“ soll einen eigenen Stromkreis haben, hier hängen weitere Verbraucher.` });
    const quellen = geraete.filter(istQuelle), quelle = !quellen.length ? undefined : quellen.every(nurErzeuger) ? 'nur' as const : 'auch' as const;
    if (quelle && verbrauchen.length > 1) hinweise.push({ stufe: 'unzulaessig', text: 'Erzeuger und Speicher brauchen einen eigenen Stromkreis: Sonst kann die Leitung mehr Strom führen, als die Sicherung begrenzt.' });
    if (quelle && r.energie) hinweise.push({ stufe: e.duMax <= r.energie.spannungsanhebungProzent + 1e-9 ? 'ok' : 'unzulaessig', text: `Beim Einspeisen steigt die Spannung um ${zahlText(e.duMax, 2)} % von höchstens ${zahlText(r.energie.spannungsanhebungProzent)} %` });
    const strecken = teile.map((t, i) => { const l = strecke(i); return l == null ? null : l + (t.umweg?.l ?? 0); });
    const fiArt = hoechsteFiArt(geraete.map(fiArtVon));
    const max = r.aufteilung, zahlVon = (t: string) => geraete.filter((d) => d.t === t).length;
    if (max) for (const [n, hoechstens, was] of [[zahlVon('socket'), max.maxSteckdosen, 'Steckdosen'], [zahlVon('lamp'), max.maxLeuchten, 'Leuchten']] as const) if (n > hoechstens) hinweise.push({ stufe: 'pruefen', text: `${n} ${was} an einem Stromkreis, vorgesehen sind höchstens ${hoechstens}.` });
    if (hinweise.length) for (const x of [e, ...e.teile]) { x.meldungen = [...x.meldungen, ...hinweise]; x.stufe = schlimmste(x.meldungen.map((m) => m.stufe)); }
    if (kreis.abschnitte.some((a) => geraet(S, a.nach)!.t === 'sub')) {
      const m: Meldung = { stufe: 'unzulaessig', text: 'Der Unterverteiler hängt nicht direkt am Hauptverteiler und wird nicht mitgerechnet.' };
      for (const x of [e, ...e.teile]) { x.meldungen = [m, ...x.meldungen]; x.stufe = 'unzulaessig'; }
    }
    const arten = [...new Set(teile.map((t) => t.last.art))].filter((a) => a !== 'switch');
    return { ...e, ...(anlauf.kennlinie ? { kennlinie: anlauf.kennlinie } : {}), ...(fiArt ? { fiArt } : {}), ...(quelle ? { quelle } : {}), laenge: strecken.some((l) => l == null) ? null : Math.max(...(strecken as number[])), arten, raeume: [...new Set(kreis.abschnitte.flatMap((a) => raumJe.get(a.nach)?.raum.id ?? []))], kreis, vorgaben, bedingungen, haeufungPlan: haeufung[kreis.nr] };
  };

  const ergaenzen = (k: KreisPruefung, neu: Meldung[]) => { for (const x of [k, ...k.teile]) { x.meldungen = [...x.meldungen, ...neu]; x.stufe = schlimmste(x.meldungen.map((m) => m.stufe)); } };
  /** Bilanz am Hausanschluss und Fehlerfall je Stromkreis, von der Einspeisung nach außen */
  const mitAnschluss = (a: Hausanschluss, bId: number): AnschlussPruefung => {
    const amHaupt = ergebnis.filter((k) => k.kreis.verteiler === bId), endkreise = amHaupt.filter((k) => k.kreis.speist == null);
    const summe = (l: Leiterstroeme[]) => [0, 1, 2].map((L) => l.reduce((s, x) => s + x[L], 0)) as Leiterstroeme;
    const strom = summe([zuleitungStrom(endkreise, haupt.leiter), ...unterLast]), dauer = summe([zuleitungStrom(endkreise, haupt.leiter, 'dauer'), ...unterDauer]);
    // Lastmanagement: Für die geregelten Geräte zählt zusammen höchstens die zugesicherte Obergrenze
    const geregelt = summe([zuleitungStrom(endkreise, haupt.leiter, 'gesteuert'), ...unterGeregelt]), eins = a.ph === 1, LM = S.lastmanagement;
    const jeL = eins ? [geregelt[0] + geregelt[1] + geregelt[2], 0, 0] : geregelt, weniger = jeL.map((i) => (LM == null ? 0 : Math.max(0, i - LM)));
    if (eins) { for (const l of [strom, dauer]) { l[0] += l[1] + l[2]; l[1] = l[2] = 0; } }
    for (const l of [strom, dauer]) weniger.forEach((w, L) => { l[L] -= w; });
    const e = anschlussPruefen({ ...a, wohnungen: a.wohnungen ?? S.einheiten?.length }, { strom, dauer, dreiphasig: ergebnis.some((k) => k.dreiphasig || k.zweiphasig), groessteSicherung: Math.max(0, ...amHaupt.map((k) => k.In)) }, r);
    const zusatz: Meldung[] = einspeisungPruefen(summe([zuleitungStrom(endkreise, haupt.leiter, 'quelle'), ...unterQuelle]), eins, e.grenze, r);
    if (Math.max(...jeL)) zusatz.push(LM == null ? { stufe: 'pruefen', text: 'Obergrenze des Lastmanagements fehlt, gerechnet wird mit der Summe aller geregelten Geräte.' }
      : { stufe: 'ok', text: `Lastmanagement: höchstens ${zahlText(LM)} A statt ${zahlText(Math.max(...jeL))} A je Außenleiter. Die Obergrenze muss im Gerät eingestellt und nachgewiesen sein.` });
    if (zusatz.length) { e.meldungen = [...e.meldungen, ...zusatz]; e.stufe = schlimmste(e.meldungen.map((m) => m.stufe)); }
    const fiKreise = new Set([haupt, ...unter].flatMap((v) => v.gruppen.flatMap((g) => (g.fi ? g.kreise.map((k) => k.id) : [])))), Zs = new Map<number, number | undefined>([[bId, e.Zs]]);
    for (const k of [...ergebnis].sort((x, y) => +(x.kreis.speist == null) - +(y.kreis.speist == null))) {
      const zu = k.kreis.speist != null;
      const f = fehlerfallPruefen({ In: k.In, A: k.A, kennlinie: k.kennlinie, zuleitung: zu, l: k.laenge, vor: Zs.get(k.kreis.verteiler), fi: fiKreise.has(k.kreis.wurzel), netz: a.netz }, r);
      if (f.fall) k.fehlerfall = f.fall;
      if (zu) {
        Zs.set(k.kreis.speist!, f.fall?.Zs);
      }
      ergaenzen(k, f.meldungen);
    }
    return e;
  };

  const ergebnis: KreisPruefung[] = [], unter: VerteilerPruefung[] = [], unterLast: Leiterstroeme[] = [], unterDauer: Leiterstroeme[] = [], unterGeregelt: Leiterstroeme[] = [], unterQuelle: Leiterstroeme[] = [], einphasig = S.anschluss?.ph === 1;
  for (const k of kreise.liste) if (k.speist == null) ergebnis[k.nr] = rechnen(k);
  for (const k of kreise.liste) {
    if (k.speist == null) continue;
    // Die Ströme im Unterverteiler hängen nicht von der Zuleitung ab, nur der Spannungsfall
    const d = geraet(S, k.speist) as WandGeraet, eigene = kreise.liste.filter((x) => x.verteiler === k.speist).map((x) => ergebnis[x.nr]);
    const v = verteilerPruefen(vKreise(eigene), d.belegung, d.reihen, r, relaisIn(S, kreise, k.speist, r), einphasig, d.fiAnzahl), vorgaben = vorgabenVon(k), bedingungen = bedingungenVon(k, vorgaben);
    const l = wege.get(k.wurzel)?.l ?? null;
    const alle = zuleitungStrom(eigene, v.leiter), dauer = zuleitungStrom(eigene, v.leiter, 'dauer'), zurueck = zuleitungStrom(eigene, v.leiter, 'quelle');
    unterGeregelt.push(zuleitungStrom(eigene, v.leiter, 'gesteuert'));
    unterQuelle.push(zurueck);
    unterLast.push(alle);
    unterDauer.push(dauer);
    // Dauerläufer so hochgerechnet, dass sie nach der Gleichzeitigkeit der Zuleitung voll zählen
    const bezug = alle.map((i, L) => i - dauer[L] + dauer[L] / bedingungen.gleich) as Leiterstroeme;
    // Speist der Unterverteiler mehr zurück, als er bezieht, bestimmt das die Zuleitung
    const last = bezug.map((i, L) => Math.max(i, zurueck[L] / bedingungen.gleich)) as Leiterstroeme;
    const e = zuleitungBerechnen({ id: k.wurzel, l, strom: last, groessteSicherung: Math.max(0, ...eigene.map((x) => x.In)) }, bedingungen, r);
    const groesste = Math.max(0, ...eigene.map((x) => x.In)), sel: Meldung[] = [];
    // Ist die Vorsicherung nicht einmal größer, steht das schon bei der Zuleitung
    if (groesste && e.In > groesste) selektiv('Vorsicherung', e.In, 'größte Sicherung im Unterverteiler', groesste, r, (stufe, text) => sel.push({ stufe, text }));
    ergebnis[k.nr] = { ...e, ...(v.gruppen.some((g) => g.fi) ? { fiDahinter: true as const } : {}), laenge: l, arten: [], kreis: k, vorgaben, bedingungen, haeufungPlan: haeufung[k.nr], strom: bezug.map((i) => i * bedingungen.gleich) as KreisPruefung['strom'], ...(Math.max(...zurueck) ? { zurueck } : {}) };
    if (sel.length) ergaenzen(ergebnis[k.nr], sel);
    for (const x of eigene) ergebnis[x.kreis.nr] = rechnen(x.kreis, l == null ? null : e.duMax, l == null ? undefined : { l, A: e.A });
    unter.push({ ...v, id: k.speist, name: geraetName(d), zuleitung: k.nr });
  }
  const b = verteiler(S), haupt = verteilerPruefen(vKreise(ergebnis.filter((k) => k.kreis.verteiler === b?.id)), S.belegung, S.reihen, r, b ? relaisIn(S, kreise, b.id, r) : [], einphasig, S.fiAnzahl);
  const anschluss = S.anschluss && b ? mitAnschluss(S.anschluss, b.id) : undefined;
  // Vorhandenes wird mit dem gerechnet, was aufgenommen ist; die Vorschläge der App sind dort keine Tatsachen
  const vorhanden = (x?: { status?: Baustatus }) => x?.status === 'bestand' || x?.status === 'vermutet', leitung = new Map(S.cables.map((c) => [c.id, c]));
  for (const k of ergebnis) {
    const teile = k.kreis.abschnitte, neu: Meldung[] = [], fehlt: string[] = [];
    if (vorhanden(leitung.get(k.kreis.wurzel)) && k.vorgaben.In == null) fehlt.push(`Sicherung (gerechnet mit ${zahlText(k.In, 0)} A)`);
    if (teile.some((a) => vorhanden(leitung.get(a.leitung))) && k.vorgaben.A == null) fehlt.push(`Querschnitt (gerechnet mit ${zahlText(k.A).replace(',0', '')} mm²)`);
    if (fehlt.length) neu.push({ stufe: 'pruefen', text: `Im Bestand nicht aufgenommen: ${fehlt.join(' und ')}.` });
    if (teile.some((a) => leitung.get(a.leitung)?.status === 'vermutet' || geraet(S, a.nach)?.status === 'vermutet')) neu.push({ stufe: 'pruefen', text: 'Enthält Teile, die nur vermutet sind. Bitte vor Ort klären.' });
    if (neu.length) ergaenzen(k, neu);
  }
  for (const [v, d] of [[haupt, b], ...unter.map((u) => [u, geraet(S, u.id)])] as [VerteilerErgebnis, Geraet | undefined][]) {
    if (!vorhanden(d) || !v.automatisch || !v.gruppen.length) continue;
    v.meldungen = [...v.meldungen, { stufe: 'pruefen', text: 'Vorhandener Verteiler: Die Belegung und die FI sind ein Vorschlag der App und nicht aufgenommen. Bitte eintragen, was wirklich eingebaut ist.' }];
    v.stufe = schlimmste([v.stufe, 'pruefen']);
  }
  // Hinter der Sicherung kommen Netz und Einspeisung zusammen: Das muss die Sammelschiene aushalten
  for (const [v, u] of [[haupt, undefined], ...unter.map((x) => [x, x])] as [VerteilerErgebnis, VerteilerPruefung | undefined][]) {
    const id = u ? u.id : b?.id, eigene = ergebnis.filter((k) => k.kreis.verteiler === id), quellen = eigene.filter((k) => k.quelle || k.zurueck);
    const vor = u ? ergebnis[u.zuleitung!].In : anschluss?.grenze;
    if (!quellen.length) continue;
    const plus = quellen.reduce((s, k) => s + (k.zurueck ? Math.max(...k.zurueck) : k.In), 0);
    v.meldungen = [...v.meldungen, vor == null ? { stufe: 'pruefen', text: 'Hier wird eingespeist. Ohne Absicherung des Hausanschlusses lässt sich die Belastung der Sammelschiene nicht angeben.' }
      : { stufe: 'ok', text: `Einspeisung: Die Sammelschiene und die Verdrahtung müssen ${zahlText(vor + plus, 0)} A aushalten (${zahlText(vor, 0)} A aus dem Netz und ${zahlText(plus, 0)} A aus der Einspeisung).` }];
    v.stufe = schlimmste([v.stufe, ...v.meldungen.map((m) => m.stufe)]);
  }
  for (const k of ergebnis) if (k.kreis.abschnitte.some((a) => energieVon(geraet(S, a.nach))?.art === 'wallbox') && ![haupt, ...unter].some((v) => v.gruppen.some((g) => g.fi && !g.fi.selektiv && g.kreise.some((x) => x.id === k.kreis.wurzel)))) ergaenzen(k, [{ stufe: 'unzulaessig', text: 'Die Wallbox braucht einen FI.' }]);
  const adern = new Map<number, Adern>();
  for (const k of ergebnis) {
    const leiter = adernErmitteln(S, k.kreis), zuViel: string[] = [];
    k.kreis.abschnitte.forEach((a, i) => {
      const verlegt = verlegteAdern(leiter[i].length, k.A);
      adern.set(a.leitung, { leiter: leiter[i], verlegt });
      if (verlegt.length < 2) return;
      const text = `${leiter[i].length} Adern nötig, das sind ${verlegt.length} Leitungen nebeneinander (${verlegt.map((n) => n + '-adrig').join(' und ')}).`, m: Meldung = { stufe: 'pruefen', text };
      const teil = k.teile.find((t) => t.id === a.leitung)!;
      teil.meldungen = [...teil.meldungen, m];
      teil.stufe = schlimmste([teil.stufe, 'pruefen']);
      zuViel.push(text);
    });
    if (zuViel.length) { k.meldungen = [...k.meldungen, { stufe: 'pruefen', text: `${zuViel.length === 1 ? 'Eine Leitung braucht' : `${zuViel.length} Leitungen brauchen`} mehr Adern, als ein Kabel hat.` }]; k.stufe = schlimmste([k.stufe, 'pruefen']); }
  }
  const fiKreise = new Set([haupt, ...unter].flatMap((v) => v.gruppen.flatMap((g) => (g.fi && !g.fi.selektiv ? g.kreise.map((k) => k.id) : []))));
  const alleVerteiler: VerteilerPruefung[] = [{ ...haupt, id: b?.id ?? 0, name: unter.length ? 'Hauptverteiler' : 'Verteiler' }, ...unter], einheiten = einheitenPruefen(S, kreise, ergebnis, alleVerteiler);
  return {
    umgebung: umgebungPruefen(S, kreise, wege, fiKreise, r),
    ...(anschluss ? { anschluss } : {}), zuteilung: zuteilen(S, r), anmeldungen: anmeldungen(S, r), netz: netzPruefen(S, r), ...(S.schutz ? { schutz: schutzPruefen(S, kreise, wege, r) } : {}),
    geraete: new Map(S.devs.map((d): [number, Meldung[]] => [d.id, [...motorHinweise(d, geraetName(d)), ...energieHinweise(d, geraetName(d), r), ...(vorrang.get(d.id) ?? [])]]).filter((x) => x[1].length)),
    adern, schaltungen: schaltungenPruefen(S, kreise, (nr) => ergebnis[nr].In, r), ohneSchaltung: ohneSchaltung(S),
    kreise: ergebnis, leitungen: new Map(ergebnis.flatMap((e) => e.teile.map((t) => [t.id, t]))),
    verteiler: alleVerteiler, ...(einheiten ? { einheiten } : {}),
  };
}

/** Gleichzeitigkeit ohne eigene Vorgabe: bei Zuleitungen aus der Regeldatei */
export const gleichStandard = (k: Stromkreis, r: Regeln) => (k.speist == null ? STANDARD.gleich : r.unterverteiler?.gleichzeitigkeit ?? 1);
