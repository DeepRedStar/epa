/** Prüfpunkte, Sollwerte und Vollständigkeit der Protokolle. Läuft in der Oberfläche und beim Abschließen auf dem Server. */
import type { Projekt, Protokoll, ProtokollArt } from '../modell/typen';
import { ergebnisProjekt, mitBestand } from '../modell/bestand';
import { geraet, geraetName, istVerteiler } from '../modell/projekt';
import { istTag, projektLesen } from '../modell/pruefen';
import { FELDER, istPruefung, mitKreisen, MESSUNGEN, UNTERSCHRIFTEN, type Messgroesse } from '../modell/protokoll';
import { raumVon } from '../modell/raeume';
import { stromkreiseBilden, wegeBerechnen } from '../modell/leitungswege';
import { rundgang } from '../modell/rundgang';
import { sha256 } from '../modell/summe';
import { streckeBewerten, streckeFehlt, strecken, type Strecke } from './datenmessung';
import { datenkabel } from '../modell/datennetz';
import { projektPruefen, type Pruefung } from './pruefung';
import type { Regeln } from './regeln';
import { zahlText, type Meldung } from './stromkreis';

export interface Punkt { k: string; bereich: string; text: string }

/** Prüfpunkte passend zum Projekt, in eigenen Worten */
export function pruefpunkte(S: Projekt, p: Pruefung, art: ProtokollArt): Punkt[] {
  const E = ergebnisProjekt(S), l: Punkt[] = [], neu = (bereich: string, k: string, text: string, wenn = true) => { if (wenn) l.push({ k, bereich, text }); };
  if (art === 'uebergabe') {
    neu('Übergebene Unterlagen', 'u-plan', 'Installationsplan und Verteilerplan');
    neu('Übergebene Unterlagen', 'u-pruefung', 'Prüfprotokoll');
    neu('Übergebene Unterlagen', 'u-anleitung', 'Bedienungs- und Wartungsanleitungen');
    neu('Übergebene Unterlagen', 'u-schluessel', 'Schlüssel und Zugangsdaten');
    neu('Einweisung', 'u-fi', 'Fehlerstrom-Schutzschalter und ihre regelmäßige Funktionsprüfung');
    neu('Einweisung', 'u-sicherung', 'Bedeutung der Sicherungen und Vorgehen bei einer Auslösung');
    neu('Einweisung', 'u-geraete', 'Bedienung der fest angeschlossenen Geräte', E.devs.some((d) => d.t === 'big'));
    neu('Einweisung', 'u-schaltung', 'Schaltungen und Zeiten', E.gruppen.length > 0);
    return l;
  }
  if (art === 'arbeit') {
    const R = 'Fünf Sicherheitsregeln', G = 'Gefährdungen', eigen = E.devs.some((d) => d.t === 'big' && (d.energie?.art === 'pv' || d.energie?.art === 'speicher'));
    neu(R, 'a-frei', 'Freigeschaltet: Anlage allseitig vom Netz getrennt');
    neu(R, 'a-sichern', 'Gegen Wiedereinschalten gesichert und beschildert');
    neu(R, 'a-spannung', 'Spannungsfreiheit allpolig an der Arbeitsstelle festgestellt, Prüfer vorher und nachher kontrolliert');
    neu(R, 'a-erden', 'Geerdet und kurzgeschlossen, soweit für diese Anlage verlangt');
    neu(R, 'a-abdecken', 'Benachbarte Teile unter Spannung abgedeckt oder abgeschrankt');
    neu(G, 'g-quellen', 'Photovoltaik und Speicher getrennt, keine Rückspeisung möglich', eigen);
    neu(G, 'g-asbest', 'Kein Verdacht auf Asbest an der Arbeitsstelle, oder Fachbetrieb eingeschaltet');
    neu(G, 'g-leitungen', 'Lage von Strom-, Gas- und Wasserleitungen geklärt, bevor gebohrt oder geschlitzt wird');
    neu(G, 'g-hoehe', 'Leitern, Gerüste und Absturzstellen sind sicher');
    neu(G, 'g-abbruch', 'Abzubrechende Wände: Statik geklärt, Leitungen stillgelegt', S.walls.some((w) => w.bau === 'abbruch'));
    neu(G, 'g-schutz', 'Schutzausrüstung und geprüftes Werkzeug sind vorhanden');
    neu(G, 'g-bewohner', 'Bewohner informiert, empfindliche Geräte abgeschaltet');
    neu(G, 'g-notfall', 'Erste Hilfe und Notruf vor Ort geklärt, niemand arbeitet unbemerkt allein');
    return l;
  }
  if (art === 'daten') {
    const B = 'Besichtigen', kabel = (E.netzleitungen ?? []).flatMap((x) => datenkabel(E, x) ?? []), cu = kabel.filter((k) => !k.lwl), lwl = kabel.length > cu.length;
    neu(B, 'd-verlegung', 'Leitungen sind ohne Knick, Quetschung oder zu enge Biegung verlegt und zugentlastet');
    neu(B, 'd-trennung', 'Abstand oder Trennung zu Stromleitungen ist eingehalten', cu.length > 0);
    neu(B, 'd-auflegen', 'Adern sind auf Dosen und Patchfeldern nach demselben Schema aufgelegt', cu.length > 0);
    neu(B, 'd-schirm', 'Schirm ist an beiden Enden aufgelegt, Patchfelder liegen am Potentialausgleich', cu.some((k) => k.schirm && k.schirm !== 'utp'));
    neu(B, 'd-faser', 'Glasfaserstecker sind sauber und mit Schutzkappen versehen, Fasern sicher abgelegt', lwl);
    neu(B, 'd-beschriftung', 'Dosen, Leitungen und Ports sind beschriftet wie im Plan');
    return l;
  }
  if (!mitKreisen(art)) return l;
  const wieder = art === 'wiederholung';
  const B = 'Besichtigen', P = 'Erproben', bad = E.labels.some((x) => x.art === 'bad' || /\bbad|dusch|\bwc\b/i.test(x.name)), motor = E.devs.some((d) => d.t === 'big' && d.motor), fi = p.verteiler.some((v) => v.gruppen.some((g) => g.fi));
  neu(B, 'w-zustand', 'Keine Schäden, Verfärbungen durch Wärme, Feuchtigkeit oder starke Verschmutzung', wieder);
  neu(B, 'w-maengel', 'Mängel der letzten Prüfung sind beseitigt', wieder);
  neu(B, 'w-nutzung', 'Räume werden noch so genutzt wie geplant, nichts wurde unsachgemäß ergänzt', wieder);
  neu(B, 'b-auswahl', 'Betriebsmittel passen zum Einsatzort und sind unbeschädigt');
  neu(B, 'b-beruehren', 'Aktive Teile sind abgedeckt, Gehäuse vollständig');
  neu(B, 'b-leitungen', 'Leitungen sind richtig ausgewählt, verlegt und befestigt');
  neu(B, 'b-schutz', 'Schutzeinrichtungen sind wie geplant eingebaut und eingestellt');
  neu(B, 'b-leiter', 'Neutral- und Schutzleiter sind richtig gekennzeichnet und angeschlossen');
  neu(B, 'b-potential', 'Haupterdungsschiene und Potentialausgleich sind angeschlossen');
  neu(B, 'b-verbindung', 'Klemmstellen sind fest und zugänglich');
  neu(B, 'b-brand', 'Durchführungen sind verschlossen, wo Brandschutz es verlangt');
  neu(B, 'b-beschriftung', 'Stromkreise und Schutzeinrichtungen sind beschriftet, Pläne liegen vor');
  neu(B, 'b-bad', 'Bad: Schutzbereiche und Schutzarten sind eingehalten', bad);
  neu(B, 'b-aussen', 'Außenbereich und feuchte Räume: Schutzarten und Befestigung passen', E.labels.some((x) => x.art === 'aussen' || x.art === 'feucht') || [...p.umgebung.values()].some((u) => u.ip === '44'));
  neu(B, 'b-erd', 'Erdkabel: Tiefe, Schutz und Warnband vor dem Verfüllen geprüft', !wieder && !!E.trassen?.length);
  const energie = new Set(E.devs.flatMap((d) => (d.t === 'big' && d.energie ? [d.energie.art] : [])));
  neu(B, 'b-wallbox', 'Wallbox: Schutz gegen Gleichfehlerströme und Lastmanagement sind eingestellt', energie.has('wallbox'));
  neu(B, 'b-pv', 'Photovoltaik: Freischaltung, Gleichstromleitungen, Überspannungsschutz und Kennzeichnung geprüft', energie.has('pv'));
  neu(B, 'b-speicher', 'Speicher: Aufstellort, Kennzeichnung und Umschaltung geprüft', energie.has('speicher'));
  neu(B, 'b-unter', 'Unterverteiler sind richtig angeschlossen, Neutral- und Schutzleiter getrennt geführt', p.verteiler.length > 1);
  neu(B, 'b-motor', 'Motorschutz ist auf den Bemessungsstrom eingestellt', motor);
  neu(B, 'b-bestand', 'Übergänge zwischen neuer und vorhandener Anlage sind in Ordnung', !wieder && mitBestand(S));
  neu(P, 'e-fi', 'Prüftaste jedes Fehlerstrom-Schutzschalters löst aus', fi);
  neu(P, 'e-funktion', 'Schalter, Steckdosen und fest angeschlossene Geräte arbeiten wie vorgesehen');
  neu(P, 'e-schaltung', 'Schaltungen arbeiten von jeder Bedienstelle, Zeiten stimmen', E.gruppen.length > 0);
  neu(P, 'e-polaritaet', 'Einpolige Schalter unterbrechen den Außenleiter');
  neu(P, 'e-motor', 'Drehrichtung der Motoren stimmt', motor);
  return l;
}

