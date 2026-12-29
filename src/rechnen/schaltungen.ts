/** Prüft Schaltgruppen: Zusammensetzung, gemeinsamer Stromkreis und Belastung der Schalter. */
import type { SmartSystem } from '../modell/typen';
import { bauart, SYSTEME } from '../modell/smarthome';
import { vorrangRelais } from './vorrang';
import { schutzgeraete } from './schutz';
import { istNeu } from '../modell/bestand';
import type { Projekt, Schaltgruppe } from '../modell/typen';
import type { Stromkreise } from '../modell/leitungswege';
import { antriebVon } from '../modell/grossgeraete';
import { geraet, geraetName } from '../modell/projekt';
import { imVerteiler, nurMelder, kennung, mitTaster, ohneNetz, STEUERUNG, NACHLAUF, SCHALTUNGEN, schalterArt } from '../modell/schaltung';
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
  neu: boolean; key: 'stromstoss' | 'treppenlicht' | 'aktor' | 'antriebsaktor' | 'funkaktor' | 'funkantriebsaktor' | 'busversorgung' | 'spd-typ1' | 'spd-typ2' | 'afdd' | 'uhr' | 'dimmrelais' | 'dimmaktor' | 'funkdimmaktor' | 'vorrang'; name: string; kennung: string; te: number;
  /** Smart-Home-System, gibt eine eigene Position in der Materialliste */
  system?: SmartSystem }

/** Kurzes Wort für die Aufschrift im Verteiler */
export const relaisWort = (k: Relais['key']) => (k === 'treppenlicht' ? 'Zeit' : k === 'uhr' ? 'Uhr' : k === 'vorrang' ? 'Vorrang' : k === 'dimmrelais' ? 'Dimmer' : k === 'stromstoss' ? 'Stoß' : k === 'busversorgung' ? 'Netzteil' : k === 'afdd' ? 'Brand' : k.startsWith('spd') ? 'Ableiter' : 'Aktor');

export function relaisIn(S: Projekt, kreise: Stromkreise, verteiler: number, r: Regeln): Relais[] {
  // Der Bus braucht eine Spannungsversorgung, sie sitzt im Hauptverteiler
  const bus = S.gruppen.filter((g) => g.steuerung === 'bus'), haupt = S.devs.find((d) => d.id === verteiler)?.t === 'board';
  // Jedes System hat seinen eigenen Bus
  const versorgung: Relais[] = haupt ? [...new Set(bus.map((g) => g.system))].map((system) => ({
    key: 'busversorgung', name: system === 'hmip' ? 'Homematic IP Wired Access Point, versorgt den Bus' : `Spannungsversorgung für den Bus${system ? `, ${SYSTEME[system].name}` : ''}`,
    kennung: 'Bus', te: r.schaltungen?.teBusversorgung ?? 4, neu: bus.some((g) => g.system === system && relais(S, g, r).neu), ...(system ? { system } : {}),
  })) : [];
  return schutzgeraete(S, kreise, verteiler, r).concat(vorrangRelais(S, kreise, verteiler, r), versorgung, S.gruppen.flatMap((g) => {
    const nr = (g.steuerung ? g.lasten : g.art === 'uhr' ? [...g.stellen, ...g.lasten] : g.stellen).map((id) => kreise.vonGeraet.get(id)).find((x) => x != null);
    return imVerteiler(g) && nr != null && kreise.liste[nr].verteiler === verteiler ? [relais(S, g, r)] : [];
  }));
}
export const kanal = (g: Schaltgruppe) => (g.art === 'jalousie' ? 'Auf und Ab' : g.dimmen ? 'Dimmen' : 'Schalten');
const relais = (S: Projekt, g: Schaltgruppe, r: Regeln): Relais => ({
  ...(g.steuerung ? { key: `${g.steuerung === 'funk' ? 'funk' : ''}${g.art === 'jalousie' ? 'antriebsaktor' : g.dimmen ? 'dimmaktor' : 'aktor'}` as 'aktor', name: `${g.steuerung === 'funk' ? 'Funkaktor' : 'Aktor'}${g.system ? ` ${SYSTEME[g.system].name}` : ''}, ein Kanal ${kanal(g)}`, ...(g.system ? { system: g.system } : {}) }
    : g.art === 'treppe' ? { key: 'treppenlicht' as const, name: `Treppenlicht-Zeitschalter, ${zahlText(g.zeit ?? NACHLAUF, 1).replace(',0', '')} min` } : g.art === 'uhr' ? { key: 'uhr' as const, name: 'Zeitschaltuhr' } : g.dimmen ? { key: 'dimmrelais' as const, name: 'Dimmer für den Verteiler, mit Tastern' } : { key: 'stromstoss' as const, name: 'Stromstoßschalter' }),
  neu: [...g.stellen, ...g.lasten].some((id) => { const d = S.devs.find((x) => x.id === id); return !!d && istNeu(d); }), kennung: kennung(S, g), te: (g.art === 'uhr' ? r.schaltungen?.teUhr : undefined) ?? r.schaltungen?.teRelais ?? 1,
});

