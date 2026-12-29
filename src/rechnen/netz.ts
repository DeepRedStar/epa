/** Prüft das Netz für Daten, Fernsehen, Sprechanlage, Bus und Melder. */
import { hauptKette, alsGeraet, FAMILIEN, familieVon, mitNetz, NETZ, netzgeraet, netzName, netzOffen, nutzungVon, zentraleVon } from '../modell/netz';
import { wegeBerechnen, type Weg } from '../modell/leitungswege';
import { hatFlaeche } from '../modell/projekt';
import { raumVon } from '../modell/raeume';
import type { Netzfamilie, Projekt } from '../modell/typen';
import type { Regeln } from './regeln';
import { passt, schlimmste, zahlText as z, type Meldung, type Stufe } from './stromkreis';

export interface NetzErgebnis {
  wege: Map<number, Weg | null>;
  /** Hinweise je Teil oder Leitung */
  je: Map<number, Meldung[]>;
  meldungen: Meldung[];
  /** Räume, in denen ein Rauchwarnmelder fehlt */
  ohneMelder: number[];
  /** Länge der Hauptleitung nach dem Plan in m */
  haupt?: number;
  stufe: Stufe;
}
/** Leitungswege im Netz; `starkstrom` nimmt die Stromleitungen in dieselbe Rechnung auf */
export const netzWege = (S: Projekt, starkstrom = false) => (S.netzleitungen?.length
  ? wegeBerechnen({ ...mitNetz(S), cables: [...(starkstrom ? S.cables : []), ...S.netzleitungen] }) : new Map<number, Weg | null>());

