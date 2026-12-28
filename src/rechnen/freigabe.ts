/** Stand für Kunden: wird bei der Freigabe berechnet und danach nicht mehr verändert. Läuft auf dem Server. */
import type { Projekt } from '../modell/typen';
import { stromkreiseBilden, wegeBerechnen } from '../modell/leitungswege';
import { aufNeuenStand } from '../modell/geschosse';
import { verteiler } from '../modell/projekt';
import { materialErmitteln, type Position } from './material';
import { projektPruefen } from './pruefung';
import type { Regeln } from './regeln';
import { verteilerPruefen, vKreise } from './verteiler';

/** Was der Kundenlink ausliefert. Nur hier aufgezählte Felder verlassen die Firma. */
export interface Kundenstand {
  projekt: Projekt;
  kreise: { nr: number; A: number; In: number }[];
  positionen: Omit<Position, 'preis'>[];
  platzhalter: boolean;
}

export function freigabeErstellen(daten: Projekt, r: Regeln): { kunde: Kundenstand; hinweise: string[] } {
  const S = aufNeuenStand(daten);
  const wege = wegeBerechnen(S), kreise = stromkreiseBilden(S), p = projektPruefen(S, wege, kreise, r);
  const v = verteilerPruefen(vKreise(p), S.belegung, S.reihen, r), m = materialErmitteln(S, wege, p, v, r);
  const offen = (ms: { stufe: string; text: string }[]) => ms.filter((x) => x.stufe !== 'ok').map((x) => x.text);
  const hinweise = [
    ...(verteiler(S) ? [] : ['Es fehlt ein Verteiler.']),
    ...p.kreise.filter((k) => k.stufe !== 'ok').map((k) => `Stromkreis ${k.kreis.nr + 1}: ${offen(k.meldungen).join(' ') || 'nicht in Ordnung.'}`),
    ...offen([...v.meldungen, ...v.gruppen.flatMap((g) => g.meldungen)]).map((t) => 'Verteiler: ' + t),
    ...m.hinweise,
  ];
  const projekt: Projekt = {
    name: S.name, geschosse: S.geschosse.map(({ id, name, H, decke }) => ({ id, name, H, decke })), steig: S.steig, waste: S.waste, n: S.n, walls: S.walls, opens: S.opens, labels: S.labels,
    devs: S.devs.map((d) => (d.t === 'lamp' ? { id: d.id, t: d.t, g: d.g, x: d.x, y: d.y } : { id: d.id, t: d.t, w: d.w, s: d.s, d: d.d, h: d.h })),
    cables: S.cables.map((c) => ({ id: c.id, a: c.a, b: c.b })),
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