export interface Kreiszeile {
  wurzel: number; nr: number; name: string; schutz: string; leitung: string; dreiphasig: boolean; fi: string;
  /** Höchste Schleifenimpedanz, bei der die Sicherung sofort auslöst; null ohne Angaben in der Regeldatei */
  zsMax: number | null; ik: number | null; duMax: number;
  /** Bemessungsfehlerstrom des FI in mA */
  fiStrom: number | null;
  /** Selektiver FI, Typ S */
  fiTraege?: true;
}
export function kreiszeilen(S: Projekt, p: Pruefung, r: Regeln): Kreiszeile[] {
  const E = ergebnisProjekt(S), ks = r.kurzschluss, fiVon = new Map<number, string>(), nr = new Map<number, number>(), traege = new Set<number>();
  for (const v of p.verteiler) {
    let n = 0;
    for (const g of v.gruppen) if (g.fi) { n++; for (const k of g.kreise) { fiVon.set(k.id, `${p.verteiler.length > 1 ? v.name + ', ' : ''}FI ${n}, ${zahlText(g.fi.In, 0)} A${g.fi.selektiv ? ', selektiv (S)' : ''}`); if (g.fi.selektiv) traege.add(k.id); nr.set(k.id, n); } }
  }
  return p.kreise.map((k) => {
    const geraete = k.kreis.abschnitte.map((a) => geraet(E, a.nach)!).filter((d) => d.t !== 'dose'), haupt = geraete.find((d) => d.t !== 'switch') ?? geraete[0];
    const raeume = [...new Set(geraete.map((d) => raumVon(E, d)?.name).filter((x) => x))], art = k.kennlinie ?? 'B', zu = k.kreis.speist != null, fi = fiVon.get(k.kreis.wurzel) ?? '';
    const Ia = ks ? k.In * (zu ? ks.ausloesefaktorSicherung : ks.ausloesefaktor[art]) : null;
    return {
      wurzel: k.kreis.wurzel, ...(traege.has(k.kreis.wurzel) ? { fiTraege: true as const } : {}), nr: k.kreis.nr + 1, dreiphasig: k.dreiphasig, fi, duMax: r.spannungsfall.grenzeProzent,
      name: (zu ? 'Zuleitung ' : '') + (haupt ? geraetName(haupt) : 'ohne Gerät') + (geraete.length > 1 ? ` +${geraete.length - 1}` : '') + (raeume.length ? ` (${raeume.join(', ')})` : ''),
      schutz: `${zu ? 'Sicherung' : art} ${zahlText(k.In, 0)} A`, leitung: `${p.adern.get(k.kreis.wurzel)?.verlegt.join(' + ') ?? (k.dreiphasig ? 5 : 3)} × ${zahlText(k.A).replace(',0', '')} mm²`,
      zsMax: Ia && ks ? r.spannung.einphasig / (Ia * ks.erwaermungsfaktor) : null, ik: Ia, fiStrom: fi && ks && !traege.has(k.kreis.wurzel) ? ks.fiFehlerstrom * 1000 : null,
    };
  });
}

