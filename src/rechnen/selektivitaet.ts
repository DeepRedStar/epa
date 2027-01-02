/** Die Kette der Schutzgeräte vom Hausanschluss bis zum Stromkreis. Vereinfacht nur über Nennströme und Bauart der FI. */
import type { Kennlinie, Projekt, Reihe } from '../modell/typen';
import { artikel, grenzeSuchen, type Katalog } from '../modell/katalog';
import type { Materialliste } from './material';
import { selektiv } from './anschluss';
import type { Pruefung } from './pruefung';
import type { Regeln } from './regeln';
import { zahlText, type Meldung } from './stromkreis';

export const SELEKTIV_HINWEIS = 'Verglichen werden nur die Nennströme. Zwei Leitungsschutzschalter hintereinander können bei einem Kurzschluss trotzdem beide auslösen, das zeigt erst die Selektivitätstabelle des Herstellers.';

/** Geräte der gewählten Baureihen nach den Tabellen der Hersteller. Am Hauptverteiler ist der Kurzschlussstrom am größten, mit ihm wird überall verglichen. */
export function nachTabelle(S: Projekt, p: Pruefung, K: Katalog): Meldung[] {
  const w = S.produkte ?? {}, a = S.anschluss, Ik = p.anschluss?.Ik ?? a?.Ik, ok: string[] = [], l: Meldung[] = [], A = (v: number) => zahlText(v, 0) + ' A', kA = (v: number) => zahlText(v, 2) + ' kA';
  const paar = (von: string, v: Reihe | undefined, InV: number | null | undefined, zu: string, h: Reihe | undefined, InH: number, k?: Kennlinie, angenommen = false) => {
    if (!v || !h || InV == null) return;
    const g = grenzeSuchen(K, v, InV, h, InH, k), t = `${von} ${A(InV)} vor ${zu} ${k ?? ''}${k ? zahlText(InH, 0) : A(InH)}${angenommen ? ' (Kennlinie angenommen)' : ''}`;
    if (!g) l.push({ stufe: 'pruefen', text: `${t}: Im Produktlager fehlt die Tabelle für ${v.h} ${v.r} vor ${h.h} ${h.r}${k ? ', Kennlinie ' + k : ''}.` });
    else if (g.kA == null) l.push({ stufe: 'pruefen', text: `${t}: Die Tabelle des Herstellers nennt für diese Nennströme keinen Wert, also keine Selektivität annehmen.` });
    else if (g.kA === 'T') ok.push(`${t}: selektiv bis zum Schaltvermögen des hinteren Geräts`);
    else if (!g.kA) l.push({ stufe: 'pruefen', text: `${t}: nicht selektiv.` });
    else if (Ik == null) l.push({ stufe: 'pruefen', text: `${t}: selektiv bis ${kA(g.kA)}. Ob das reicht, zeigt erst der höchste Kurzschlussstrom am Hausanschluss.` });
    else if (Ik <= g.kA) ok.push(`${t}: selektiv bis ${kA(g.kA)}, möglich sind höchstens ${kA(Ik)}`);
    else l.push({ stufe: 'pruefen', text: `${t}: selektiv nur bis ${kA(g.kA)}, am Hauptverteiler sind bis ${kA(Ik)} möglich.` });
  };
  const kreise = (id?: number) => [...new Map(p.kreise.filter((k) => k.kreis.verteiler === id && k.kreis.speist == null).map((k) => [`${k.In}${k.kennlinie ?? ''}`, k])).values()].sort((x, y) => x.In - y.In);
  const hinter = (von: string, v: Reihe | undefined, In: number | null | undefined, id?: number, ort = 'Automat') => { for (const k of kreise(id)) paar(von, v, In, ort, w.ls, k.In, k.kennlinie ?? 'B', !k.kennlinie); };
  if (a?.sls != null) {
    paar('Hausanschluss', w.hak, a.In, 'Schutz vor dem Zähler', w.sls, a.sls);
    hinter('Schutz vor dem Zähler', w.sls, a.sls, p.verteiler[0]?.id);
  } else hinter('Hausanschluss', w.hak, a?.In, p.verteiler[0]?.id);
  for (const v of p.verteiler.slice(1)) hinter(`${v.name}: Vorsicherung`, w.vor, p.kreise[v.zuleitung!]?.In, v.id);
  return [...l, ...ok.map((text): Meldung => ({ stufe: 'ok', text }))];
}

/** Trägt die Artikelnummer der gewählten Baureihe in die Materialliste ein */
export function mitArtikeln(m: Materialliste, S: Projekt, K: Katalog): Materialliste {
  const ls = S.produkte?.ls;
  if (!ls || K.beispiel) return m;
  return { ...m, positionen: m.positionen.map((x) => {
    const q = /^ls-(\d)x(\d+)(?:-([BCD]))?$/.exec(x.key), p = q && artikel(K, ls, +q[2], (q[3] ?? 'B') as Kennlinie, +q[1]);
    return p ? { ...x, name: `${x.name}, ${p.h} ${p.nr}`, hersteller: p.h, nr: p.nr } : x;
  }) };
}

export function selektivitaet(S: Projekt, p: Pruefung, r: Regeln): Meldung[] {
  const l: Meldung[] = [], melde = (stufe: Meldung['stufe'], text: string) => void l.push({ stufe, text }), A = (v: number) => zahlText(v, 0) + ' A';
  if (r.kurzschluss?.selektivFaktor == null) { melde('pruefen', 'Die Regeldatei enthält keinen Wert für die Selektivität.'); return l; }
  const a = S.anschluss, haupt = p.verteiler[0], groesste = (id?: number) => Math.max(0, ...p.kreise.filter((k) => k.kreis.verteiler === id).map((k) => k.In)), oben = groesste(haupt?.id);
  if (a?.In == null) melde('pruefen', 'Hausanschluss: Die Sicherung im Hausanschlusskasten ist nicht eingetragen.');
  if (a?.sls == null) melde('pruefen', 'Zählerplatz: Der Schutz vor dem Zähler ist nicht eingetragen.');
  if (a?.In != null && a.sls != null) selektiv('Sicherung im Hausanschlusskasten', a.In, 'Schutz vor dem Zähler', a.sls, r, melde);
  const vor = a?.sls ?? a?.In;
  if (oben && vor != null) selektiv(a?.sls != null ? 'Schutz vor dem Zähler' : 'Sicherung im Hausanschlusskasten', vor, 'größte Sicherung im Hauptverteiler', oben, r, melde);
  for (const v of p.verteiler.slice(1)) {
    const zu = p.kreise[v.zuleitung!], unten = groesste(v.id);
    if (!zu || !unten) continue;
    if (zu.In > unten) selektiv(`${v.name}: Vorsicherung`, zu.In, 'größte Sicherung dahinter', unten, r, melde);
    else melde('pruefen', `${v.name}: Die Vorsicherung mit ${A(zu.In)} ist nicht größer als die größte Sicherung dahinter mit ${A(unten)}.`);
    const fi = haupt.gruppen.find((g) => g.fi && g.kreise.some((k) => k.id === zu.kreis.wurzel))?.fi;
    if (fi && v.gruppen.some((g) => g.fi)) melde(fi.selektiv ? 'ok' : 'pruefen', fi.selektiv ? `${v.name}: Der FI davor ist selektiv (Typ S).` : `${v.name}: Der FI davor ist nicht selektiv, er kann zugleich mit dem FI dahinter auslösen. Vorgesehen ist Typ S.`);
  }
  return l;
}
