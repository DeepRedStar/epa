/**
 * Verteiler: Stromkreise auf FI-Schutzschalter und Außenleiter verteilen
 * (Automatik) und eine Belegung prüfen. Reine Funktionen ohne Oberfläche.
 */
import type { Aussenleiter, Belegung, FiArt, FiGruppe, Kennlinie } from '../modell/typen';
import { hoechsteFiArt } from '../modell/grossgeraete';
import type { KreisPruefung } from './pruefung';
import type { Regeln } from './regeln';
import type { Relais } from './schaltungen';
import { schlimmste, type Meldung, type Stufe } from './stromkreis';

/** Aufschrift einer Sicherung, die Kennlinie nur wenn sie feststeht */
export const aufschrift = (k: { In: number; kennlinie?: Kennlinie }) => `${k.kennlinie ?? ''}${String(k.In).replace('.', ',')}${k.kennlinie ? '' : ' A'}`;
/** Platzbedarf in Teilungseinheiten */
export const TE_FI = 4;
export const teKreis = (k: { dreiphasig: boolean; zweiphasig?: true }) => (k.dreiphasig ? 3 : k.zweiphasig ? 2 : 1);
/** Belegte Außenleiter; zweiphasig zählt der eingetragene und der nächste */
export const aussenleiter = (k: { dreiphasig: boolean; zweiphasig?: true }, L: Aussenleiter = 1): Aussenleiter[] => (k.dreiphasig ? [1, 2, 3] : k.zweiphasig ? ([L, ((L % 3) + 1) as Aussenleiter].sort() as Aussenleiter[]) : [L]);
export const leiterText = (k: Parameters<typeof aussenleiter>[0], L?: Aussenleiter, trenner = ', ') => aussenleiter(k, L).map((x) => 'L' + x).join(trenner);

export interface VKreis {
  /** ID der ersten Leitung */
  id: number;
  nr: number;
  Ib: number;
  /** Nennstrom des Leitungsschutzschalters */
  In: number;
  dreiphasig: boolean;
  zweiphasig?: true;
  arten: ('socket' | 'lamp' | 'big')[];
  /** Zuleitung zu einem Unterverteiler */
  zuleitung?: boolean;
  /** Strom je Außenleiter, wenn ungleich */
  strom?: Leiterstroeme;
  kennlinie?: Kennlinie;
  fiArt?: FiArt;
  /** Räume, die der Stromkreis versorgt */
  raeume?: number[];
  /** Nur Zuleitungen: Im Unterverteiler sitzen weitere FI */
  fiDahinter?: true;
  /** Liefert Strom: nur Erzeuger, oder Speicher, der auch lädt */
  quelle?: 'nur' | 'auch';
  /** Nur Zuleitungen: Einspeisung aus dem Unterverteiler je Außenleiter */
  zurueck?: Leiterstroeme;
}

type Leiterstroeme = [number, number, number];

export interface GruppenErgebnis {
  /** null: Stromkreise ohne FI */
  fi: FiGruppe | null;
  /** FI-Typ, den die Geräte dahinter verlangen; ohne Angabe undefiniert */
  fiArt?: FiArt;
  kreise: VKreis[];
  strom: Leiterstroeme;
  stufe: Stufe;
  meldungen: Meldung[];
}

export interface VerteilerErgebnis {
  automatisch: boolean;
  gruppen: GruppenErgebnis[];
  leiter: Belegung['leiter'];
  strom: Leiterstroeme;
  /** Weitere Einbaugeräte, die Schaltungen brauchen */
  relais: Relais[];
  te: number;
  reihen: number;
  reihenNoetig: number;
  /** Meldungen zum ganzen Verteiler, ohne die der Gruppen */
  meldungen: Meldung[];
  stufe: Stufe;
}

const z = (v: number) => v.toFixed(1).replace('.', ',');