export function netzPruefen(S: Projekt, r: Regeln): NetzErgebnis {
  const alle = netzWege(S, true), leitungen = S.netzleitungen ?? [], wege = new Map(leitungen.map((l) => [l.id, alle.get(l.id) ?? null])), n = r.netz;
  const je = new Map<number, Meldung[]>(), meldungen: Meldung[] = [], melde = (stufe: Stufe, text: string) => void meldungen.push({ stufe, text });
  const an = (id: number, stufe: Stufe, text: string) => { je.set(id, [...(je.get(id) ?? []), { stufe, text }]); };
  const netz = S.netz ?? [], bus = leitungen.filter((l) => familieVon(S, l) === 'bus'), da = netz.length > 0 || leitungen.length > 0 || netzOffen(S).length > 0;

  const fehlt = new Set<Netzfamilie>();
  for (const x of netzOffen(S)) { if (!x.zentrale) fehlt.add(x.familie); an(x.id, 'pruefen', 'Noch keine Leitung.'); }
  for (const f of fehlt) melde('pruefen', { daten: 'Es fehlt ein Netzwerkverteiler.', tv: 'Es fehlt ein Netzwerkverteiler, an dem die Antennenleitungen enden.', sprech: 'Es fehlt die Zentrale der Sprechanlage.', melder: 'Es fehlt die Einbruchmeldezentrale.', haupt: 'Es fehlt der Hauptverteiler, an dem die Hauptleitung endet.', bus: 'Es fehlt der Verteiler, an dem der Bus beginnt.' }[f]);
  if (da && !n) melde('pruefen', 'Die Regeldatei enthält keine Werte für Daten und Bus. Längen sind nicht geprüft.');

  for (const l of leitungen) {
    const f = familieVon(S, l), weg = wege.get(l.id), enden = [l.a, l.b].map((id) => netzgeraet(S, id));
    if (!weg) { an(l.id, 'pruefen', 'Kein Weg gefunden.'); continue; }
    if (f === 'daten' && n) an(l.id, passt(weg.l, n.datenLaenge) ? 'ok' : 'unzulaessig', `${z(weg.l)} m von höchstens ${z(n.datenLaenge, 0)} m`);
    if ((f === 'daten' || f === 'tv') && !enden.some((x) => x?.k === 'patch')) an(l.id, 'pruefen', 'Führt nicht zum Netzwerkverteiler. Daten- und Antennenleitungen laufen sternförmig dorthin.');
  }

  if (bus.length) {
    // Eine Buslinie darf sich verzweigen, aber keinen Ring bilden
    const gruppe = new Map<number, number>(), wurzel = (x: number): number => { const y = gruppe.get(x) ?? x; return y === x ? x : wurzel(y); };
    for (const l of bus) { const a = wurzel(l.a), b = wurzel(l.b); if (a === b) an(l.id, 'unzulaessig', 'Diese Leitung schließt die Buslinie zum Ring. Das ist nicht erlaubt.'); else gruppe.set(a, b); }
    const board = zentraleVon(S, 'bus');
    if (board && !bus.some((l) => l.a === board.id || l.b === board.id)) melde('pruefen', 'Die Buslinie führt nicht zum Verteiler.');
    const l = bus.reduce((s, x) => s + (wege.get(x.id)?.l ?? 0), 0);
    if (n) melde(passt(l, n.busLaenge) ? 'ok' : 'unzulaessig', `Buslinie ${z(l)} m von höchstens ${z(n.busLaenge, 0)} m`);
  }

  if (leitungen.length && S.cables.length) {
    const stark = new Set(S.cables.flatMap((c) => (alle.get(c.id)?.kanten ?? []).map((k) => k.id)));
    const neben = leitungen.filter((l) => familieVon(S, l) !== 'haupt').reduce((s, l) => s + (wege.get(l.id)?.kanten ?? []).reduce((t, k) => t + (stark.has(k.id) ? k.l : 0), 0), 0);
    if (neben > 0.5) melde(S.netzGetrennt ? 'ok' : 'pruefen', `${z(neben)} m Leitung laufen auf demselben Weg wie Stromleitungen. ${S.netzGetrennt ? 'Die Trennung ist vorgesehen.' : 'Bitte getrennt verlegen: eigener Kanal, Trennsteg oder Abstand.'}`);
  }

  for (const d of netz) {
    const raum = raumVon(S, alsGeraet(d)), nutzung = raum && nutzungVon(raum);
    if ((d.k === 'kamera' || (d.k === 'aussenstelle' && d.kamera)) && !d.geklaert) an(d.id, 'pruefen', 'Kamera: Sie darf nur das eigene Grundstück zeigen. Bitte den Bildbereich mit dem Kunden klären und bestätigen.');
    if (d.k === 'rauch' && (nutzung === 'kueche' || nutzung === 'bad')) an(d.id, 'pruefen', 'In Küche und Bad lösen Rauchwarnmelder leicht falsch aus. Hier passt ein Wärmemelder besser.');
    if (d.k === 'tueroeffner' && !netz.some((x) => x.k === 'innenstelle' || x.k === 'aussenstelle')) an(d.id, 'pruefen', 'Es fehlt eine Sprechstelle, die den Türöffner auslöst.');
  }
  const mitMelder = new Set(netz.filter((d) => d.k === 'rauch').map((d) => raumVon(S, alsGeraet(d))?.id));
  const ohneMelder = n ? S.labels.filter((l) => hatFlaeche(l) && n.rauchmelder.includes(nutzungVon(l)!) && !mitMelder.has(l.id)).map((l) => l.id) : [];
  // Wer Melder plant, soll keinen Raum vergessen. Ohne jeden Melder ist es nur ein Hinweis.
  if (ohneMelder.length && netz.some((d) => d.k === 'rauch')) melde('pruefen', `Ohne Rauchwarnmelder: ${S.labels.filter((l) => ohneMelder.includes(l.id)).map((l) => l.name).join(', ')}.`);
  const kette = hauptKette(S), haupt = kette?.reduce<number | null>((s, id) => { const w = wege.get(id); return s == null || !w ? null : s + w.l; }, 0) ?? undefined;
  return { wege, je, meldungen, ohneMelder, ...(haupt == null ? {} : { haupt }), stufe: schlimmste([...meldungen, ...[...je.values()].flat()].map((m) => m.stufe)) };
}
export const netzText = (S: Projekt, id: number) => { const x = netzgeraet(S, id); return x ? netzName(x) : FAMILIEN[familieVon(S, S.netzleitungen!.find((l) => l.id === id)!)].leitung; };
export const netzMaterial = (S: Projekt) => Object.entries(NETZ).filter(([, i]) => i.familie !== 'haupt').map(([k, i]) => ({ k, name: i.name, menge: (S.netz ?? []).filter((n) => n.k === k && (!n.status || n.status === 'aendern')).length })).filter((x) => x.menge);
