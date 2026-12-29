/** Prüft Geräte und Erdkabel gegen ihre Umgebung: Schutzbereiche, Schutzart, FI und Verlegung im Erdreich. */
import type { Geraet, Projekt } from '../modell/typen';
import type { Stromkreise, Weg } from '../modell/leitungswege';
import { geraet, geraetName, istVerteiler } from '../modell/projekt';
import { gruppenVon } from '../modell/schaltung';
import { trassenEnden } from '../modell/trassen';
import { bereichVon, ipReicht, ipStrenger, RAUMARTEN, umgebungVon, type Bereich } from '../modell/raumarten';
import type { Regeln } from './regeln';
import { zahlText, type Meldung, type Stufe } from './stromkreis';

export interface UmgebungErgebnis {
  /** Verlangte Schutzart ohne „IP“ */
  ip?: string;
  bereich?: Bereich;
  meldungen: Meldung[];
}

const ARTNAME: Record<Geraet['t'], string> = { socket: 'Steckdosen', switch: 'Schalter', lamp: 'Leuchten', big: 'fest angeschlossene Geräte', board: 'Verteiler', sub: 'Verteiler', dose: 'Dosen' };

/** Ergebnis je Gerät und Trasse. `fi` enthält die ersten Leitungen der Stromkreise hinter einem FI. */
export function umgebungPruefen(S: Projekt, kreise: Stromkreise, wege: Map<number, Weg | null>, fi: Set<number>, r: Regeln): Map<number, UmgebungErgebnis> {
  const erg = new Map<number, UmgebungErgebnis>(), u = r.umgebung;
  for (const d of S.devs) {
    const art = umgebungVon(S, d), meldungen: Meldung[] = [], melde = (stufe: Stufe, text: string) => void meldungen.push({ stufe, text });
    if (!art) continue;
    if (!u) { erg.set(d.id, { meldungen: [{ stufe: 'pruefen', text: `Die Regeldatei enthält keine Werte für die Umgebung „${RAUMARTEN[art]}“.` }] }); continue; }
    const b = art === 'bad' ? bereichVon(S, d, u.bad) : undefined, ip = ipStrenger(u.ip[art], b ? u.bad.ip[b] : undefined);
    if (b === 0) melde('unzulaessig', 'Liegt in Bereich 0, also in der Wanne oder Duschwanne. Dort plant die App keine Geräte.');
    else if (b && !u.bad.erlaubt[b].includes(d.t === 'sub' ? 'board' : d.t)) melde('unzulaessig', `Liegt in Bereich ${b} von Wanne oder Dusche. Dort sind ${ARTNAME[d.t]} nicht vorgesehen.`);
    else if (b) melde('pruefen', `Liegt in Bereich ${b} von Wanne oder Dusche. Bitte klären, ob das Gerät dort laut Hersteller zulässig ist.`);
    if (ip && b !== 0) {
      if (d.ip && !ipReicht(d.ip, ip)) melde('unzulaessig', `Schutzart IP${d.ip} reicht nicht, verlangt ist mindestens IP${ip}.`);
      else if (!d.ip) melde(d.status && d.status !== 'aendern' ? 'pruefen' : 'ok', d.status && d.status !== 'aendern' ? `Schutzart nicht aufgenommen, verlangt ist mindestens IP${ip}.` : `Vorgesehen mit mindestens IP${ip}`);
      else melde('ok', `Schutzart IP${d.ip} reicht, verlangt ist IP${ip}`);
    }
    const nr = kreise.vonGeraet.get(d.id), wurzel = nr == null ? undefined : kreise.liste[nr].wurzel;
    if (u.fi.includes(art) && wurzel != null && !istVerteiler(d) && !fi.has(wurzel)) melde('unzulaessig', 'Der Stromkreis hat keinen FI-Schutzschalter, hier ist er vorgesehen.');
    if (art === 'aussen' && d.t === 'socket' && !gruppenVon(S, d.id).length) melde('ok', 'Empfehlung: von innen abschaltbar machen, sonst kann draußen jeder Strom nutzen');
    if (art === 'sauna' || art === 'schwimmbad') melde('pruefen', `Für „${RAUMARTEN[art]}“ gelten eigene Bereiche, die die App nicht prüft. Bitte von Hand klären.`);
    if (meldungen.length) erg.set(d.id, { meldungen, ...(ip ? { ip } : {}), ...(b == null ? {} : { bereich: b }) });
  }
  // Ein Verteiler, dessen Zuleitung durchs Erdreich kommt, steht in einem anderen Gebäude
  for (const k of kreise.liste) {
    if (k.speist == null || !wege.get(k.wurzel)?.erd) continue;
    const d = geraet(S, k.speist)!, e = erg.get(d.id) ?? { meldungen: [] };
    if (d.t !== 'lamp' && !d.erdung) e.meldungen.push({ stufe: 'pruefen', text: `„${geraetName(d)}“ steht in einem Nebengebäude. Erdung, Potentialausgleich und Überspannungsschutz dort sind noch zu klären.` });
    erg.set(d.id, e);
  }
  for (const t of S.trassen ?? []) {
    const meldungen: Meldung[] = [], offen = trassenEnden(S, t).filter((x) => !x).length;
    if (offen) meldungen.push({ stufe: 'pruefen', text: `${offen === 1 ? 'Ein Ende liegt' : 'Beide Enden liegen'} frei: Die Trasse muss an einer Wand, an einer Außenleuchte oder an einer anderen Trasse enden.` });
    if (!u) meldungen.push({ stufe: 'pruefen', text: 'Die Regeldatei enthält keine Mindesttiefe für Erdkabel.' });
    else if (t.tiefe != null && t.tiefe < u.erdtiefe) meldungen.push({ stufe: 'pruefen', text: `Tiefe ${zahlText(t.tiefe, 2)} m liegt unter den vorgesehenen ${zahlText(u.erdtiefe, 2)} m. Bitte Schutz gegen Beschädigung klären.` });
    if (t.mit) meldungen.push({ stufe: 'pruefen', text: 'Liegt mit Wasser, Gas oder anderen Leitungen in einem Graben. Bitte Abstände mit den Versorgern klären.' });
    if (meldungen.length) erg.set(t.id, { meldungen });
  }
  return erg;
}