export const vKreise = (kreise: KreisPruefung[]): VKreis[] => kreise.map((k) => ({
  id: k.kreis.wurzel, nr: k.kreis.nr, Ib: k.Ib, In: k.In, dreiphasig: k.dreiphasig, ...(k.zweiphasig ? { zweiphasig: true as const } : {}), arten: k.arten, ...(k.kennlinie ? { kennlinie: k.kennlinie } : {}), ...(k.fiArt ? { fiArt: k.fiArt } : {}),
  ...(k.strom ? { zuleitung: true, strom: k.strom } : {}), ...(k.quelle ? { quelle: k.quelle } : {}), ...(k.zurueck ? { zurueck: k.zurueck } : {}), ...(k.raeume ? { raeume: k.raeume } : {}), ...(k.fiDahinter ? { fiDahinter: k.fiDahinter } : {}),
}));

function stroeme(kreise: VKreis[], leiter: Belegung['leiter']): Leiterstroeme {
  // Bezug und Einspeisung heben sich höchstens auf: Es zählt der größere Wert
  const s: Leiterstroeme = [0, 0, 0], q: Leiterstroeme = [0, 0, 0];
  for (const k of kreise) for (const i of aussenleiter(k, leiter[k.id]).map((x) => x - 1)) {
    if (k.quelle !== 'nur') s[i] += k.strom?.[i] ?? k.Ib;
    if (k.quelle) q[i] += k.Ib;
    if (k.zurueck) q[i] += k.zurueck[i];
  }
  return s.map((x, i) => Math.max(x, q[i])) as Leiterstroeme;
}

/** Verteilt einphasige Stromkreise, die größten zuerst, jeweils auf den schwächsten Außenleiter. */
function leiterVerteilen(kreise: VKreis[], fest: Belegung['leiter'] = {}, einphasig = false): Belegung['leiter'] {
  // Ein einphasiger Anschluss hat nur einen Außenleiter
  if (einphasig) return Object.fromEntries(kreise.filter((k) => !k.dreiphasig).map((k) => [k.id, 1 as const]));
  const leiter: Belegung['leiter'] = {};
  for (const k of kreise) if (!k.dreiphasig && fest[k.id]) leiter[k.id] = fest[k.id];
  const s = stroeme(kreise.filter((k) => k.dreiphasig || leiter[k.id]), leiter);
  for (const k of kreise.filter((x) => !x.dreiphasig && !leiter[x.id]).sort((a, b) => b.Ib - a.Ib || a.nr - b.nr)) {
    const moeglich = ([1, 2, 3] as const).map((L) => ({ L, max: Math.max(...aussenleiter(k, L).map((x) => s[x - 1])) })), { L } = moeglich.sort((x, y) => x.max - y.max || x.L - y.L)[0];
    leiter[k.id] = L;
    for (const x of aussenleiter(k, L)) s[x - 1] += k.Ib;
  }
  return leiter;
}

/**
 * Automatik: so wenige FI wie die Regeln erlauben. Beleuchtung wird reihum
 * verteilt, damit beim Auslösen eines FI nicht überall das Licht ausgeht.
 * Steckdosen kommen möglichst an einen anderen FI als das Licht ihres Raums.
 * Mit `anzahl` gilt genau diese Zahl von FI, auch wenn sie nicht reicht.
 * Zuleitungen bleiben ohne FI, die sitzen im Unterverteiler.
 */
