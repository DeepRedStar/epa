/** Messprotokoll für Datenleitungen: Strecken aus der Portbelegung, Bewertung und Einlesen aus CSV. */
import { mitBestand, ergebnisProjekt } from '../modell/bestand';
import { datenkabel, DOSENKAT, KATEGORIEN, patchfelder, portName, rang } from '../modell/datennetz';
import { kabelnummern } from '../modell/kabel';
import { stromkreiseBilden } from '../modell/leitungswege';
import { alsGeraet, netzgeraet, netzName } from '../modell/netz';
import { DATENMESSUNGEN, type Datengroesse } from '../modell/protokoll';
import { raumVon } from '../modell/raeume';
import type { Faser, Messwerte, Netzleitung, Projekt } from '../modell/typen';
import { csvLesen, messzahl } from './messwerte';
import type { Regeln } from './regeln';
import { passt, zahlText, type Meldung } from './stromkreis';

export interface Strecke {
  /** Leitung und Anschluss, bleibt auch bei anderen Ports gleich */
  k: string;
  /** Wie auf dem Etikett: „D1/2“ */
  nr: string;
  lwl: boolean; faser?: Faser;
  typ: string; von: string; nach: string;
  /** Höchste Länge in m; null ohne Angabe in der Regeldatei */
  laengeMax: number | null;
  /** Dämpfung in dB je km und je Steckverbindung; null ohne Angabe */
  daempfung: { km: number; stecker: number } | null;
}

/** Jede Kupferleitung und jedes Faserpaar einzeln, in der Reihenfolge der Kabelnummern */
export function strecken(S: Projekt, r: Regeln): Strecke[] {
  const E = ergebnisProjekt(S), nummern = kabelnummern(E, stromkreiseBilden(E)), felder = new Map((E.netz ?? []).filter((n) => n.k === 'patch').map((n) => [n.id, patchfelder(E, n)]));
  const ende = (l: Netzleitung, id: number, teil: number, lwl: boolean) => {
    const n = netzgeraet(E, id), f = felder.get(id), raum = n && raumVon(E, alsGeraet(n))?.name, name = (n ? netzName(n) : 'unbekannt') + (raum ? ` (${raum})` : '');
    if (!f) return n?.k === 'daten' || lwl ? `${name}, ${lwl ? 'Faserpaar' : 'Anschluss'} ${teil}` : name;
    const p = f[lwl ? 'lwl' : 'kupfer'].find((x) => x.leitung === l.id && x.teil === teil)!;
    return `${name}, ${lwl ? 'Glasfaser' : 'Port'} ${lwl ? portName(p.nr, f.panelLwl, f.felderLwl) : portName(p.nr, f.panel, f.felder)}`;
  };
  return (E.netzleitungen ?? []).flatMap((l) => {
    const k = datenkabel(E, l);
    if (!k) return [];
    const anzahl = k.lwl ? Math.max(1, Math.ceil((k.fasern ?? 2) / 2)) : k.n, [a, b] = felder.has(l.b) && !felder.has(l.a) ? [l.b, l.a] : [l.a, l.b], km = k.faser && r.netz?.lwlDaempfung?.[k.faser], stecker = r.netz?.steckerDaempfung;
    return Array.from({ length: anzahl }, (_, i): Strecke => ({
      k: `${l.id}_${i + 1}`, nr: (nummern.get(l.id) ?? '') + (anzahl > 1 ? `/${i + 1}` : ''), lwl: k.lwl, ...(k.faser ? { faser: k.faser } : {}), typ: k.typ, von: ende(l, a, i + 1, k.lwl), nach: ende(l, b, i + 1, k.lwl),
      laengeMax: (k.lwl ? k.faser && r.netz?.lwlLaenge?.[k.faser] : k.kat === '8' ? r.netz?.cat8Laenge : r.netz?.datenLaenge) ?? null, daempfung: k.lwl && km != null && stecker != null ? { km, stecker } : null,
    }));
  }).sort((x, y) => x.nr.localeCompare(y.nr, 'de', { numeric: true }));
}

/** Vorschlag für den Umfang: bei Umbauten nur, was neu ist oder ersetzt wird */
export function streckenVorschlag(S: Projekt, r: Regeln): string[] {
  const alle = strecken(S, r);
  if (!mitBestand(S)) return alle.map((x) => x.k);
  const E = ergebnisProjekt(S), neu = (s?: string) => !s || s === 'aendern', leitung = new Map((E.netzleitungen ?? []).map((l) => [l.id, l]));
  return alle.filter((x) => { const l = leitung.get(parseInt(x.k))!; return neu(l.status) || [l.a, l.b].some((id) => neu(netzgeraet(E, id)?.status)); }).map((x) => x.k);
}
/** Woran die Kupferstrecken gemessen werden: das schwächste Teil aus Leitung und Dosen */
export function zielKategorie(S: Projekt): string {
  const P = S.netzkabel;
  if (!P) return '';
  const kat = [...(S.netzleitungen ?? []).flatMap((l) => { const k = datenkabel(S, l); return k?.kat ? [k.kat] : []; }), P.dose].sort((a, b) => rang(a) - rang(b))[0];
  return DOSENKAT.includes(kat) ? KATEGORIEN[kat] : '';
}