/** Was an diesem Stromkreis zu messen ist */
export const messfelder = (k: Kreiszeile): Messgroesse[] => ['schutzleiter', 'isolation', 'schleife', 'kurzschluss', ...(k.fi ? (['fiZeit', 'fiStrom'] as const) : []), 'spannungsfall'];

/** Vergleich mit den Sollwerten. Das Urteil fällt immer die prüfende Person. */
export function messungPruefen(k: Kreiszeile, m: { werte: Record<string, number>; drehfeld?: string } | undefined, r: Regeln): Meldung[] {
  const w = m?.werte ?? {}, soll = r.pruefung, l: Meldung[] = [], z = (v: number) => zahlText(v, 2).replace(/,?0+$/, '');
  const pruefen = (g: Messgroesse, grenze: number | null | undefined, art: 'max' | 'min', stufe: Meldung['stufe'] = 'unzulaessig', zusatz = '') => {
    const v = w[g];
    if (v == null || grenze == null) return;
    if (art === 'max' ? v > grenze : v < grenze) l.push({ stufe, text: `${MESSUNGEN[g].name} ${z(v)} ${MESSUNGEN[g].einheit}, erwartet ${art === 'max' ? 'höchstens' : 'mindestens'} ${z(grenze)} ${MESSUNGEN[g].einheit}${zusatz}` });
  };
  const mitFi: [Meldung['stufe'], string] = k.fi ? ['pruefen', '. Die Sicherung löst nicht sofort aus, die Abschaltung übernimmt der FI.'] : ['unzulaessig', ''];
  pruefen('schutzleiter', soll?.schutzleiterOhm, 'max');
  pruefen('isolation', soll?.isolationMOhm, 'min');
  pruefen('schleife', k.zsMax, 'max', ...mitFi);
  pruefen('kurzschluss', k.ik, 'min', ...mitFi);
  // Selektive FI lösen verzögert und erst bei höherem Strom aus, dafür gibt es keinen hinterlegten Sollwert
  pruefen('fiZeit', k.fiTraege ? undefined : soll?.fiAusloesezeitMs, 'max');
  pruefen('fiStrom', k.fiStrom, 'max');
  pruefen('spannungsfall', k.duMax, 'max');
  if (m?.drehfeld === 'links') l.push({ stufe: 'pruefen', text: 'Drehfeld links' });
  return l;
}