export function automatischVerteilen(alle: VKreis[], r: Regeln, einphasig = false, anzahl?: number): Belegung {
  const v = r.verteiler, leiter = leiterVerteilen(alle, {}, einphasig), kreise = alle.filter((k) => !k.zuleitung);
  if (!kreise.length) return { fis: [], leiter };
  const groesster = v.fiNennstroeme[v.fiNennstroeme.length - 1];
  const start = anzahl ?? Math.max(kreise.length > 1 ? v.mindestAnzahlFi : 1, Math.ceil(kreise.length / v.maxKreiseJeFi));
  for (let n = Math.min(start, kreise.length); ; n++) {
    const gruppen: VKreis[][] = Array.from({ length: n }, () => []);
    const licht = kreise.filter((k) => k.arten.includes('lamp')), rest = kreise.filter((k) => !k.arten.includes('lamp'));
    licht.forEach((k, i) => gruppen[i % n].push(k));
    const mitLicht = (g: VKreis[], k: VKreis) => k.arten.includes('socket') && g.some((x) => x.arten.includes('lamp') && x.raeume?.some((id) => k.raeume?.includes(id)));
    const stoert = (g: VKreis[], k: VKreis) => +(g.length >= v.maxKreiseJeFi || last([...g, k]) > groesster) * 2 + +mitLicht(g, k);
    const last = (g: VKreis[]) => Math.max(...stroeme(g, leiter));
    for (const k of rest.sort((a, b) => b.Ib - a.Ib || a.nr - b.nr)) {
      gruppen.slice().sort((a, b) => stoert(a, k) - stoert(b, k) || a.length - b.length || last(a) - last(b))[0].push(k);
    }
    if (anzahl == null && n < kreise.length && gruppen.some((g) => last(g) > groesster)) continue;
    return {
      // Negative IDs: nur berechnet, noch nicht im Projekt gespeichert
      fis: gruppen.map((g, i) => ({
        id: -1 - i,
        In: v.fiNennstroeme.find((x) => x >= Math.max(v.fiMindestNennstrom, last(g))) ?? groesster,
        kreise: g.sort((a, b) => a.nr - b.nr).map((k) => k.id),
      })),
      leiter,
    };
  }
}

/** Einbauplätze der Reihe nach; kein Gerät ragt über das Reihenende */
export function platzieren(breiten: number[], teJeReihe: number) {
  let reihe = 0, te = 0;
  return breiten.map((b) => {
    if (te + b > teJeReihe) { reihe++; te = 0; }
    const platz = { reihe, te };
    te += b;
    return platz;
  });
}
export const reihenZaehlen = (breiten: number[], teJeReihe: number) => (platzieren(breiten, teJeReihe).at(-1)?.reihe ?? -1) + 1;

