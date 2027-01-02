/** Materialliste aus dem geprüften Projekt. Reine Funktionen ohne Oberfläche. */
import { bauformVon } from '../modell/bauform';
import { einsaetze, wand } from '../modell/projekt';
import { einsaetzeIn, rahmen } from '../modell/rahmen';
import { datenkabel } from '../modell/datennetz';
import { kanal } from './schaltungen';
import { bauart, SYSTEMARTEN, SYSTEME, zentralen } from '../modell/smarthome';
import { zaehlerZahl } from './einheiten';
import { teKreis } from './verteiler';
import { KANALARTEN, kanalLaenge } from '../modell/kabel';
import { stromkreiseBilden } from '../modell/leitungswege';
import { kabelPlanen, klemmenMaterial } from './kabel';
import type { Geraet, Projekt, WandGeraet } from '../modell/typen';
import type { Weg } from '../modell/leitungswege';
import type { Pruefung } from './pruefung';
import { FAMILIEN, familieVon } from '../modell/netz';
import { netzMaterial } from './netz';
import { ohneNetz, SCHALTER, schalterArt, type SchalterArt } from '../modell/schaltung';
import { istNeu, mitBestand } from '../modell/bestand';
import { aufnahme } from './motor';
import type { Regeln } from './regeln';
import { strom } from './stromkreis';

export interface Position {
  /** Bleibt bei Planänderungen gleich, trägt den Preis */
  key: string;
  gruppe: 'Leitungen' | 'Geräte' | 'Netz' | 'Verteiler';
  name: string;
  menge: number;
  einheit: 'm' | 'Stück';
  /** Einzelpreis netto in € */
  preis?: number;
  /** Gerät aus dem Produktlager */
  hersteller?: string;
  nr?: string;
}
export interface Materialliste {
  positionen: Position[];
  /** Summe aller Positionen mit Preis, netto */
  summe: number;
  ohnePreis: number;
  hinweise: string[];
}

const k = (v: number) => String(v).replace('.', ',');

