/** Prüft das Netz für Daten, Fernsehen, Sprechanlage, Bus und Melder. */
import { datenkabel, FASERN, istLwl, KATEGORIEN, patchfelder, rang, zwischenVerteilern } from '../modell/datennetz';
import { hauptKette, alsGeraet, FAMILIEN, familieVon, mitNetz, NETZ, netzgeraet, netzName, netzOffen, nutzungVon, zentraleVon } from '../modell/netz';
import { wegeBerechnen, type Weg } from '../modell/leitungswege';
import { hatFlaeche } from '../modell/projekt';
import { raumVon } from '../modell/raeume';
import type { Netzfamilie, Netzgeraet, Projekt } from '../modell/typen';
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
    const k = datenkabel(S, l);
    if (k && n) {
      const max = k.lwl ? k.faser && n.lwlLaenge?.[k.faser] : k.kat === '8' ? n.cat8Laenge : n.datenLaenge;
      if (max) an(l.id, passt(weg.l, max) ? 'ok' : 'unzulaessig', `${z(weg.l)} m von höchstens ${z(max, 0)} m`);
      else an(l.id, 'pruefen', `${k.typ}: Die Regeldatei nennt keine höchste Länge.`);
    }
    if (k && !k.lwl) {
      const dose = S.netzkabel?.dose;
      if (dose && k.kat && rang(k.kat) < rang(dose)) an(l.id, 'pruefen', `Die Leitung ist nur ${KATEGORIEN[k.kat]}, Dosen und Patchfelder sind ${KATEGORIEN[dose]}. Es zählt das schwächste Teil.`);
      if (weg.erd) an(l.id, 'pruefen', 'Kupferleitung im Erdreich: Überspannungsschutz vorsehen. Zwischen Gebäuden ist Glasfaser meist die bessere Wahl.');
    }
    if ((f === 'daten' || f === 'tv') && !enden.some((x) => x?.k === 'patch')) an(l.id, 'pruefen', 'Führt nicht zum Netzwerkverteiler. Daten- und Antennenleitungen laufen sternförmig dorthin.');
  }

  const patches = netz.filter((x) => x.k === 'patch');
  // Alle Netzwerkverteiler müssen untereinander erreichbar sein
  if (patches.length > 1) {
    const da = new Set([patches[0].id]);
    for (let alt = 0; alt < da.size;) { alt = da.size; for (const l of leitungen) if (zwischenVerteilern(S, l) && (da.has(l.a) || da.has(l.b))) { da.add(l.a); da.add(l.b); } }
    if (patches.some((x) => !da.has(x.id))) melde('pruefen', 'Nicht alle Netzwerkverteiler sind miteinander verbunden. Tippen Sie im Schritt „Leitungen“ zwei davon nacheinander an.');
  }
  for (const x of patches) if (!x.geerdet && leitungen.some((l) => { const k = (l.a === x.id || l.b === x.id) && datenkabel(S, l); return k && !k.lwl && k.schirm && k.schirm !== 'utp'; })) an(x.id, 'pruefen', 'Geschirmte Leitungen: Schirm und Patchfeld gehören an den Potentialausgleich. Bitte vorsehen und bestätigen.');
  const fasern = new Set(leitungen.flatMap((l) => { const k = datenkabel(S, l); return k?.faser ? [FASERN[k.faser]] : []; }));
  if (fasern.size > 1) melde('pruefen', `Verschiedene Fasern im Projekt: ${[...fasern].join(' und ')}. Sie lassen sich nicht direkt miteinander verbinden.`);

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
    const neben = leitungen.filter((l) => familieVon(S, l) !== 'haupt' && !istLwl(S, l)).reduce((s, l) => s + (wege.get(l.id)?.kanten ?? []).reduce((t, k) => t + (stark.has(k.id) ? k.l : 0), 0), 0);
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
export const netzText = (S: Projekt, id: number) => { const x = netzgeraet(S, id); if (x) return netzName(x); const l = S.netzleitungen!.find((y) => y.id === id)!; return datenkabel(S, l)?.typ ?? FAMILIEN[familieVon(S, l)].leitung; };
const neu = (n: Netzgeraet) => !n.status || n.status === 'aendern';
/** Datendosen und Patchfelder nach Zahl der Anschlüsse, Kategorie und Schirmung */
function datenMaterial(S: Projekt): { k: string; name: string; menge: number }[] {
  const P = S.netzkabel, m = new Map<string, { k: string; name: string; menge: number }>();
  const dazu = (k: string, name: string, menge: number) => { if (menge > 0) m.set(k, { k, name, menge: (m.get(k)?.menge ?? 0) + menge }); };
  const art = P ? `-${P.dose}${P.schirm === 'utp' ? '' : '-s'}` : '', wort = P ? ` ${KATEGORIEN[P.dose]}${P.schirm === 'utp' ? '' : ', geschirmt'}` : '';
  for (const n of (S.netz ?? []).filter(neu)) {
    if (n.k === 'daten') { const p = n.ports ?? 1; dazu(p === 1 && !P ? 'daten' : `daten-${p}${art}`, p === 1 && !P ? 'Datendose' : `Datendose, ${p} × RJ45${wort}`, 1); }
    if (n.k === 'patch' && P) {
      const f = patchfelder(S, n);
      dazu(`patchfeld-${f.panel}${art}`, `Patchfeld, ${f.panel} × RJ45${wort}`, f.felder);
      dazu(`patchfeld-lwl-${f.panelLwl}`, `Patchfeld für Glasfaser, ${f.panelLwl} Doppelports`, f.felderLwl);
    }
  }
  return [...m.values()];
}
export const netzMaterial = (S: Projekt) => [...datenMaterial(S), ...Object.entries(NETZ).filter(([k, i]) => i.familie !== 'haupt' && k !== 'daten').map(([k, i]) => ({ k, name: i.name, menge: (S.netz ?? []).filter((n) => n.k === k && neu(n)).length })).filter((x) => x.menge)];
