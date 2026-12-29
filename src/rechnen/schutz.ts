/** Erdung, Potentialausgleich, Überspannungsschutz und Brandschutzschalter. Geprüft wird erst, wenn der Abschnitt erfasst ist. */
import { nutzungVon } from '../modell/netz';
import { geraet, geraetName, hatFlaeche, istVerteiler } from '../modell/projekt';
import { raumVon } from '../modell/raeume';
import type { Stromkreise, Weg } from '../modell/leitungswege';
import type { Projekt, Schutz } from '../modell/typen';
import type { Regeln } from './regeln';
import type { Relais } from './schaltungen';
import { schlimmste, zahlText as z, type Meldung, type Stufe } from './stromkreis';

export const ERDER: Record<NonNullable<Schutz['erder']>, string> = { fundament: 'Fundamenterder', ring: 'Ringerder', tiefe: 'Tiefenerder', alt: 'Vorhanden, Art unbekannt' };
export const PATEILE = { wasser: 'Wasserleitung', gas: 'Gasleitung', heizung: 'Heizungsrohre', lueftung: 'Lüftung und Klima', stahl: 'Metallteile des Gebäudes', antenne: 'Antenne', pv: 'Gestell der Photovoltaik', blitz: 'Äußerer Blitzschutz' };
export type PaTeil = keyof typeof PATEILE;
export const SPD: Record<NonNullable<Schutz['spd']>, string> = { typ1: 'Kombigerät Typ 1 und 2', typ2: 'Typ 2', ohne: 'Kein Überspannungsschutz' };

/** Räume, in denen der zusätzliche Potentialausgleich zu klären ist */
export const baeder = (S: Projekt) => S.labels.filter((l) => l.art === 'bad' && hatFlaeche(l));

export function schutzPruefen(S: Projekt, kreise: Stromkreise, wege: Map<number, Weg | null>, r: Regeln): { meldungen: Meldung[]; stufe: Stufe } | undefined {
  const s = S.schutz;
  if (!s) return undefined;
  const meldungen: Meldung[] = [], melde = (stufe: Stufe, text: string) => void meldungen.push({ stufe, text });
  if (!s.erder) melde('pruefen', 'Art des Erders fehlt.');
  else melde('ok', s.erder === 'alt' ? 'Vorhandener Erder: Durchgang und Widerstand gehören ins Prüfprotokoll.' : `${ERDER[s.erder]} vorgesehen`);
  const offen = (Object.keys(PATEILE) as PaTeil[]).filter((k) => !s.pa?.[k]);
  if (offen.length) melde('pruefen', `Hauptpotentialausgleich noch offen: ${offen.map((k) => PATEILE[k]).join(', ')}.`);
  else melde('ok', 'Hauptpotentialausgleich geklärt');
  const b = baeder(S).filter((l) => !l.pa);
  if (b.length) melde('pruefen', `Zusätzlicher Potentialausgleich nicht geklärt: ${b.map((l) => l.name).join(', ')}.`);

  if (!s.spd) melde('pruefen', 'Überspannungsschutz noch nicht festgelegt.');
  else if (s.spd === 'ohne') melde(s.spdGrund ? 'ok' : 'pruefen', s.spdGrund ? `Kein Überspannungsschutz: ${s.spdGrund}` : 'Kein Überspannungsschutz: Bitte begründen.');
  else {
    if (s.pa?.blitz === 'ja' && s.spd !== 'typ1') melde('unzulaessig', 'Mit äußerem Blitzschutz braucht der Hauptverteiler ein Gerät vom Typ 1.');
    else melde('ok', `${SPD[s.spd]} im Hauptverteiler`);
    const max = r.schutz?.spdAbstand;
    for (const k of kreise.liste) if (k.speist != null && !s.spdUv?.includes(k.speist)) {
      const l = wege.get(k.wurzel)?.l;
      if (max != null && l != null && l > max) melde('pruefen', `${geraetName(geraet(S, k.speist)!)} liegt ${z(l)} m entfernt. Ab ${z(max, 0)} m ist dort ein weiterer Überspannungsschutz zu prüfen.`);
    }
  }

  if (!s.risiko) melde('pruefen', 'Risikobewertung für Brandschutzschalter fehlt.');
  else if (s.risiko === 'ohne') melde(s.risikoGrund ? 'ok' : 'pruefen', s.risikoGrund ? `Ohne Brandschutzschalter: ${s.risikoGrund}` : 'Ohne Brandschutzschalter: Bitte die Bewertung begründen.');
  else {
    const raeume = r.schutz?.afddNutzungen ?? [];
    const fehlt = kreise.liste.filter((k) => k.speist == null && !S.cables.find((c) => c.id === k.wurzel)!.kreis?.afdd && k.abschnitte.some((a) => { const d = geraet(S, a.nach)!, l = d.t === 'dose' ? undefined : raumVon(S, d), n = l && nutzungVon(l); return !!n && raeume.includes(n); }));
    melde(fehlt.length ? 'pruefen' : 'ok', fehlt.length ? `Ohne Brandschutzschalter in Schlaf- und Kinderzimmern: Stromkreis ${fehlt.map((k) => k.nr + 1).join(', ')}.` : 'Brandschutzschalter wie bewertet eingeplant');
  }
  if (!r.schutz) melde('pruefen', 'Die Regeldatei enthält keine Werte für diesen Abschnitt.');
  return { meldungen, stufe: schlimmste(meldungen.map((m) => m.stufe)) };
}

/** Einbaugeräte, die daraus im Verteiler Platz brauchen */
export function schutzgeraete(S: Projekt, kreise: Stromkreise, verteiler: number, r: Regeln): Relais[] {
  const s = S.schutz, v = geraet(S, verteiler), l: Relais[] = [], neu = !v?.status || v.status === 'aendern';
  if (!v || !istVerteiler(v)) return l;
  const art = v.t === 'board' ? s?.spd : s?.spdUv?.includes(verteiler) ? 'typ2' : undefined;
  if (art && art !== 'ohne') l.push({ key: `spd-${art}`, name: `Überspannungsschutz, ${SPD[art]}`, kennung: 'ÜS', te: (art === 'typ1' ? r.schutz?.teSpd1 : r.schutz?.teSpd2) ?? 4, neu });
  for (const k of kreise.liste) if (k.verteiler === verteiler) {
    const c = S.cables.find((x) => x.id === k.wurzel)!;
    if (c.kreis?.afdd) l.push({ key: 'afdd', name: 'Brandschutzschalter', kennung: String(k.nr + 1), te: r.schutz?.teAfdd ?? 2, neu: neu || !c.status || c.status === 'aendern' });
  }
  return l;
}