export function verteilerPruefen(kreise: VKreis[], belegung: Belegung | undefined, reihen: number | undefined, r: Regeln, relais: Relais[] = [], einphasig = false, fiAnzahl?: number): VerteilerErgebnis {
  const v = r.verteiler, b = belegung ?? automatischVerteilen(kreise, r, einphasig, fiAnzahl);
  const leiter = leiterVerteilen(kreise, b.leiter, einphasig), offen = new Map(kreise.map((k) => [k.id, k]));
  const gruppe = (fi: FiGruppe | null, ks: VKreis[]): GruppenErgebnis => {
    const meldungen: Meldung[] = [], strom = stroeme(ks, leiter), max = Math.max(...strom);
    if (fi) {
      if (!ks.length) meldungen.push({ stufe: 'pruefen', text: 'An diesem FI hängt kein Stromkreis.' });
      else if (max > fi.In + 1e-9) meldungen.push({ stufe: 'unzulaessig', text: `Bis zu ${z(max)} A auf einem Außenleiter, der FI verträgt ${fi.In} A.` });
      else meldungen.push({ stufe: 'ok', text: `Höchstens ${z(max)} A von ${fi.In} A` });
      if (ks.length > v.maxKreiseJeFi) meldungen.push({ stufe: 'unzulaessig', text: `${ks.length} Stromkreise, erlaubt sind ${v.maxKreiseJeFi}.` });
      for (const k of ks) {
        if (k.zuleitung) meldungen.push({ stufe: 'pruefen', text: `Zuleitung ${k.nr + 1} hängt an einem FI: Löst er aus, fällt der ganze Unterverteiler aus.` });
        if (k.fiDahinter) meldungen.push(fi.selektiv ? { stufe: 'ok', text: `FI hintereinander: Dieser löst verzögert aus (Typ S), zuerst der FI im Unterverteiler an Zuleitung ${k.nr + 1}.` }
          : { stufe: 'pruefen', text: `FI hintereinander: Vor Zuleitung ${k.nr + 1} gehört ein selektiver FI (Typ S), sonst kann dieser zugleich mit dem im Unterverteiler auslösen.` });
        if (fi.selektiv && k.arten.some((a) => v.fiPflicht[a])) meldungen.push({ stufe: 'unzulaessig', text: `Stromkreis ${k.nr + 1} braucht einen FI ohne Verzögerung, Typ S genügt hier nicht.` });
      }
    } else {
      for (const k of ks) {
        meldungen.push(k.arten.some((a) => v.fiPflicht[a])
          ? { stufe: 'unzulaessig', text: `Stromkreis ${k.nr + 1} braucht einen FI.` }
          : { stufe: 'ok', text: k.zuleitung ? `Zuleitung ${k.nr + 1}: Die FI sitzen im Unterverteiler.` : `Stromkreis ${k.nr + 1} darf ohne FI bleiben.` });
      }
    }
    const fiArt = fi ? hoechsteFiArt(ks.map((k) => k.fiArt)) : undefined, wegen = ks.filter((k) => k.fiArt === fiArt).map((k) => k.nr + 1);
    if (fiArt) meldungen.push({ stufe: 'ok', text: `FI Typ ${fiArt} nötig wegen ${wegen.length > 1 ? 'der Stromkreise' : 'Stromkreis'} ${wegen.join(', ')}` });
    return { fi, ...(fiArt ? { fiArt } : {}), kreise: ks, strom, meldungen, stufe: schlimmste(meldungen.map((m) => m.stufe)) };
  };
  const gruppen = b.fis.map((fi) => gruppe(fi, fi.kreise.flatMap((id) => {
    const k = offen.get(id);
    offen.delete(id);
    return k ? [k] : [];
  })));
  if (offen.size) gruppen.push(gruppe(null, [...offen.values()]));

  const meldungen: Meldung[] = [], strom = stroeme(kreise, leiter), unterschied = Math.max(...strom) - Math.min(...strom);
  const mitKreis = gruppen.filter((g) => g.fi && g.kreise.length).length;
  if (kreise.filter((k) => !k.zuleitung).length > 1 && mitKreis < v.mindestAnzahlFi) {
    meldungen.push({ stufe: 'pruefen', text: `Nur ${mitKreis} FI in Benutzung, vorgesehen sind mindestens ${v.mindestAnzahlFi}. Löst er aus, fällt zu viel auf einmal aus.` });
  }
  if (!einphasig && unterschied > v.maxUnterschiedAussenleiter) {
    meldungen.push({ stufe: 'pruefen', text: `Außenleiter ungleich belastet: ${z(unterschied)} A Unterschied.` });
  }
  const breiten = [...gruppen.flatMap((g) => [...(g.fi ? [TE_FI] : []), ...g.kreise.map(teKreis)]), ...relais.map((x) => x.te)], te = breiten.reduce((a, x) => a + x, 0);
  const belegt = reihenZaehlen(breiten, v.teJeReihe), mitReserve = Math.ceil((te * (1 + v.reserveProzent / 100)) / v.teJeReihe - 1e-9);
  const reihenNoetig = Math.max(belegt, mitReserve), n = reihen ?? reihenNoetig;
  if (n < belegt) meldungen.push({ stufe: 'unzulaessig', text: `Der Verteiler ist zu klein: ${belegt} Reihen nötig, ${n} vorhanden.` });
  else if (n < reihenNoetig) meldungen.push({ stufe: 'pruefen', text: `Weniger als ${v.reserveProzent} % Platzreserve.` });
  return {
    automatisch: !belegung, gruppen, leiter, strom, relais, te, reihen: n, reihenNoetig, meldungen,
    stufe: schlimmste([...meldungen, ...gruppen].map((m) => m.stufe)),
  };
}

/** Verschiebt einen Stromkreis; ziel null nimmt ihn vom FI, vor bestimmt die Stelle. */
export function kreisVerschieben(b: Belegung, id: number, ziel: number | null, vor: number | null = null) {
  if (id === vor) return;
  for (const f of b.fis) f.kreise = f.kreise.filter((k) => k !== id);
  const fi = b.fis.find((f) => f.id === ziel);
  if (!fi) return;
  const i = vor == null ? -1 : fi.kreise.indexOf(vor);
  fi.kreise.splice(i < 0 ? fi.kreise.length : i, 0, id);
}