/** Vorschlag für den Prüfumfang: bei Umbauten alle Stromkreise, an denen etwas neu ist oder ersetzt wird */
export function umfangVorschlag(S: Projekt, p: Pruefung, art: ProtokollArt = 'pruefung'): number[] {
  if (art === 'wiederholung' || !mitBestand(S)) return p.kreise.map((k) => k.kreis.wurzel);
  const E = ergebnisProjekt(S), leitung = new Map(E.cables.map((c) => [c.id, c])), neu = (s?: string) => !s || s === 'aendern';
  return p.kreise.filter((k) => {
    const v = geraet(E, k.kreis.verteiler);
    return (v && istVerteiler(v) && neu(v.status)) || k.kreis.abschnitte.some((a) => neu(leitung.get(a.leitung)?.status) || neu(geraet(E, a.nach)?.status));
  }).map((k) => k.kreis.wurzel);
}

/** Gleicher Inhalt, gleicher Text: Die Datenbank bewahrt die Reihenfolge der Felder nicht */
export const kanonisch = (v: unknown): unknown => (Array.isArray(v) ? v.map(kanonisch)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, kanonisch(x)])) : v);

/** Prüfsumme über alles, was im Dokument steht. Eine Unterschrift gilt nur für genau diesen Inhalt. */
export function inhaltSumme(S: Projekt, x: Protokoll, r: Regeln): string {
  // Strenges Lesen lässt auf Gerät und Server dieselben Felder übrig
  const { protokolle, ...rest } = projektLesen(JSON.parse(JSON.stringify({ ...S, protokolle: [x] }))), { unterschriften: _, ...inhalt } = protokolle![0];
  return sha256(JSON.stringify(kanonisch([rest, inhalt, r])));
}

