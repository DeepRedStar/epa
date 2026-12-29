/** Prüft Schaltgruppen: Zusammensetzung, gemeinsamer Stromkreis und Belastung der Schalter. */
import { istNeu } from '../modell/bestand';
import type { Projekt, Schaltgruppe } from '../modell/typen';
import type { Stromkreise } from '../modell/leitungswege';
import { geraet } from '../modell/projekt';
import { kennung, mitTaster, NACHLAUF, SCHALTUNGEN, schalterArt } from '../modell/schaltung';
import type { Regeln } from './regeln';
import { passt, schlimmste, strom, zahlText, type Meldung, type Stufe, type Verbraucher } from './stromkreis';

export interface SchaltPruefung {
  gruppe: Schaltgruppe;
  kennung: string;
  /** Stromkreis, an dem sie hängt; null, solange etwas offen ist oder sie auf mehreren liegt */
  kreis: number | null;
  /** Schaltgerät im Verteiler, nur mit Tastern */
  relais?: Relais;
  stufe: Stufe;
  meldungen: Meldung[];
}
export interface Relais {
  /** Gehört zu mindestens einem neuen Gerät */
  neu: boolean; key: 'stromstoss' | 'treppenlicht'; name: string; kennung: string; te: number }

export function relaisIn(S: Projekt, kreise: Stromkreise, verteiler: number, r: Regeln): Relais[] {
  return S.gruppen.flatMap((g) => {
    const nr = g.stellen.map((id) => kreise.vonGeraet.get(id)).find((x) => x != null);
    return mitTaster(g.art) && nr != null && kreise.liste[nr].verteiler === verteiler ? [relais(S, g, r)] : [];
  });
}
const relais = (S: Projekt, g: Schaltgruppe, r: Regeln): Relais => ({
  ...(g.art === 'treppe' ? { key: 'treppenlicht' as const, name: `Treppenlicht-Zeitschalter, ${zahlText(g.zeit ?? NACHLAUF, 1).replace(',0', '')} min` } : { key: 'stromstoss' as const, name: 'Stromstoßschalter' }),
  neu: [...g.stellen, ...g.lasten].some((id) => { const d = S.devs.find((x) => x.id === id); return !!d && istNeu(d); }), kennung: kennung(S, g), te: r.schaltungen?.teRelais ?? 1,
});

export function schaltungenPruefen(S: Projekt, kreise: Stromkreise, sicherung: (nr: number) => number, r: Regeln): SchaltPruefung[] {
  return S.gruppen.map((g) => {
    const meldungen: Meldung[] = [], melde = (stufe: Stufe, text: string) => void meldungen.push({ stufe, text });
    const n = g.stellen.length, { name, stellen } = SCHALTUNGEN[g.art];
    if (!n) melde('pruefen', 'Es fehlt eine Bedienstelle. Bis dahin gilt alles als dauerhaft versorgt.');
    else if ((g.art === 'aus' && n !== 1) || (g.art === 'wechsel' && n !== 2) || (g.art === 'kreuz' && n < 3)) melde('unzulaessig', `${name} braucht ${stellen}, hier ${n === 1 ? 'ist es' : 'sind es'} ${n}.`);
    if (!g.lasten.length) melde('pruefen', 'Es ist noch nichts zugeordnet, das geschaltet wird.');
    if (g.stellen.some((id) => schalterArt(S, id)?.unpassend)) melde('unzulaessig', 'Eine Bedienstelle gehört zu Schaltungen, die ein einzelnes Gerät nicht gemeinsam schalten kann. Bitte einen zweiten Schalter setzen.');

    const nummern = [...g.stellen, ...g.lasten].map((id) => kreise.vonGeraet.get(id)), angeschlossen = [...new Set(nummern.filter((x): x is number => x != null))];
    if (angeschlossen.length > 1) melde('unzulaessig', `Liegt auf den Stromkreisen ${angeschlossen.map((x) => x + 1).sort((a, b) => a - b).join(' und ')}. Alles muss an einem Stromkreis hängen.`);
    if (nummern.some((x) => x == null)) melde('pruefen', 'Noch nicht alles angeschlossen.');
    const kreis = angeschlossen.length === 1 ? angeschlossen[0] : null;

    const lasten = g.lasten.map((id) => geraet(S, id)!), I = lasten.reduce((s, d) => s + strom({ name: '', art: d.t as Verbraucher['art'], p: d.p, ph: d.ph, cos: d.cos }, r), 0);
    if (lasten.some((d) => d.ph === 3)) melde('unzulaessig', 'Dreiphasige Geräte lassen sich so nicht schalten, dafür ist ein Schütz nötig.');
    if (!r.schaltungen) melde('pruefen', 'Die Regeldatei enthält keine Werte für Schalter, ihre Belastung ist nicht geprüft.');
    else if (n && lasten.length) {
      const taster = mitTaster(g.art), was = taster ? 'Das Schaltgerät im Verteiler' : 'Der Schalter', grenze = taster ? r.schaltungen.nennstromRelais : r.schaltungen.nennstromSchalter;
      const A = (v: number) => zahlText(v).replace(',0', '');
      if (!passt(I, grenze)) melde('unzulaessig', `${was} trägt höchstens ${A(grenze)} A, angeschlossen sind ${A(I)} A.`);
      else if (kreis != null && lasten.some((d) => d.t === 'socket') && sicherung(kreis) > grenze) melde('pruefen', `${was} trägt höchstens ${A(grenze)} A, an den Steckdosen sind bis ${A(sicherung(kreis))} A möglich.`);
      else melde('ok', `Belastung ${A(I)} A von höchstens ${A(grenze)} A`);
    }
    return { gruppe: g, kennung: kennung(S, g), kreis, ...(mitTaster(g.art) ? { relais: relais(S, g, r) } : {}), meldungen, stufe: schlimmste(meldungen.map((m) => m.stufe)) };
  });
}

/** Schalter und Leuchten, die zu keiner Schaltung gehören */
export function ohneSchaltung(S: Projekt): Meldung[] {
  const zahl = (t: 'switch' | 'lamp') => S.devs.filter((d) => d.t === t && !S.gruppen.some((g) => g.stellen.includes(d.id) || g.lasten.includes(d.id))).length;
  const s = zahl('switch'), l = zahl('lamp');
  return [
    ...(s ? [{ stufe: 'pruefen' as const, text: `${s} Schalter ohne Zuordnung, ${s === 1 ? 'er schaltet' : 'sie schalten'} noch nichts.` }] : []),
    ...(l ? [{ stufe: 'pruefen' as const, text: `${l} ${l === 1 ? 'Leuchte' : 'Leuchten'} ohne Schalter, gerechnet als dauerhaft versorgt.` }] : []),
  ];
}
