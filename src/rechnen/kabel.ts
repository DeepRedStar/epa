/** Kabelliste, Füllgrad von Rohren und Kanälen, Durchführungen, Klemmen und Ringe. */
import { datenkabel, istLwl } from '../modell/datennetz';
import { anWand, deckeVon, imKanal, kabelnummern, KANALARTEN } from '../modell/kabel';
import { FAMILIEN, familieVon, knoten } from '../modell/netz';
import { geschoss } from '../modell/geschosse';
import { geraet, geraetName } from '../modell/projekt';
import { raumVon } from '../modell/raeume';
import { leiterBedarf } from '../modell/schaltung';
import type { Stromkreise, Weg } from '../modell/leitungswege';
import type { Baustatus, Durchgang, Kanal, Projekt } from '../modell/typen';
import { STANDARD, type Pruefung } from './pruefung';
import type { Regeln } from './regeln';
import { passt, schlimmste, zahlText as z, type Meldung, type Stufe } from './stromkreis';

export interface Kabel {
  id: number;
  nr: string;
  /** Mehrere, wenn eine Leitung für die Adern nicht reicht */
  typen: string[];
  von: string;
  nach: string;
  /** m ohne Zuschlag, null ohne Weg */
  l: number | null;
  verlegeart: string;
  kreis?: number;
  status?: Baustatus;
  /** Außendurchmesser je Stück in mm, null ohne Angabe in der Regeldatei */
  d: number | null;
}
export interface KanalErgebnis { kanal: Kanal; leitungen: number[]; belegt: number | null; erlaubt: number | null; meldungen: Meldung[]; stufe: Stufe }
export interface Durchfuehrung { an: number; g?: number; ort: string; leitungen: number[]; art: Durchgang['art']; pflicht: boolean; eintrag?: Durchgang }
export interface Klemmstelle { id: number; ort: string; klemmen: { leiter: string; n: number; A: number }[] }
export interface Bestellung { typ: string; ringe: number; stuecke: number[]; rest: number; meter: number }
export interface Kabelplan { liste: Kabel[]; nummern: Map<number, string>; doppelt: string[]; kanaele: KanalErgebnis[]; durchfuehrungen: Durchfuehrung[]; klemmen: Klemmstelle[]; bestellung: Bestellung[]; stufe: Stufe }

const k = (v: number) => String(v).replace('.', ',');
/** Gleiche Leitungen zusammengefasst: „2 × Datenleitung“ */
export const typenText = (typen: string[]) => [...new Set(typen)].map((t) => { const n = typen.filter((x) => x === t).length; return n > 1 ? `${n} × ${t}` : t; }).join(' + ');
const ortVon = (S: Projekt, id: number) => {
  const d = knoten(S, id);
  if (!d) return '';
  const raum = raumVon(S, d)?.name;
  return geraetName(d) + (raum ? `, ${raum}` : '');
};

