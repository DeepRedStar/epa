/** Vorrangschaltung: Ein großes Gerät wird abgeschaltet, solange ein anderes läuft. Beide zählen dann nie zusammen. */
import { istGesteuert } from '../modell/energie';
import { istNeu } from '../modell/bestand';
import { geraet, geraetName } from '../modell/projekt';
import type { Stromkreise } from '../modell/leitungswege';
import type { Projekt, WandGeraet } from '../modell/typen';
import type { Regeln } from './regeln';
import type { Relais } from './schaltungen';
import type { Meldung } from './stromkreis';

export interface Vorrangpaar { nach: WandGeraet; vor: WandGeraet }
export const vorrangPaare = (S: Projekt): Vorrangpaar[] => S.devs.flatMap((d) => {
  const v = d.t === 'big' && d.vorrang != null ? geraet(S, d.vorrang) : undefined;
  return d.t === 'big' && v?.t === 'big' && v !== d ? [{ nach: d, vor: v }] : [];
});
/** Nur wenn beide allein an eigenen Stromkreisen desselben Verteilers hängen, trennt das Schaltgerät sicher */
export function vorrangMoeglich(S: Projekt, p: Vorrangpaar, kreise: Stromkreise): string | null {
  const a = kreise.vonGeraet.get(p.nach.id), b = kreise.vonGeraet.get(p.vor.id);
  if (istGesteuert(p.nach) || istGesteuert(p.vor)) return 'Geräte im Lastmanagement brauchen keine Vorrangschaltung.';
  if (p.vor.vorrang != null) return `„${geraetName(p.vor)}“ wird selbst abgeschaltet und kann keinen Vorrang geben.`;
  if (a == null || b == null) return 'Beide Geräte müssen angeschlossen sein.';
  if (a === b || kreise.liste[a].abschnitte.filter((x) => geraet(S, x.nach)?.t !== 'dose').length > 1) return `„${geraetName(p.nach)}“ braucht dafür einen eigenen Stromkreis.`;
  if (kreise.liste[a].verteiler !== kreise.liste[b].verteiler) return 'Beide Geräte müssen am selben Verteiler hängen.';
  return null;
}
export const vorrangHinweise = (S: Projekt, kreise: Stromkreise): Map<number, Meldung[]> => new Map(vorrangPaare(S).map((p) => {
  const grund = vorrangMoeglich(S, p, kreise);
  return [p.nach.id, [grund ? { stufe: 'pruefen', text: `Vorrangschaltung nicht eingerechnet: ${grund}` } : { stufe: 'ok', text: `Schaltet ab, solange „${geraetName(p.vor)}“ läuft` }] satisfies Meldung[]];
}));
/**
 * Alle Fälle, die auftreten können: Je Paar ist eines der beiden Geräte aus. Mehr als sechs Paare bleiben ohne Abzug,
 * das ist auf der sicheren Seite.
 */
export function vorrangFaelle(S: Projekt, kreise: Stromkreise): Set<number>[] {
  return vorrangPaare(S).filter((p) => !vorrangMoeglich(S, p, kreise)).slice(0, 6)
    .reduce<Set<number>[]>((faelle, p) => faelle.flatMap((f) => [new Set([...f, p.nach.id]), new Set([...f, p.vor.id])]), [new Set()]);
}
export const vorrangRelais = (S: Projekt, kreise: Stromkreise, verteiler: number, r: Regeln): Relais[] => vorrangPaare(S).flatMap((p) => {
  const k = kreise.vonGeraet.get(p.nach.id);
  return vorrangMoeglich(S, p, kreise) || kreise.liste[k!].verteiler !== verteiler ? [] : [{ key: 'vorrang' as const, name: 'Vorrangschaltung mit Stromrelais und Schütz', kennung: String(k! + 1), te: r.schaltungen?.teVorrang ?? 4, neu: istNeu(p.nach) }];
});