/** Was mindestens einzutragen ist; die Reserve zeigt nicht jedes Messgerät */
export const datenfelder = (x: Strecke): Datengroesse[] => (x.lwl ? ['laenge', 'daempfung1', 'daempfung2'] : ['laenge', 'reserve']);
export function streckeFehlt(x: Strecke, m?: Messwerte): string[] {
  return [...datenfelder(x).filter((g) => g !== 'reserve' && m?.werte[g] == null).map((g) => DATENMESSUNGEN[g].name), ...(m?.verdrahtung ? [] : [x.lwl ? 'Zuordnung der Fasern' : 'Verdrahtung']), ...(x.lwl || m?.geraet ? [] : ['Ergebnis des Messgeräts'])];
}
const z = (v: number) => zahlText(v, 2).replace(/,?0+$/, '') || '0';
/** Höchste Dämpfung für die gemessene Länge mit einer Steckverbindung an jedem Ende */
export const daempfungMax = (x: Strecke, laenge?: number) => (x.daempfung && laenge != null ? (x.daempfung.km * laenge) / 1000 + 2 * x.daempfung.stecker : null);
/** Vergleich mit den Sollwerten. Das Urteil fällt immer die prüfende Person. */
export function streckeBewerten(x: Strecke, m?: Messwerte): Meldung[] {
  const w = m?.werte ?? {}, l: Meldung[] = [], schlecht = (text: string) => void l.push({ stufe: 'unzulaessig', text }), pruefen = (text: string) => void l.push({ stufe: 'pruefen', text });
  if (w.laenge != null) { if (x.laengeMax == null) pruefen('Die Regeldatei nennt keine höchste Länge.'); else if (!passt(w.laenge, x.laengeMax)) schlecht(`Länge ${z(w.laenge)} m, erwartet höchstens ${z(x.laengeMax)} m`); }
  if (m?.verdrahtung === 'fehler') schlecht(x.lwl ? 'Fasern vertauscht oder unterbrochen' : 'Verdrahtung fehlerhaft');
  if (!x.lwl) {
    if (m?.geraet === 'mangel') schlecht('Das Messgerät meldet „nicht bestanden“');
    if (m?.geraet === 'ohne') pruefen('Nur die Verdrahtung ist geprüft, die Kategorie ist damit nicht nachgewiesen');
    if (w.reserve < 0) schlecht(`Reserve ${z(w.reserve)} dB, der Grenzwert des Messgeräts ist überschritten`);
    return l;
  }
  const max = daempfungMax(x, w.laenge);
  if (max == null && w.laenge != null && (w.daempfung1 != null || w.daempfung2 != null)) pruefen('Die Regeldatei nennt keine Dämpfung für diese Faser.');
  if (max != null) for (const g of ['daempfung1', 'daempfung2'] as const) if (w[g] != null && !passt(w[g], max)) schlecht(`${DATENMESSUNGEN[g].name} ${z(w[g])} dB, erwartet höchstens ${z(max)} dB`);
  return l;
}

type Ziel = Datengroesse | 'verdrahtung' | 'geraet';
export const ZIELE: Record<Ziel, string> = { ...(Object.fromEntries(Object.entries(DATENMESSUNGEN).map(([k, v]) => [k, v.name])) as Record<Datengroesse, string>), verdrahtung: 'Verdrahtung', geraet: 'Ergebnis des Messgeräts' };
export interface DatenEinlesen { spalten: { name: string; ziel: Ziel }[]; werte: Map<string, Messwerte>; hinweise: string[] }