export function kabelPlanen(S: Projekt, wege: Map<number, Weg | null>, kreise: Stromkreise, p: Pruefung, r: Regeln): Kabelplan {
  const nummern = kabelnummern(S, kreise), alleWege = new Map([...wege, ...p.netz.wege]), t = r.kabel;
  const da = new Set([...S.cables, ...(S.netzleitungen ?? [])].map((x) => x.id));
  for (const id of [...alleWege.keys()]) if (!da.has(id)) alleWege.delete(id);
  const nachKreis = new Map(kreise.liste.flatMap((q) => q.abschnitte.map((a) => [a.leitung, a] as const)));

  const liste: Kabel[] = S.cables.map((c) => {
    const a = nachKreis.get(c.id), nr = kreise.vonLeitung.get(c.id), q = nr == null ? undefined : p.kreise[nr], w = wege.get(c.id), adern = p.adern.get(c.id)?.verlegt ?? [];
    const d = q && t && adern.length ? adern.map((n) => t.durchmesser[`${n}x${q.A}`]) : [];
    return {
      id: c.id, nr: nummern.get(c.id)!, typen: q ? adern.map((n) => `${w?.erd ? 'Erdkabel' : 'Mantelleitung'} ${n} × ${k(q.A)} mm²`) : ['noch offen'],
      von: ortVon(S, a?.von ?? c.a), nach: ortVon(S, a?.nach ?? c.b), l: w?.l ?? null, verlegeart: q ? S.cables.find((x) => x.id === q.kreis.wurzel)!.kreis?.verlegeart ?? STANDARD.verlegeart : '', ...(nr == null ? {} : { kreis: nr }), ...(c.status ? { status: c.status } : {}),
      // Mehrere Leitungen nebeneinander zählen wie eine mit gleicher Fläche
      d: d.length && d.every((x) => x != null) ? Math.sqrt(d.reduce((s, x) => s + x! * x!, 0)) : null,
    };
  });
  for (const l of S.netzleitungen ?? []) {
    const f = familieVon(S, l), q = datenkabel(S, l, p.netz.wege.get(l.id)?.erd), n = q?.n ?? 1, d = t?.durchmesser[q?.lwl ? 'lwl' : f];
    liste.push({ id: l.id, nr: nummern.get(l.id)!, typen: Array.from({ length: n }, () => q?.typ ?? FAMILIEN[f].leitung), von: ortVon(S, l.a), nach: ortVon(S, l.b), l: p.netz.wege.get(l.id)?.l ?? null, verlegeart: '', ...(l.status ? { status: l.status } : {}), d: d == null ? null : d * Math.sqrt(n) });
  }
  liste.sort((a, b) => a.nr.localeCompare(b.nr, 'de', { numeric: true }));
  const jeId = new Map(liste.map((x) => [x.id, x])), zaehlt = new Map<string, number>();
  for (const x of liste) zaehlt.set(x.nr, (zaehlt.get(x.nr) ?? 0) + 1);

  const kanaele = (S.kanaele ?? []).map((K): KanalErgebnis => {
    const leitungen = imKanal(S, K, alleWege), kabel = leitungen.map((id) => jeId.get(id)!), meldungen: Meldung[] = [];
    const flaeche = (K.art === 'rohr' ? (Math.PI * K.m[0] ** 2) / 4 : K.m[0] * K.m[1]) * (K.n ?? 1), offen = kabel.some((x) => x.d == null);
    const grenze = t && t.fuellgrad[K.art] * (1 - (K.reserve ?? 0) / 100), belegt = offen || !t ? null : kabel.reduce((s, x) => s + (Math.PI * x.d! ** 2) / 4, 0) / flaeche;
    if (!kabel.length) meldungen.push({ stufe: 'ok', text: 'Noch leer. Liegt hier später etwas, steht der Füllgrad hier.' });
    else if (belegt == null || grenze == null) meldungen.push({ stufe: 'pruefen', text: 'Für mindestens eine Leitung fehlt der Durchmesser. Der Füllgrad ist nicht geprüft.' });
    else {
      const gut = passt(belegt, grenze);
      meldungen.push({ stufe: gut ? 'ok' : 'unzulaessig', text: `Zu ${z(belegt * 100, 0)} % gefüllt, höchstens ${z(grenze * 100, 0)} %${K.reserve ? ` bei ${z(K.reserve, 0)} % Reserve` : ''}.` });
      if (!gut && K.art === 'rohr') meldungen.push({ stufe: 'pruefen', text: `Nötig sind ${z(K.m[0] * Math.sqrt(belegt / grenze), 0)} mm innen oder ${Math.ceil(((K.n ?? 1) * belegt) / grenze - 1e-9)} Rohre.` });
      const dick = Math.max(...kabel.map((x) => x.d!));
      if (dick >= Math.min(...K.m)) meldungen.push({ stufe: 'unzulaessig', text: `Die dickste Leitung misst ${z(dick)} mm und passt nicht hinein.` });
    }
    const netz = new Set((S.netzleitungen ?? []).filter((l) => !istLwl(S, l)).map((l) => l.id)), beide = leitungen.some((id) => netz.has(id)) && leitungen.some((id) => S.cables.some((c) => c.id === id));
    if (beide && !K.trenn) meldungen.push({ stufe: 'pruefen', text: 'Strom- und Datenleitungen liegen zusammen. Bitte Trennsteg vorsehen oder zwei Kanäle.' });
    return { kanal: K, leitungen, belegt, erlaubt: grenze ?? null, meldungen, stufe: schlimmste(meldungen.map((m) => m.stufe)) };
  });

  const durchfuehrungen: Durchfuehrung[] = [], eintrag = (an: number, g?: number) => S.durchgaenge?.find((x) => x.an === an && x.g === g);
  const dazu = (x: Omit<Durchfuehrung, 'eintrag'>) => { const e = eintrag(x.an, x.g); durchfuehrungen.push({ ...x, ...(e ? { eintrag: e, art: e.art } : {}) }); };
  const decken = new Map<string, { steig: number; g: number; ids: Set<number> }>();
  for (const [id, w] of alleWege) for (const e of w?.kanten ?? []) {
    const d = deckeVon(e.id);
    if (!d) continue;
    const key = `${d.steig}:${d.g}`;
    if (!decken.has(key)) decken.set(key, { ...d, ids: new Set() });
    decken.get(key)!.ids.add(id);
  }
  for (const d of [...decken.values()].sort((a, b) => a.steig - b.steig || S.geschosse.findIndex((g) => g.id === a.g) - S.geschosse.findIndex((g) => g.id === b.g))) {
    const nr = S.steig.length > 1 ? `, Steigpunkt ${S.steig.findIndex((s) => s.id === d.steig) + 1}` : '';
    dazu({ an: d.steig, g: d.g, ort: `Decke über ${geschoss(S, d.g)!.name}${nr}`, leitungen: [...d.ids], art: 'brandschott', pflicht: false });
  }
  for (const [i, x] of (S.trassen ?? []).entries()) {
    const key = (q: [number, number]) => `T${x.g}:${q[0].toFixed(2)},${q[1].toFixed(2)}`, enden = [key(x.a), key(x.b)];
    // Nur wo die Leitung vom Graben ins Haus wechselt
    const ids = [...alleWege].filter(([, w]) => w?.kanten.some((e) => { const [a, b] = e.id.split('|'); return (enden.includes(a) && b[0] === 'L') || (enden.includes(b) && a[0] === 'L'); })).map(([id]) => id);
    if (ids.length) dazu({ an: x.id, ort: `Hauseinführung, Erdtrasse ${i + 1}`, leitungen: ids, art: 'abdichtung', pflicht: false });
  }
  for (const w of S.walls) if (w.brand) { const ids = anWand(S, w.id, alleWege); if (ids.length) dazu({ an: w.id, ort: `Brandwand${S.geschosse.length > 1 ? ' ' + geschoss(S, w.g)!.name : ''}`, leitungen: ids, art: 'brandschott', pflicht: true }); }

  /* Klemmen: jeder Leiter, der an einer Stelle auf mehrere Leitungen trifft */
  const klemmen: Klemmstelle[] = [];
  for (const q of kreise.liste) {
    const A = p.kreise[q.nr].A, bedarf = new Map(leiterBedarf(S, q));
    for (const stelle of q.abschnitte) {
      const d = geraet(S, stelle.nach)!;
      if (d.t === 'sub') continue;
      const hier = q.abschnitte.filter((a) => a.von === d.id || a.nach === d.id);
      if (hier.length < 2) continue;
      const enden = new Map<string, number>();
      for (const a of hier) for (const l of p.adern.get(a.leitung)?.leiter ?? []) enden.set(l, (enden.get(l) ?? 0) + 1);
      const l = [...enden].filter(([, n]) => n > 1).map(([leiter, n]) => ({ leiter, n: n + (d.t !== 'dose' && (leiter === 'PE' ? d.t !== 'switch' : bedarf.get(leiter)?.includes(d.id)) ? 1 : 0), A }));
      if (l.length) klemmen.push({ id: d.id, ort: ortVon(S, d.id), klemmen: l });
    }
  }

  return { liste, nummern, doppelt: [...zaehlt].filter(([, n]) => n > 1).map(([n]) => n), kanaele, durchfuehrungen, klemmen, bestellung: bestellen(S, liste), stufe: schlimmste([...kanaele.map((x) => x.stufe), ...(durchfuehrungen.some((x) => x.pflicht && !x.eintrag) ? ['pruefen' as const] : [])]) };
}

