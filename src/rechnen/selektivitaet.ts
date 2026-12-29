/** Die Kette der Schutzgeräte vom Hausanschluss bis zum Stromkreis. Vereinfacht nur über Nennströme und Bauart der FI. */
import type { Projekt } from '../modell/typen';
import { selektiv } from './anschluss';
import type { Pruefung } from './pruefung';
import type { Regeln } from './regeln';
import { zahlText, type Meldung } from './stromkreis';

export const SELEKTIV_HINWEIS = 'Verglichen werden nur die Nennströme. Zwei Leitungsschutzschalter hintereinander können bei einem Kurzschluss trotzdem beide auslösen, das zeigt erst die Selektivitätstabelle des Herstellers.';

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