const KENNUNG = /kabel|cable|strecke|\blink\b|label|bezeichnung|\bid\b/i;
/** Grenzwerte und die Dämpfungen der Kupfermessung sind keine Werte für das Protokoll */
const KEINE = /grenz|limit|soll|budget|return|r[uü]ckfluss|insertion|einf[uü]ge/i;
function zielVon(t: string): Ziel | undefined {
  if (/reserve|headroom|margin/i.test(t)) return 'reserve';
  if (KEINE.test(t)) return undefined;
  if (/l[aä]nge|length/i.test(t)) return 'laenge';
  if (/d[aä]mpfung|loss|attenuation/i.test(t)) return /(2|\bB)\b/.test(t.replace(/[([].*$/, '')) ? 'daempfung2' : 'daempfung1';
  if (/wire\s*map|verdrahtung|polarit/i.test(t)) return 'verdrahtung';
  return /ergebnis|result|status|pass|gesamt/i.test(t) ? 'geraet' : undefined;
}
const urteil = (t: string) => (/fail|nicht|fehler|n\.?\s?i\.?\s?o|mangel/i.test(t) ? false : /pass|bestanden|\bok\b|\bi\.?\s?o\b|gut/i.test(t) ? true : null);
const kennung = (t: string) => t.toUpperCase().replace(/\s/g, '').replace(/[-._]/g, '/');

/** Zuordnung über die Nummer auf dem Etikett, zum Beispiel „D1/2“ */
export function datenwerteLesen(text: string, liste: Strecke[]): DatenEinlesen {
  const zeilen = csvLesen(text), hinweise: string[] = [], werte: DatenEinlesen['werte'] = new Map();
  const k = zeilen.findIndex((q) => q.some((t) => KENNUNG.test(t)) && q.some((t) => !KENNUNG.test(t) && zielVon(t)));
  if (k < 0) throw Error('In der Datei fehlt eine Zeile mit Überschriften für Kabelnummer und Messwerte.');
  const kopf = zeilen[k], id = kopf.findIndex((t) => KENNUNG.test(t)), belegt = new Set<Ziel>(), ohneEinheit = new Set<number>();
  const spalten = kopf.map((t, i) => {
    const g = i === id ? undefined : zielVon(t);
    // Von mehreren Reserven zählt die kleinste, alles andere darf nur einmal vorkommen
    if (g && g !== 'reserve' && belegt.has(g)) { hinweise.push(`Spalte „${t}“ ist doppelt und bleibt unbeachtet.`); return undefined; }
    if (g) belegt.add(g);
    return g;
  });
  const nach = new Map(liste.flatMap((x) => [[kennung(x.nr), x] as const, ...(x.nr.includes('/') ? [] : [[kennung(x.nr) + '/1', x] as const])]));
  for (const q of zeilen.slice(k + 1)) {
    const x = nach.get(kennung(q[id] ?? ''));
    if (!x) { if (q[id]) hinweise.push(`„${q[id]}“ passt zu keiner Strecke im Plan.`); continue; }
    const m: Messwerte = werte.get(x.k) ?? { werte: {} };
    spalten.forEach((g, i) => {
      const t = q[i];
      if (!g || !t || (x.lwl ? g === 'reserve' || g === 'geraet' : g.startsWith('daempfung'))) return;
      if (g === 'verdrahtung' || g === 'geraet') {
        const gut = urteil(t);
        if (gut == null) return void hinweise.push(`${x.nr}, „${kopf[i]}“: „${t}“ ist kein erkennbares Ergebnis.`);
        if (gut && t.includes('*')) hinweise.push(`${x.nr}: „${t}“ liegt innerhalb der Messunsicherheit.`);
        if (g === 'verdrahtung') m.verdrahtung = gut && m.verdrahtung !== 'fehler' ? 'ok' : 'fehler';
        else m.geraet = gut && m.geraet !== 'mangel' ? 'ok' : 'mangel';
        return;
      }
      const minus = g === 'reserve' && /^\s*[-−]/.test(t), v = messzahl(minus ? t.replace(/^\s*[-−]\s*/, '') : t);
      if (v == null) return void hinweise.push(`${x.nr}, „${kopf[i]}“: „${t}“ ist keine Zahl.`);
      const einheit = (s: string) => (g === 'laenge' ? (/\b(ft|feet)\b/i.test(s) ? 0.3048 : /(^|[^a-z])m\b|\d\s*m\b/i.test(s) ? 1 : undefined) : /dB/i.test(s) ? 1 : undefined), f = einheit(t) ?? einheit(kopf[i]);
      if (f == null) ohneEinheit.add(i);
      const n = (Math.round(v * (f ?? 1) * 1000) / 1000) * (minus ? -1 : 1);
      // Bei mehreren Messungen je Strecke zählt der ungünstigste Wert
      m.werte[g] = m.werte[g] == null ? n : g === 'reserve' ? Math.min(m.werte[g], n) : Math.max(m.werte[g], n);
    });
    if (Object.keys(m.werte).length || m.verdrahtung || m.geraet) werte.set(x.k, m);
  }
  for (const i of ohneEinheit) hinweise.push(`Spalte „${kopf[i]}“ hat keine Einheit, angenommen ist ${DATENMESSUNGEN[spalten[i] as Datengroesse].einheit}.`);
  if (!werte.size) throw Error('Kein Messwert passt zu einer Datenleitung im Plan. Verglichen wird die Nummer auf dem Etikett, zum Beispiel D1/2.');
  return { spalten: spalten.flatMap((g, i) => (g ? [{ name: kopf[i], ziel: g }] : [])), werte, hinweise };
}