export function schaltungenPruefen(S: Projekt, kreise: Stromkreise, sicherung: (nr: number) => number, r: Regeln): SchaltPruefung[] {
  return S.gruppen.map((g) => {
    const meldungen: Meldung[] = [], melde = (stufe: Stufe, text: string) => void meldungen.push({ stufe, text });
    const n = g.stellen.length, { name, stellen } = SCHALTUNGEN[g.art];
    if (g.art === 'uhr') { if (g.uhr?.sonne || (g.uhr?.an && g.uhr.aus)) melde('ok', g.uhr.sonne ? 'Schaltet nach Sonnenuntergang und Sonnenaufgang' : `Schaltet von ${g.uhr.an} bis ${g.uhr.aus} Uhr`); else melde('pruefen', 'Schaltzeiten fehlen.'); }
    else if (!n) melde('pruefen', 'Es fehlt eine Bedienstelle. Bis dahin gilt alles als dauerhaft versorgt.');
    else if (g.steuerung) melde('ok', `Über ${STEUERUNG[g.steuerung]}, geschaltet im Verteiler`);
    else if (g.dose && (g.art === 'wechsel' || g.art === 'kreuz' || (g.art === 'aus' && n > 1))) melde('unzulaessig', 'Mit einem Aktor in der Dose geht das nicht. Bei mehreren Bedienstellen bitte „Stromstoßschaltung“ mit Tastern wählen.');
    else if (g.art === 'jalousie' && n !== 1) melde('unzulaessig', 'Mehrere Bedienstellen für einen Antrieb brauchen Bus oder Funk. Zwei Schalter nebeneinander könnten Auf und Ab zugleich einschalten.');
    else if ((g.art === 'aus' && n !== 1 && !nurMelder(g)) || (g.art === 'wechsel' && n !== 2) || (g.art === 'kreuz' && n < 3)) melde('unzulaessig', `${name} braucht ${stellen}, hier ${n === 1 ? 'ist es' : 'sind es'} ${n}.`);
    if (g.dose && n) melde('ok', 'Der Aktor sitzt in der Dose der ersten Bedienstelle. Er braucht dort den Neutralleiter und eine tiefe Dose.');
    if (g.dose && g.art === 'uhr') melde('unzulaessig', 'Eine Zeitschaltung ist hier nur mit dem Aktor im Verteiler vorgesehen.');
    if (g.dose && g.melder?.length) melde('unzulaessig', 'Bewegungsmelder und Aktor in der Dose lassen sich hier nicht zusammen planen. Möglich ist der Aktor im Verteiler.');
    if (g.system && !SYSTEME[g.system].arten.includes(bauart(g)!)) melde('unzulaessig', `${SYSTEME[g.system].name} gibt es nicht in dieser Bauart.`);
    if (g.melder?.length && !g.steuerung && !mitTaster(g.art) && !nurMelder(g)) melde('unzulaessig', 'Bewegungsmelder und Schalter vertragen sich so nicht. Mit „Treppenlicht“ und Tastern geht beides zusammen.');
    if (g.dimmen) {
      if (g.lasten.some((id) => geraet(S, id)?.t !== 'lamp')) melde('unzulaessig', 'Gedimmt werden dürfen nur Leuchten, keine Steckdosen oder Geräte.');
      if (!g.steuerung && !(g.dose && g.art === 'treppe') && (g.art === 'treppe' || g.art === 'uhr' || g.art === 'jalousie' || g.melder?.length)) melde('unzulaessig', 'Diese Schaltung lässt sich nicht dimmen. Möglich sind Schalter, Stromstoßschaltung, Bus und Funk.');
      const W = g.lasten.reduce((s, id) => s + (geraet(S, id)?.p ?? r.annahmeLeistung.lamp), 0), max = r.schaltungen?.leistungDimmer;
      if (max != null) melde(W > max + 1e-9 ? 'unzulaessig' : 'ok', `Dimmer: ${zahlText(W, 0)} W von höchstens ${zahlText(max, 0)} W. Leuchtmittel und Dimmer müssen zusammenpassen.`);
      else melde('pruefen', 'Die Regeldatei nennt keine Höchstlast für Dimmer.');
    }
    if (!g.lasten.length) melde('pruefen', 'Es ist noch nichts zugeordnet, das geschaltet wird.');
    if (g.stellen.some((id) => schalterArt(S, id)?.unpassend)) melde('unzulaessig', 'Eine Bedienstelle gehört zu Schaltungen, die ein einzelnes Gerät nicht gemeinsam schalten kann. Bitte einen zweiten Schalter setzen.');

    const antriebe = g.lasten.flatMap((id) => { const d = geraet(S, id), a = antriebVon(d); return a ? [{ d: d!, a }] : []; });
    if (antriebe.length && g.art !== 'jalousie') melde('unzulaessig', 'Antriebe brauchen „Auf und Ab, verriegelt“.');
    if (g.art === 'jalousie') {
      if (antriebe.length < g.lasten.length) melde('unzulaessig', 'Hier dürfen nur Antriebe für Rollladen, Jalousie oder Markise hängen.');
      if (antriebe.length > 1) melde('pruefen', 'Mehrere Antriebe gemeinsam: nur mit Trennrelais oder wenn der Hersteller es erlaubt.');
      if (g.zentral && !g.steuerung) melde('pruefen', 'Für die Zentralsteuerung braucht jeder Antrieb ein Steuergerät, oder Sie wählen Bus oder Funk.');
      if (!g.waechter && antriebe.some((x) => x.a.art !== 'rollladen')) melde('pruefen', 'Jalousien und Markisen brauchen Schutz vor Wind. Es ist noch kein Wächter vorgesehen.');
      for (const { d, a } of antriebe) if (a.rettung) melde(a.hand ? 'ok' : 'pruefen', a.hand ? `„${geraetName(d)}“: Rettungsweg, lässt sich ohne Strom öffnen` : `„${geraetName(d)}“ liegt im Rettungsweg und muss sich auch bei Stromausfall öffnen lassen.`);
    }
    if (g.steuerung && g.stellen.some((id) => kreise.vonGeraet.has(id) && ohneNetz(S, geraet(S, id)!))) melde('pruefen', `Eine Bedienstelle hängt noch an einem Stromkreis. Mit ${STEUERUNG[g.steuerung]} braucht sie diese Leitung nicht.`);
    const nummern = (g.steuerung ? g.lasten : [...g.stellen, ...g.lasten]).map((id) => kreise.vonGeraet.get(id)), angeschlossen = [...new Set(nummern.filter((x): x is number => x != null))];
    if (angeschlossen.length > 1) melde('unzulaessig', `Liegt auf den Stromkreisen ${angeschlossen.map((x) => x + 1).sort((a, b) => a - b).join(' und ')}. Alles muss an einem Stromkreis hängen.`);
    if (nummern.some((x) => x == null)) melde('pruefen', 'Noch nicht alles angeschlossen.');
    const kreis = angeschlossen.length === 1 ? angeschlossen[0] : null;

    const lasten = g.lasten.map((id) => geraet(S, id)!), I = lasten.reduce((s, d) => s + strom({ name: '', art: d.t as Verbraucher['art'], p: d.p, ph: d.ph, cos: d.cos }, r), 0);
    if (lasten.some((d) => (d.ph ?? 1) > 1)) melde('unzulaessig', 'Mehrphasige Geräte lassen sich so nicht schalten, dafür ist ein Schütz nötig.');
    if (!r.schaltungen) melde('pruefen', 'Die Regeldatei enthält keine Werte für Schalter, ihre Belastung ist nicht geprüft.');
    else if ((n || g.art === 'uhr') && lasten.length) {
      const taster = mitTaster(g.art) || !!g.steuerung || !!g.dose, was = g.steuerung || g.dose ? 'Der Aktor' : taster ? 'Das Schaltgerät im Verteiler' : 'Der Schalter', grenze = taster ? r.schaltungen.nennstromRelais : r.schaltungen.nennstromSchalter;
      const A = (v: number) => zahlText(v).replace(',0', '');
      if (!passt(I, grenze)) melde('unzulaessig', `${was} trägt höchstens ${A(grenze)} A, angeschlossen sind ${A(I)} A.`);
      else if (kreis != null && lasten.some((d) => d.t === 'socket') && sicherung(kreis) > grenze) melde('pruefen', `${was} trägt höchstens ${A(grenze)} A, an den Steckdosen sind bis ${A(sicherung(kreis))} A möglich.`);
      else melde('ok', `Belastung ${A(I)} A von höchstens ${A(grenze)} A${g.system || g.dose ? '. Das Datenblatt des Aktors kann weniger erlauben.' : ''}`);
    }
    return { gruppe: g, kennung: kennung(S, g), kreis, ...(imVerteiler(g) ? { relais: relais(S, g, r) } : {}), meldungen, stufe: schlimmste(meldungen.map((m) => m.stufe)) };
  });
}