export interface ProtokollStand { fehlt: string[]; punkte: Punkt[]; kreise: Kreiszeile[]; meldungen: Map<number, Meldung[]>; ungueltig: string[]; strecken: Strecke[]; datenmeldungen: Map<string, Meldung[]> }
export function protokollPruefen(S: Projekt, x: Protokoll, p: Pruefung, r: Regeln, heute = x.datum): ProtokollStand {
  const punkte = pruefpunkte(S, p, x.art), alle = mitKreisen(x.art) ? kreiszeilen(S, p, r) : [], kreise = alle.filter((k) => x.kreise?.includes(k.wurzel)), fehlt: string[] = [], meldungen = new Map<number, Meldung[]>(), datenmeldungen = new Map<string, Meldung[]>();
  const alleStrecken = x.art === 'daten' ? strecken(S, r) : [], gemessen = alleStrecken.filter((k) => x.strecken?.includes(k.k));
  for (const f of FELDER[x.art]) if (f.pflicht && (f.werte ? !f.werte.some((w) => w[0] === x.angaben[f.k]) : !x.angaben[f.k]?.trim())) fehlt.push(f.name);
  for (const f of FELDER[x.art]) if (f.art === 'datum' && x.angaben[f.k] && !istTag(x.angaben[f.k])) fehlt.push(`${f.name}: ein gültiges Datum`);
  for (const q of punkte) {
    const e = x.punkte[q.k];
    if (!e) fehlt.push(`${q.bereich}: ${q.text}`);
    else if (e.e !== 'ok' && !e.text?.trim()) fehlt.push(`Begründung zu „${q.text}“`);
  }
  const maengel = (x.maengel ?? []).filter((m) => m.text.trim());
  if (x.art === 'arbeit' && x.angaben.urteil === 'frei' && punkte.some((q) => x.punkte[q.k]?.e === 'mangel')) fehlt.push('Mit einem Mangel in der Liste darf die Arbeit nicht beginnen');
  if (istPruefung(x.art)) {
    if (mitKreisen(x.art) && !kreise.length) fehlt.push('Mindestens ein geprüfter Stromkreis');
    if (x.art === 'daten' && !gemessen.length) fehlt.push('Mindestens eine gemessene Strecke');
    if ((kreise.length < alle.length || gemessen.length < alleStrecken.length) && !x.angaben.nichtGeprueft?.trim()) fehlt.push(x.art === 'daten' ? 'Was nicht gemessen wurde' : 'Was nicht geprüft wurde');
    if (gemessen.some((k) => k.lwl) && !x.angaben.wellenlaenge?.trim()) fehlt.push('Glasfaser: Wellenlängen der Messung');
    if (!x.messgeraete?.length) fehlt.push('Verwendetes Messgerät');
    for (const k of kreise) {
      const m = x.messung?.[k.wurzel], leer = messfelder(k).filter((g) => m?.werte[g] == null).map((g) => MESSUNGEN[g].name), ms = messungPruefen(k, m, r);
      if (k.dreiphasig && !m?.drehfeld) leer.push('Drehfeld');
      meldungen.set(k.wurzel, ms);
      if (!m?.grund?.trim()) {
        if (leer.length) fehlt.push(`Stromkreis ${k.nr}: ${leer.join(', ')}, oder eine Begründung`);
        else if (ms.length) fehlt.push(`Stromkreis ${k.nr}: Bemerkung zur Abweichung`);
      }
    }
    for (const k of gemessen) {
      const m = x.messung?.[k.k], leer = streckeFehlt(k, m), ms = streckeBewerten(k, m);
      datenmeldungen.set(k.k, ms);
      if (!m?.grund?.trim()) {
        if (leer.length) fehlt.push(`Strecke ${k.nr}: ${leer.join(', ')}, oder eine Begründung`);
        else if (ms.length) fehlt.push(`Strecke ${k.nr}: Bemerkung zur Abweichung`);
      }
    }
    if (x.art === 'daten' && x.angaben.urteil === 'ohne' && [...datenmeldungen.values()].flat().some((m) => m.stufe === 'unzulaessig')) fehlt.push('Das Ergebnis „in Ordnung“ passt nicht zu einer Strecke mit Fehler');
    if (x.angaben.urteil === 'ohne' && Object.values(x.punkte).some((q) => q.e === 'mangel')) fehlt.push('Das Ergebnis ohne Mängel passt nicht zu einem Prüfpunkt mit Mangel');
  }
  if ((istPruefung(x.art) || x.art === 'abnahme') && ['mangel', 'eingeschraenkt'].includes(x.angaben.urteil) && !maengel.length) fehlt.push('Beschreibung der Mängel');
  if (x.korrektur && !x.korrektur.grund.trim()) fehlt.push('Grund der Korrektur');
  if (x.datum > heute) fehlt.push('Ein Datum, das nicht in der Zukunft liegt');
  const ungueltig: string[] = [];
  if (x.unterschriften?.length) {
    const summe = inhaltSumme(S, x, r);
    for (const u of x.unterschriften) if (u.summe !== summe) ungueltig.push(u.k);
  }
  for (const u of UNTERSCHRIFTEN[x.art]) {
    const da = x.unterschriften?.find((v) => v.k === u.k);
    if (!da) fehlt.push(`Unterschrift: ${u.name}`); else if (ungueltig.includes(u.k)) fehlt.push(`Neue Unterschrift, der Inhalt wurde geändert: ${u.name}`);
  }
  return { fehlt, punkte, kreise, meldungen, ungueltig, strecken: gemessen, datenmeldungen };
}

export const allesRechnen = (S: Projekt, r: Regeln) => { const E = ergebnisProjekt(S); return projektPruefen(E, wegeBerechnen(E), stromkreiseBilden(E), r); };
export const offenerRundgang = (S: Projekt) => rundgang(S).filter((p) => !p.fertig).map((p) => p.name);