/** Teilt die Strecken auf Ringe auf, die längsten zuerst. Was länger als ein Ring ist, kommt als Meterware. */
export function bestellen(S: Projekt, liste: Kabel[]): Bestellung[] {
  const ring = S.gebinde ?? 100, jeTyp = new Map<string, number[]>();
  for (const x of liste) if (x.l != null && (!x.status || x.status === 'aendern')) for (const t of x.typen) jeTyp.set(t, [...(jeTyp.get(t) ?? []), x.l * (1 + S.waste / 100)]);
  return [...jeTyp].map(([typ, l]) => {
    const kurz = l.filter((x) => x <= ring).sort((a, b) => b - a), lang = l.filter((x) => x > ring), ringe: number[] = [];
    for (const x of kurz) { const i = ringe.findIndex((frei) => frei >= x - 1e-9); if (i < 0) ringe.push(ring - x); else ringe[i] -= x; }
    return { typ, ringe: ringe.length, stuecke: lang.map((x) => Math.ceil(x - 1e-6)), rest: ringe.reduce((s, x) => s + x, 0), meter: Math.ceil(l.reduce((s, x) => s + x, 0) - 1e-6) };
  }).sort((a, b) => a.typ.localeCompare(b.typ, 'de', { numeric: true }));
}

/** Klemmen nach Größe. Übliche Verbindungsklemmen nehmen 2, 3 oder 5 Leiter, darüber werden mehrere gebrückt. */
export function klemmenMaterial(stellen: Klemmstelle[]): Map<string, { n: number; A: number; menge: number }> {
  const r = new Map<string, { n: number; A: number; menge: number }>();
  const dazu = (n: number, A: number, menge: number) => { const key = `${n}x${A}`, alt = r.get(key); if (alt) alt.menge += menge; else r.set(key, { n, A, menge }); };
  for (const s of stellen) for (const x of s.klemmen) dazu([2, 3, 5].find((n) => n >= x.n) ?? 5, x.A, x.n > 5 ? Math.ceil((x.n - 2) / 3) : 1);
  return r;
}

export const kanalName = (S: Projekt, K: Kanal) => `${KANALARTEN[K.art]}${K.steig != null ? ' im Steigschacht' : S.geschosse.length > 1 ? `, ${geschoss(S, S.walls.find((w) => w.id === K.w)!.g)!.name}` : ''}`;

/** Zeile für Tabellenprogramme. Zellen, die dort als Formel gelten würden, bekommen ein Hochkomma. */
export const csv = (zeilen: (string | number | null)[][]) => '\uFEFF' + zeilen.map((l) => l.map((v) => {
  if (typeof v === 'number') return k(Math.round(v * 100) / 100);
  const t = v == null ? '' : /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
  return /[";\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
}).join(';')).join('\r\n') + '\r\n';