/** Schalter und Leuchten, die zu keiner Schaltung gehören */
export function ohneSchaltung(S: Projekt): Meldung[] {
  const zahl = (t: 'switch' | 'lamp') => S.devs.filter((d) => d.t === t && !S.gruppen.some((g) => g.stellen.includes(d.id) || g.lasten.includes(d.id))).length;
  const s = zahl('switch'), l = zahl('lamp'), a = S.devs.filter((d) => antriebVon(d) && !S.gruppen.some((g) => g.lasten.includes(d.id))).length;
  const systeme = [...new Set(S.gruppen.flatMap((g) => (g.system ? [SYSTEME[g.system].name] : [])))];
  return [
    ...(systeme.length > 1 ? [{ stufe: 'pruefen' as const, text: `Mehrere Systeme: ${systeme.join(', ')}. Bitte klären, ob und wie sie zusammenarbeiten.` }] : []),
    ...(s ? [{ stufe: 'pruefen' as const, text: `${s} Schalter ohne Zuordnung, ${s === 1 ? 'er schaltet' : 'sie schalten'} noch nichts.` }] : []),
    ...(l ? [{ stufe: 'pruefen' as const, text: `${l} ${l === 1 ? 'Leuchte' : 'Leuchten'} ohne Schalter, gerechnet als dauerhaft versorgt.` }] : []),
    ...(a ? [{ stufe: 'pruefen' as const, text: `${a} ${a === 1 ? 'Antrieb' : 'Antriebe'} ohne Bedienstelle.` }] : []),
  ];
}