export function materialErmitteln(S: Projekt, wege: Map<number, Weg | null>, p: Pruefung, r: Regeln): Materialliste {
  const mengen = new Map<string, Position>(), hinweise: string[] = [];
  const dazu = (key: string, gruppe: Position['gruppe'], name: string, menge: number, einheit: Position['einheit'] = 'Stück') => {
    if (!menge) return;
    const alt = mengen.get(key);
    if (alt) alt.menge += menge;
    else mengen.set(key, { key, gruppe, name, menge, einheit, preis: S.preise?.[key] });
  };

  // Bestand, der bleibt, wird nicht beschafft
  const geraete = S.devs.filter(istNeu), neu = new Set([...geraete, ...S.cables.filter(istNeu)].map((x) => x.id));
  /** Eingetragene Schutzart, sonst die verlangte; bis IP20 ohne Zusatz */
  const ipVon = (d: Geraet) => { const ip = d.ip ?? p.umgebung.get(d.id)?.ip; return ip && ip !== '20' ? ip : ''; };
  let ohneWeg = 0;
  for (const q of [...p.kreise].sort((a, b) => +a.dreiphasig - +b.dreiphasig || a.A - b.A)) {
    for (const a of q.kreis.abschnitte) {
      if (!neu.has(a.leitung)) continue;
      const l = wege.get(a.leitung)?.l, erd = wege.get(a.leitung)?.erd;
      if (l == null) ohneWeg++;
      else for (const adern of p.adern.get(a.leitung)!.verlegt) dazu(`${erd ? 'erdkabel' : 'leitung'}-${adern}x${q.A}`, 'Leitungen', `${erd ? 'Erdkabel' : 'Mantelleitung'} ${adern} × ${k(q.A)} mm²`, l * (1 + S.waste / 100), 'm');
    }
  }
  // Bei Umbauten zählt der Graben nur, wenn eine neue Leitung hineinkommt
  if (!mitBestand(S) || S.cables.some((c) => neu.has(c.id) && wege.get(c.id)?.erd)) for (const t of S.trassen ?? []) {
    const l = Math.hypot(t.a[0] - t.b[0], t.a[1] - t.b[1]);
    dazu('warnband', 'Leitungen', 'Kabel-Warnband', l, 'm');
    if (t.rohr) dazu('erdrohr', 'Leitungen', 'Schutzrohr für Erdkabel', l, 'm');
  }
  for (const m of mengen.values()) m.menge = Math.ceil(m.menge - 1e-6);

  const anzahl = (t: string) => geraete.reduce((s, d) => s + (d.t === t ? einsaetze(d) : 0), 0);
  const halb = S.gruppen.reduce((s, g) => s + (g.halb?.filter((id) => neu.has(id)).length ?? 0), 0);
  const gross = geraete.filter((d): d is WandGeraet => d.t === 'big'), schuko = gross.filter((d) => d.steck && (d.ph ?? 1) === 1).length, cee = gross.filter((d) => d.steck && (d.ph ?? 1) > 1).length;
  // Geräte mit besonderer Schutzart sind eigene Positionen
  const jeIp = (l: Geraet[]) => { const m = new Map<string, number>(); for (const d of l) { const ip = ipVon(d); if (ip) m.set(ip, (m.get(ip) ?? 0) + einsaetze(d)); } return [...m].sort(); };
  const halbe = new Set(S.gruppen.flatMap((g) => g.halb ?? [])), dosen = jeIp(geraete.filter((d) => (d.t === 'socket' && !halbe.has(d.id)) || (d.t === 'big' && d.steck && (d.ph ?? 1) === 1)));
  dazu('steckdose', 'Geräte', 'Schutzkontakt-Steckdose', anzahl('socket') - halb + schuko - dosen.reduce((s, x) => s + x[1], 0));
  for (const [ip, n] of dosen) dazu(`steckdose-ip${ip}`, 'Geräte', `Schutzkontakt-Steckdose, IP${ip}`, n);
  dazu('steckdose-halb', 'Geräte', 'Doppelsteckdose, eine Hälfte geschaltet', halb);
  // Taster und Melder für Bus oder Funk gibt es nur passend zum System
  const schalter = geraete.filter((d) => d.t === 'switch').map((d) => ({ art: schalterArt(S, d.id)?.art ?? 'aus', system: S.gruppen.find((g) => g.steuerung && g.stellen.includes(d.id))?.system }));
  for (const art of Object.keys(SCHALTER) as SchalterArt[]) for (const system of [undefined, ...SYSTEMARTEN]) dazu((art === 'aus' ? 'schalter' : `schalter-${art}`) + (system ? '-' + system : ''), 'Geräte', SCHALTER[art] + (system ? ', ' + SYSTEME[system].name : ''), schalter.filter((x) => x.art === art && x.system === system).length);
  const inDose = S.gruppen.filter((g) => g.dose && g.stellen.length && [...g.stellen, ...g.lasten].some((id) => neu.has(id)));
  for (const g of inDose) dazu(`dosenaktor-${kanal(g).toLowerCase().replaceAll(' ', '')}${g.system ? '-' + g.system : ''}`, 'Geräte', `Aktor für die Gerätedose${g.system ? ', ' + SYSTEME[g.system].name : ''}, ein Kanal ${kanal(g)}`, 1);
  if (S.gruppen.some((g) => bauart(g) && [...g.stellen, ...g.lasten].some((id) => neu.has(id)))) for (const t of zentralen(S)) dazu(`zentrale-${t.toLowerCase().replace(/[^a-z]+/g, '-')}`, 'Geräte', t, 1);
  // Wo mehrere Leitungen ankommen, wird geklemmt; das braucht Platz hinter dem Einsatz
  const tief = new Set(geraete.filter((d) => (d.t === 'socket' || d.t === 'switch') && (S.cables.filter((c) => c.a === d.id || c.b === d.id).length > 1 || inDose.some((g) => g.stellen[0] === d.id))).map((d) => d.id));
  // Die Dose richtet sich nach der Wand: Hohlwanddosen klemmen in der Platte, auf Putz steckt das Gerät in einem Gehäuse
  const dosenart = (d: WandGeraet) => bauformVon(wand(S, d.w)).dose, ART = { unterputz: ['', ''], beton: ['-beton', ' für Beton'], hohlwand: ['-hohl', ' für Hohlwände'], aufputz: ['-auf', ''] } as const;
  for (const art of Object.keys(ART) as (keyof typeof ART)[]) {
    const l = geraete.filter((d): d is WandGeraet => (d.t === 'socket' || d.t === 'switch' || (d.t === 'big' && !!d.steck && (d.ph ?? 1) === 1)) && dosenart(d) === art), n = l.reduce((s, d) => s + einsaetze(d), 0), [key, zusatz] = ART[art];
    if (art === 'aufputz') { dazu('gehaeuse-auf', 'Geräte', 'Aufputzgehäuse für Steckdosen und Schalter', n); continue; }
    const t = l.filter((d) => tief.has(d.id)).length;
    dazu('geraetedose' + key, 'Geräte', 'Gerätedose für Steckdosen und Schalter' + zusatz.replace(' für', ', für'), n - t);
    dazu('geraetedose-tief' + key, 'Geräte', 'Gerätedose, tief, mit Platz für Klemmen' + zusatz.replace(' für', ', für'), t);
  }
  // Feuchtraumgeräte haben eigene Gehäuse
  for (const x of rahmen(einsaetzeIn({ ...S, devs: geraete, netz: (S.netz ?? []).filter(istNeu) }).filter((e) => { const d = geraete.find((y) => y.id === e.id); return !d || !ipVon(d); })).sort((a, b) => a.n - b.n)) dazu(`rahmen-${x.n}`, 'Geräte', `Abdeckrahmen, ${x.n}-fach`, 1);
  dazu('abzweigdose', 'Geräte', 'Abzweigdose', anzahl('dose'));
  const pa = S.schutz ? Object.values(S.schutz.pa ?? {}).filter((x) => x === 'ja').length + S.labels.filter((l) => l.pa === 'ja').length : 0;
  dazu('pa-schiene', 'Verteiler', 'Haupterdungsschiene', pa ? 1 : 0);
  dazu('pa-anschluss', 'Verteiler', 'Anschlussklemme für Potentialausgleich', pa);
  // Hauptleitung und Zählerplatz: im Bestand ist unklar, was davon neu wird
  const ha = S.anschluss;
  if (ha && !mitBestand(S)) {
    if (ha.l && ha.A) dazu(`hauptleitung-${ha.ph === 1 ? 3 : 5}x${ha.A}`, 'Leitungen', `Hauptleitung ${ha.ph === 1 ? 3 : 5} × ${k(ha.A)} mm²`, Math.ceil(ha.l * (1 + S.waste / 100) - 1e-6), 'm');
    dazu('zaehlerplatz', 'Verteiler', 'Zählerplatz', ha.zaehler ?? zaehlerZahl(S) ?? 1);
    if (ha.sls) dazu(`sls-${ha.sls}`, 'Verteiler', `Schutzgerät vor dem Zähler ${k(ha.sls)} A, ${ha.ph === 1 ? 1 : 3}-polig`, ha.zaehler ?? zaehlerZahl(S) ?? 1);
    if (!ha.l || !ha.A) hinweise.push('Die Hauptleitung fehlt, weil Länge oder Querschnitt nicht angegeben ist.');
  } else if (ha) hinweise.push('Hauptleitung und Zählerplatz sind nicht enthalten. Im Bestand bitte selbst ergänzen, was erneuert wird.');
  // Klemmen und Kanäle
  const kabel = kabelPlanen(S, wege, stromkreiseBilden(S), p, r);
  for (const x of klemmenMaterial(kabel.klemmen.filter((s) => S.cables.some((c) => neu.has(c.id) && (c.a === s.id || c.b === s.id)))).values()) dazu(`klemme-${x.n}x${x.A}`, 'Geräte', `Verbindungsklemme, ${x.n} Leiter bis ${k(x.A)} mm²`, x.menge);
  for (const q of S.kanaele ?? []) dazu(`kanal-${q.art}-${q.m.join('x')}${q.trenn ? '-t' : ''}`, 'Leitungen', `${KANALARTEN[q.art]} ${q.m.map(k).join(' × ')} mm innen${q.trenn ? ', mit Trennsteg' : ''}`, Math.ceil(kanalLaenge(S, q) * (q.n ?? 1) - 1e-6), 'm');
  const leuchten = jeIp(geraete.filter((d) => d.t === 'lamp'));
  dazu('leuchte', 'Geräte', 'Leuchtenanschluss', anzahl('lamp') - leuchten.reduce((s, x) => s + x[1], 0));
  for (const [ip, n] of leuchten) dazu(`leuchte-ip${ip}`, 'Geräte', `Leuchtenanschluss, Leuchte mit mindestens IP${ip}`, n);
  dazu('anschlussdose', 'Geräte', 'Anschlussdose für Großgeräte', gross.length - schuko - cee);
  dazu('cee', 'Geräte', 'CEE-Steckdose, mehrphasig', cee);
  for (const d of gross) if (d.motor?.schutz === 'schalter') {
    const I = d.motor.I == null && (d.p == null || d.cos == null || d.motor.eta == null) ? null : strom({ name: '', art: 'big', p: aufnahme(d, r), ph: d.ph, cos: d.cos }, r).toFixed(1).replace('.', ',');
    dazu(`motorschutz-${I ?? 'offen'}`, 'Geräte', I ? `Motorschutzschalter, einzustellen auf ${I} A` : 'Motorschutzschalter, Einstellung offen', 1);
  }

  for (const d of gross) {
    const e = d.energie;
    if (!e) continue;
    const mehr = 1 + S.waste / 100;
    dazu('steuerleitung', 'Leitungen', 'Steuerleitung für steuerbare Verbraucher', Math.ceil((e.steuer ?? 0) * mehr), 'm');
    dazu('klimaleitung', 'Leitungen', 'Verbindungsleitung Klimaanlage', Math.ceil((e.verbindung ?? 0) * mehr), 'm');
    // Hin- und Rückleiter je String
    dazu('pvleitung', 'Leitungen', 'Photovoltaik-Gleichstromleitung, einadrig', Math.ceil(2 * (e.strings ?? 1) * (e.dcl ?? 0) * mehr), 'm');
  }

  for (const x of netzMaterial(S)) dazu(`netz-${x.k}`, 'Netz', x.name, x.menge);
  dazu('netz-dose', 'Netz', 'Gerätedose für Daten, Antenne und Sprechstelle', (S.netz ?? []).filter((n) => istNeu(n) && ['daten', 'lwl', 'telefon', 'tv', 'innenstelle', 'sensor'].includes(n.k)).length);
  const netzM = new Map<string, { f: string; m: number }>();
  for (const l of S.netzleitungen ?? []) if (istNeu(l) && familieVon(S, l) !== 'haupt') { const w = p.netz.wege.get(l.id), f = familieVon(S, l), q = datenkabel(S, l, w?.erd), name = q?.typ ?? FAMILIEN[f].leitung; if (w == null) ohneWeg++; else netzM.set(name, { f, m: (netzM.get(name)?.m ?? 0) + w.l * (q?.n ?? 1) * (1 + S.waste / 100) }); }
  // Ohne nähere Angaben bleibt der Schlüssel der alte, damit eingetragene Preise gelten
  for (const [name, { f, m }] of netzM) dazu(name === FAMILIEN[f as 'daten'].leitung ? `netzleitung-${f}` : `netzleitung-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, 'Netz', name, Math.ceil(m - 1e-6), 'm');

  if (S.devs.some((d) => d.t === 'board')) {
    for (const v of p.verteiler) dazu(`gehaeuse-${v.reihen}`, 'Verteiler', `Verteilergehäuse, ${v.reihen} ${v.reihen === 1 ? 'Reihe' : 'Reihen'} mit je ${r.verteiler.teJeReihe} TE`, v.reihen && neu.has(v.id) ? 1 : 0);
    for (const v of p.verteiler) for (const g of v.gruppen) if (g.fi && (neu.has(v.id) || g.kreise.some((x) => neu.has(x.id)))) dazu(`fi-${g.fi.In}${g.fiArt ? '-' + g.fiArt : ''}${g.fi.selektiv ? '-S' : ''}`, 'Verteiler', `FI-Schutzschalter ${k(g.fi.In)} A, 4-polig${g.fiArt ? ', Typ ' + g.fiArt : ''}${g.fi.selektiv ? ', selektiv (S)' : ''}`, 1);
    for (const q of [...p.kreise].sort((a, b) => teKreis(a) - teKreis(b) || a.In - b.In)) {
      // In einem neuen Verteiler sind auch die Sicherungen neu
      if (!neu.has(q.kreis.wurzel) && !neu.has(q.kreis.verteiler)) continue;
      const pole = teKreis(q);
      if (q.kreis.speist != null) dazu(`vorsicherung-${q.In}`, 'Verteiler', `Vorsicherung für Unterverteiler ${k(q.In)} A, 3-polig`, 1);
      else dazu(`ls-${pole}x${q.In}${q.kennlinie ? '-' + q.kennlinie : ''}`, 'Verteiler', `Leitungsschutzschalter ${k(q.In)} A, ${pole}-polig${q.kennlinie ? ', Kennlinie ' + q.kennlinie : ''}`, 1);
    }
    for (const v of p.verteiler) for (const x of v.relais) if (x.neu || neu.has(v.id)) dazu(x.key + (x.system ? '-' + x.system : ''), 'Verteiler', x.key === 'treppenlicht' ? 'Treppenlicht-Zeitschalter' : x.name, 1);
  }

  const positionen = [...mengen.values()], offen = S.devs.filter((d) => d.t !== 'board' && !ohneNetz(S, d)).length - new Set(p.kreise.flatMap((q) => q.kreis.abschnitte.map((a) => a.nach))).size;
  if (offen) hinweise.push(`${offen} ${offen === 1 ? 'Gerät ist' : 'Geräte sind'} nicht angeschlossen, die Leitung dafür fehlt in der Liste.`);
  if (p.verteiler.some((v) => v.id && !neu.has(v.id) && v.gruppen.some((g) => g.fi && g.kreise.some((x) => neu.has(x.id))))) hinweise.push('Im vorhandenen Verteiler zählt je Gruppe mit neuem Stromkreis ein neuer FI. Bitte streichen, wenn ein vorhandener weiterverwendet wird.');
  if (ohneWeg) hinweise.push(`${ohneWeg} ${ohneWeg === 1 ? 'Leitung hat' : 'Leitungen haben'} keinen Weg und fehlen in der Liste.`);
  return {
    positionen, hinweise, ohnePreis: positionen.filter((x) => x.preis == null).length,
    // Je Position auf Cent runden, damit die Summe zu den gedruckten Beträgen passt
    summe: positionen.reduce((s, x) => s + betrag(x), 0),
  };
}

export const betrag = (x: Position) => Math.round(x.menge * (x.preis ?? 0) * 100 + 1e-6) / 100;
