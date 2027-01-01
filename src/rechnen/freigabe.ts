/** Stand für Kunden: wird bei der Freigabe berechnet und danach nicht mehr verändert. Läuft auf dem Server. */
import type { Projekt } from '../modell/typen';
import { stromkreiseBilden, wegeBerechnen } from '../modell/leitungswege';
import { aufNeuenStand } from '../modell/geschosse';
import { BEFUNDE, befundeSortiert, ergebnisProjekt } from '../modell/bestand';
import { geraet, geraetName, verteiler } from '../modell/projekt';
import { kabelPlanen } from './kabel';
import { materialErmitteln, type Position } from './material';
import { projektPruefen } from './pruefung';
import type { Regeln } from './regeln';

/** Was der Kundenlink ausliefert. Nur hier aufgezählte Felder verlassen die Firma. */
export interface Kundenstand {
  projekt: Projekt;
  kreise: { nr: number; A: number; In: number }[];
  positionen: Omit<Position, 'preis'>[];
  platzhalter: boolean;
}

export function freigabeErstellen(daten: Projekt, r: Regeln): { kunde: Kundenstand; hinweise: string[] } {
  const alles = aufNeuenStand(daten), S = ergebnisProjekt(alles);
  const wege = wegeBerechnen(S), kreise = stromkreiseBilden(S), p = projektPruefen(S, wege, kreise, r);
  const m = materialErmitteln(S, wege, p, r), kabel = kabelPlanen(S, wege, kreise, p, r);
  const offen = (ms: { stufe: string; text: string }[]) => ms.filter((x) => x.stufe !== 'ok').map((x) => x.text);
  const hinweise = [
    ...(verteiler(S) ? [] : ['Es fehlt ein Verteiler.']),
    ...p.kreise.filter((k) => k.stufe !== 'ok').map((k) => `${k.kreis.speist == null ? 'Stromkreis' : 'Zuleitung'} ${k.kreis.nr + 1}: ${offen(k.meldungen).join(' ') || 'nicht in Ordnung.'}`),
    ...p.verteiler.flatMap((v) => offen([...v.meldungen, ...v.gruppen.flatMap((g) => g.meldungen)]).map((t) => `${v.name}: ${t}`)),
    ...offen(p.anschluss?.meldungen ?? []).map((t) => `Hausanschluss: ${t}`),
    ...p.schaltungen.filter((x) => x.stufe !== 'ok').map((x) => `Schaltung ${x.kennung}: ${offen(x.meldungen).join(' ')}`),
    ...offen(p.ohneSchaltung),
    ...befundeSortiert(alles).filter((b) => !b.erledigt && (b.stufe === 'gefahr' || b.stufe === 'mangel')).map((b) => `Offener Befund, ${BEFUNDE[b.stufe]}: ${b.text}`),
    ...[...p.umgebung].flatMap(([id, u]) => { const d = geraet(S, id); return offen(u.meldungen).map((t) => `${d ? geraetName(d) : 'Erdtrasse'}: ${t}`); }),
    ...offen([...p.netz.meldungen, ...[...p.netz.je.values()].flat()]).map((t) => `Daten und Melder: ${t}`),
    ...offen(p.schutz?.meldungen ?? []).map((t) => `Erdung und Schutzgeräte: ${t}`),
    ...offen(p.einheiten?.meldungen ?? []).map((t) => `Wohnungen und Zähler: ${t}`),
    ...offen(kabel.kanaele.flatMap((x) => x.meldungen)).map((t) => `Rohre und Kanäle: ${t}`),
    ...(kabel.durchfuehrungen.some((x) => x.pflicht && !x.eintrag) ? ['Durchführungen: Für eine Brandwand ist noch kein Brandschott vorgesehen.'] : []),
    ...m.hinweise,
  ];
  const projekt: Projekt = {
    name: S.name, geschosse: S.geschosse.map(({ id, name, H, decke }) => ({ id, name, H, decke })), steig: S.steig, waste: S.waste, n: S.n, walls: S.walls.map(({ bau, bauform, tragend, ...w }) => w), opens: S.opens, labels: S.labels.map(({ max, nutzung, pa, ...l }) => l),
    devs: S.devs.map((d) => (d.t === 'lamp' ? { id: d.id, t: d.t, g: d.g, x: d.x, y: d.y, ...(d.h == null ? {} : { h: d.h }) } : { id: d.id, t: d.t, w: d.w, s: d.s, d: d.d, h: d.h, ...(d.fach ? { fach: d.fach } : {}) })),
    cables: S.cables.map((c) => ({ id: c.id, a: c.a, b: c.b })), gruppen: S.gruppen, ...(S.einbauten ? { einbauten: S.einbauten } : {}), ...(S.trassen ? { trassen: S.trassen } : {}),
    ...(S.netz ? { netz: S.netz.map(({ id, k, w, s, d, h, g, x, y }) => (w == null ? { id, k, g, x, y } : { id, k, w, s, d, h })) } : {}), ...(S.netzleitungen ? { netzleitungen: S.netzleitungen.map(({ id, a, b }) => ({ id, a, b })) } : {}),
    ...(S.kunde ? { kunde: S.kunde } : {}), ...(S.adresse ? { adresse: S.adresse } : {}),
  };
  return {
    hinweise,
    kunde: {
      projekt, platzhalter: r.platzhalter,
      kreise: p.kreise.map((k) => ({ nr: k.kreis.nr, A: k.A, In: k.In })),
      positionen: m.positionen.map(({ key, gruppe, name, menge, einheit }) => ({ key, gruppe, name, menge, einheit })),
    },
  };
}
