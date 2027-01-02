/** Unterlagen zum Drucken oder Speichern als PDF: Installationsplan, Verteilerplan, Materialliste. */
import { uebersichtBlaetter } from './uebersicht';
import { rohbauBlatt, streifenBlatt, tagebuchBlaetter, verzeichnisBlatt, wandBlaetter } from './baustelle';
import { hoeheVon } from '../modell/hoehen';
import { portBlaetter } from './netz';
import { systemName } from '../modell/smarthome';
import { istVerteiler } from '../modell/projekt';
import { umgebungVon } from '../modell/raumarten';
import { TIEFE } from '../modell/trassen';
import { angebotBlatt, aufmassBlatt } from './angebot';
import { einheitenTabelle } from './einheiten';
import { schutzInhalt } from './schutz';
import { etiketten, kabelBlaetter } from './kabel';
import { kanaeleSvg } from './grundriss';
import { FAMILIEN, familieVon, istBustaster, NETZ } from '../modell/netz';
import { netzSvg, netzSymbol } from './grundriss';
import type { NetzArt } from '../modell/typen';
import type { Geschoss, Punkt } from '../modell/typen';
import { BAU, blickSicht, mitBestand, type Blick } from '../modell/bestand';
import { bestandInhalt } from './bestand';
import { geschossSicht, steigpunkte } from '../modell/geschosse';
import { dicke } from '../modell/geometrie';
import { GERAETE } from '../modell/projekt';
import { gruppenVon, kennung, NACHLAUF, SCHALTER, schalterArt, SCHALTUNGEN, STEUERUNG, type SchalterArt } from '../modell/schaltung';
import { betrag, type Materialliste, type Position } from '../rechnen/material';
import type { VerteilerPruefung } from '../rechnen/pruefung';
import { aufnahme } from '../rechnen/motor';
import { relaisWort } from '../rechnen/schaltungen';
import { strom } from '../rechnen/stromkreis';
import { ENERGIE, nurErzeuger } from '../modell/energie';
import { ANLAUF, MOTORSCHUTZ } from '../modell/grossgeraete';
import { aufschrift, leiterText, platzieren, TE_FI, teKreis } from '../rechnen/verteiler';
import { $, esc, euro, farbe, kurz, meter, zahl } from './hilfen';
import { energieInhalt, hatEnergie } from './energie';
import { anschlussTabellen } from './anschluss';
import { geraetOrtName, stromlauf } from './schaltleiste';
import { BAUFARBE, statusZeichen, geraetSvg, GESCHALTET, ANTRIEB, QUELLEN, SCHALTER_SYMBOLE, leitungsZuege, raeumeSvg, STEIG, steigSvg, SYMBOLE, symbolOrt, waendeSvg, aussenSvg, einbautenSvg, trassenSvg } from './grundriss';
import { deckblatt, dokumentBlaetter } from './mappe';
import { kreisName } from './verteilerplan';
import { z } from './zustand';

const flaeche = $('ul');

/** Was gedruckt wird; Einkaufspreise nur auf ausdrücklichen Wunsch */
export const auswahlDruck = { plan: true, lage: true, verteiler: true, kabel: true, etiketten: false, bestand: true, anschluss: true, schaltungen: true, stromlauf: false, uebersicht: false, gross: true, energie: true, material: true, preise: false, angebot: false, aufmass: false, waende: false, rohbau: false, verzeichnis: false, baustelle: false, mappe: false };

export interface Blatt { titel: string; quer?: boolean; inhalt: string }

const MASSSTAEBE = [20, 25, 50, 75, 100, 150, 200, 250, 500, 1000];
/** Zeichenfläche in mm nach Abzug von Rand, Kopf, Legende und Fuß */
const FLAECHE = { hoch: [186, 200], quer: [273, 118] };
/** Benannte Seitenformate kann nicht jeder Browser drucken, dann bleibt alles hochkant. */
const QUER_MOEGLICH = CSS.supports('page', 'quer');

type KreisInfo = { nr: number; A: number; In: number };
/** Ein Blatt je Geschoss, von unten nach oben */
export const installationsplaene = (stromkreise: KreisInfo[]) => z.S.geschosse.filter((f) => z.S.walls.some((w) => w.g === f.id)).map((f) => installationsplan(f, stromkreise));
/** Eigener Plan je Geschoss, damit der Installationsplan lesbar bleibt */
/** Höhe, die in der Legende steht; nur Abweichungen stehen am Gerät */
const ueblich = (t: keyof typeof GERAETE) => (t === 'socket' ? hoeheVon(z.S, 'normal') : t === 'switch' ? hoeheVon(z.S, 'schalter') : GERAETE[t].hoehe);
export const netzplaene = () => z.S.geschosse.filter((f) => { const S = blickSicht(geschossSicht(z.S, f.id), 'ergebnis'); return S.netz?.length || S.netzleitungen?.some((l) => z.netzwege.get(l.id)?.g.includes(f.id)); }).map((f) => installationsplan(f, [], 'ergebnis', true));
const rueckbauplaene = () => z.S.geschosse.filter((f) => { const S = blickSicht(geschossSicht(z.S, f.id), 'rueckbau'); return S.devs.length || S.walls.some((w) => w.bau === 'abbruch') || S.cables.some((c) => leitungsZuege(z.S, f.id, c, z.wege.get(c.id), 0).length); }).map((f) => installationsplan(f, [], 'rueckbau'));

const mitLage = () => z.S.geschosse.filter((f) => z.S.labels.some((l) => l.g === f.id && l.art === 'aussen') || z.S.trassen?.some((t) => t.g === f.id));
export const hatLageplan = () => mitLage().length > 0;
/** Haus, Außenbereiche und Gräben mit dem, was draußen sitzt */
const lageplaene = () => mitLage().map((f) => installationsplan(f, [], 'ergebnis', false, true));

function installationsplan(f: Geschoss, stromkreise: KreisInfo[], blick: Blick = 'ergebnis', netz = false, lage = false): Blatt {
  const G = blickSicht(geschossSicht(z.S, f.id), blick);
  const S = lage ? { ...G, gruppen: [], cables: [], devs: G.devs.filter((d) => istVerteiler(d) || umgebungVon(z.S, d) === 'aussen') } : netz ? { ...G, trassen: [], cables: [], devs: G.devs.filter((d) => d.t === 'board' || istBustaster(z.S, d)) } : G, raus = blick === 'rueckbau', mehrere = z.S.geschosse.length > 1, ecken = S.walls.flatMap((w) => [w.a, w.b].map((p) => ({ p, d: dicke(w) / 2 })));
  if (!raus) for (const p of [...S.labels.flatMap((l): Punkt[] => (l.art === 'aussen' && l.r ? [[l.r[0], l.r[1]], [l.r[2], l.r[3]]] : [])), ...(S.trassen ?? []).flatMap((t) => [t.a, t.b])]) ecken.push({ p, d: 0 });
  const x0 = Math.min(...ecken.map((e) => e.p[0] - e.d)), x1 = Math.max(...ecken.map((e) => e.p[0] + e.d));
  const y0 = Math.min(...ecken.map((e) => e.p[1] - e.d)), y1 = Math.max(...ecken.map((e) => e.p[1] + e.d));
  const rand = 0.9, b = x1 - x0 + 2 * rand, h = y1 - y0 + 2 * rand;
  const passend = ([fb, fh]: number[]) => MASSSTAEBE.find((m) => (b * 1000) / m <= fb && (h * 1000) / m <= fh);
  const hoch = passend(FLAECHE.hoch), breit = QUER_MOEGLICH ? passend(FLAECHE.quer) : undefined, quer = (breit ?? Infinity) < (hoch ?? Infinity);
  const m = quer ? breit : hoch, [fb, fh] = quer ? FLAECHE.quer : FLAECHE.hoch;
  const mm = m ? 1000 / m : Math.min(fb / b, fh / h);
  /** Schriftgröße in Metern für eine feste Größe auf dem Papier */
  const pt = (n: number) => (n * 0.3528) / mm;

  const mass = (a: Punkt, c: Punkt, senkrecht: boolean) => {
    const t = pt(3), l = senkrecht ? c[1] - a[1] : c[0] - a[0], mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2;
    const enden = [a, c].map(([x, y]) => `M${x - t} ${y + t}L${x + t} ${y - t}`).join('');
    return `<path d="M${a}L${c}${enden}" stroke="var(--ink)" stroke-width="${pt(0.6)}" fill="none"/><text ${senkrecht ? `transform="translate(${mx - pt(3)} ${my}) rotate(-90)"` : `x="${mx}" y="${my - pt(3)}"`} text-anchor="middle" font-size="${pt(8)}" fill="var(--ink)">${meter(l)}</text>`;
  };
  const leitungen = S.cables.map((c) => {
    const nr = z.kreise.vonLeitung.get(c.id), weg = z.wege.get(c.id);
    return `<path d="${leitungsZuege(z.S, f.id, c, weg, nr).map((p) => 'M' + p.join('L')).join('')}" fill="none" stroke="${raus ? '#b3202c' : farbe(nr, '#7b878b')}" stroke-width="${pt(1.1)}" stroke-linejoin="round"${c.status === 'vermutet' ? ` stroke-dasharray="${pt(1)} ${pt(3)}"` : weg && !raus ? '' : ` stroke-dasharray="${pt(4)}"`}/>`;
  }).join('');
  const nummern = S.devs.map((d) => {
    const nr = z.kreise.vonGeraet.get(d.id), hoehe = d.t !== 'lamp' && d.t !== 'dose' && Math.abs(d.h - ueblich(d.t)) > 0.005 ? meter(d.h) : '', ip = raus ? '' : d.ip ?? z.pruefung?.umgebung.get(d.id)?.ip;
    const text = [nr == null || d.t === 'dose' ? '' : String(nr + 1), gruppenVon(S, d.id).map((g) => kennung(S, g)).join(' '), hoehe, ip && ip !== '20' ? 'IP' + ip : ''].filter(Boolean).join(' · ');
    if (!text) return '';
    const [x, y] = d.t === 'lamp' ? [d.x, d.y + 0.2 + pt(8)] : symbolOrt(S, d, 0.36 + pt(3));
    return `<text x="${x}" y="${y + pt(2.6)}" text-anchor="middle" font-size="${pt(7.5)}" font-weight="700" fill="${farbe(nr, 'var(--ink)')}" stroke="var(--paper)" stroke-width="${pt(2)}" paint-order="stroke">${text}</text>`;
  }).join('');
  const trassenText = (S.trassen ?? []).map((t) => `<text x="${(t.a[0] + t.b[0]) / 2}" y="${(t.a[1] + t.b[1]) / 2 - pt(3)}" text-anchor="middle" font-size="${pt(7.5)}" font-weight="700" fill="#6d4526" stroke="var(--paper)" stroke-width="${pt(2)}" paint-order="stroke">${meter(Math.hypot(t.a[0] - t.b[0], t.a[1] - t.b[1]))}, ${meter(t.tiefe ?? TIEFE)} tief${t.rohr ? ', Rohr' : ''}</text>`).join('');
  const nord = lage && z.S.nord != null ? `<span><svg viewBox="-12 -12 24 24" style="width:12mm;height:12mm" aria-hidden="true"><path transform="rotate(${z.S.nord})" d="M0-11L5 6 0 3-5 6z" fill="var(--ink)"/></svg>Norden</span>` : '';
  const zeichnung = `<svg class="zeichnung" style="width:${b * mm}mm;height:${h * mm}mm" viewBox="${x0 - rand} ${y0 - rand} ${b} ${h}" role="img" aria-label="Installationsplan">${raus ? '' : aussenSvg(S)}${waendeSvg(S)}${einbautenSvg(S, undefined)}${raus ? '' : trassenSvg(S)}${leitungen}${raeumeSvg(S)}${mehrere ? steigSvg(z.S) : ''}${S.devs.map((d) => geraetSvg(S, d, farbe(z.kreise.vonGeraet.get(d.id), 'var(--ink)')) + (raus ? statusZeichen(S, { ...d, status: 'rueckbau' }) : d.status === 'vermutet' ? statusZeichen(S, d) : '')).join('')}${raus || netz || lage ? '' : kanaeleSvg(S)}${lage ? trassenText : ''}${netz ? netzSvg(z.S, S, z.netzwege, f.id) : ''}${raus ? '' : nummern}${mass([x0, y0 - 0.45], [x1, y0 - 0.45], false)}${mass([x0 - 0.45, y0], [x0 - 0.45, y1], true)}</svg>`;

  const arten = (Object.keys(GERAETE) as (keyof typeof GERAETE)[]).filter((t) => S.devs.some((d) => d.t === t));
  const eintrag = (bild: string, name: string, h: number) => `<span><svg viewBox="-.34 -.3 .68 .6" fill="none" stroke="var(--ink)" stroke-width=".035" stroke-linecap="round" aria-hidden="true">${bild}</svg>${name}${h ? `, ${meter(h)}` : ''}</span>`;
  const schalter = new Set(S.devs.filter((d) => d.t === 'switch').map((d) => schalterArt(S, d.id)?.art ?? 'aus'));
  const quellen = (['pv', 'speicher'] as const).filter((a) => S.devs.some((d) => d.t === 'big' && d.energie?.art === a)).map((a) => eintrag(QUELLEN[a]!, ENERGIE[a], 0)).join('');
  const antrieb = S.devs.some((d) => d.t === 'big' && d.antrieb) ? eintrag(ANTRIEB, 'Antrieb für Rollladen oder Sonnenschutz', 0) : '';
  const legende = quellen + antrieb + arten.map((t) => (t === 'switch'
    ? (Object.keys(SCHALTER) as SchalterArt[]).filter((a) => schalter.has(a)).map((a) => eintrag(SCHALTER_SYMBOLE[a], SCHALTER[a], ueblich('switch'))).join('')
    : eintrag(SYMBOLE[t], GERAETE[t].name, ueblich(t)) + (t === 'socket' && S.devs.some((d) => d.t === 'socket' && gruppenVon(S, d.id).length) ? eintrag(SYMBOLE.socket + GESCHALTET, 'Steckdose, geschaltet', 0) : ''))).join('')
    + (Object.keys(BAU) as (keyof typeof BAU)[]).filter((k) => S.walls.some((w) => w.bau === k)).map((k) => `<span><i style="background:${BAUFARBE[k]}"></i>${BAU[k]}</span>`).join('')
    + (mehrere && steigpunkte(z.S).length ? `<span><svg viewBox="-.34 -.3 .68 .6" fill="none" stroke="var(--ink)" stroke-width=".035" stroke-linecap="round" aria-hidden="true"><circle r=".17"/>${STEIG}</svg>Steigpunkt in andere Geschosse</span>` : '');
  const hier = new Set(z.E.cables.filter((c) => leitungsZuege(z.S, f.id, c, z.wege.get(c.id), 0).length).map((c) => z.kreise.vonLeitung.get(c.id)));
  const netzteile = netz ? (Object.keys(NETZ) as NetzArt[]).filter((k) => S.netz?.some((n) => n.k === k)).map((k) => { const n = S.netz!.filter((x) => x.k === k); return `<span><svg viewBox="-.34 -.3 .68 .6" aria-hidden="true">${netzSymbol(k, FAMILIEN[NETZ[k].familie].farbe)}</svg>${NETZ[k].name}${n[0].h == null ? '' : `, ${[...new Set(n.map((x) => meter(x.h!)))].join(' und ')}`}</span>`; }).join('') : '';
  const netzarten = netz ? [...new Set((S.netzleitungen ?? []).map((l) => familieVon(z.S, l)))].map((k) => `<span><i style="background:${FAMILIEN[k].farbe}"></i>${FAMILIEN[k].leitung}</span>`).join('') : '';
  const kreise = stromkreise.filter((k) => !mehrere || hier.has(k.nr)).map((k) => `<span><i style="background:${farbe(k.nr, '')}"></i>${k.nr + 1}: ${kurz(k.A)} mm², ${kurz(k.In)} A</span>`).join('');
  return {
    titel: (lage ? 'Lageplan' : netz ? `Plan für ${S.netz?.some((n) => NETZ[n.k].familie === 'haupt') ? 'Hausanschluss, ' : ''}Daten, Bus und Melder` : raus ? 'Rückbauplan' : 'Installationsplan') + (mehrere ? ' ' + f.name : ''), quer,
    inhalt: `<p>${m ? `Maßstab 1:${m} bei A4 ohne Skalierung` : 'Ohne festen Maßstab'}. ${lage ? `Maße der Gräben: Länge und Tiefe. Der Plan zeigt nur Eingezeichnetes und ersetzt keine Auskunft über fremde Leitungen.${z.S.nord == null ? ' Die Nordrichtung ist nicht angegeben.' : ''}` : netz ? 'Ohne Stromkreise. Daten- und Antennenleitungen getrennt von Stromleitungen führen.' : raus ? 'Alle gezeigten Geräte und Leitungen werden ausgebaut, auch wenn an derselben Stelle Ersatz kommt. Gelb gestrichelte Wände werden abgebrochen. Vor Beginn freischalten.' : `Raumhöhe ${meter(f.H)}. Zahl am Gerät: Stromkreis, Buchstabe: Schaltung, dazu die Einbauhöhe, wenn sie von der Legende abweicht.${mitBestand(z.S) ? ' Gezeigt ist die Anlage nach den Arbeiten.' : ''}`}</p>${zeichnung}<div class="legende">${nord}${legende}${netzteile}</div><div class="legende">${kreise}${netzarten}</div>`,
  };
}

function verteilerplan(e: VerteilerPruefung): Blatt {
  const zu = e.zuleitung == null ? null : z.pruefung!.kreise[e.zuleitung], proReihe = z.regeln!.verteiler.teJeReihe;
  let fiNr = 0;
  const teile = e.gruppen.flatMap((g) => {
    const nr = g.fi ? ++fiNr : 0;
    return [
      ...(g.fi ? [{ te: TE_FI, oben: `FI ${nr}`, unten: `${kurz(g.fi.In)} A${g.fiArt ? ` Typ ${g.fiArt}` : ''}${g.fi.selektiv ? ' S' : ''}`, farbe: 'var(--ink)' }] : []),
      ...g.kreise.map((k) => ({ te: teKreis(k), oben: String(k.nr + 1), unten: aufschrift(k), farbe: farbe(k.nr, '') })),
    ];
  });
  teile.push(...e.relais.map((x) => ({ te: x.te, oben: x.kennung, unten: relaisWort(x.key), farbe: 'var(--mute)' })));
  const plaetze = platzieren(teile.map((t) => t.te), proReihe), reihen = Math.max(e.reihen, ...plaetze.map((p) => p.reihe + 1));
  const ansicht = `<svg class="schrank" viewBox="0 0 ${proReihe * 10 + 2} ${reihen * 27 + 1}" role="img" aria-label="Ansicht des Verteilers">${Array.from({ length: reihen }, (_, i) =>
    `<rect x="1" y="${i * 27 + 1}" width="${proReihe * 10}" height="24" fill="none" stroke="var(--line)" stroke-width=".4"/>`).join('')}${teile.map((t, i) => {
    const { reihe, te } = plaetze[i], x = te * 10 + 1, y = reihe * 27 + 1, b = t.te * 10, mitte = x + b / 2;
    return `<rect x="${x}" y="${y}" width="${b}" height="24" fill="var(--paper)" stroke="var(--ink)" stroke-width=".4"/><rect x="${x}" y="${y}" width="${b}" height="2" fill="${t.farbe}"/><text x="${mitte}" y="${y + 9}" text-anchor="middle" font-size="4.6" font-weight="700">${t.oben}</text><text x="${mitte}" y="${y + 20}" text-anchor="middle" font-size="3.4">${t.unten}</text>`;
  }).join('')}</svg>`;
  fiNr = 0;
  const zeilen = e.gruppen.map((g) => {
    const kopf = g.fi ? `FI ${++fiNr}, ${kurz(g.fi.In)} A, 4-polig${g.fiArt ? `, Typ ${g.fiArt}` : ''}${g.fi.selektiv ? ', selektiv (S)' : ''}` : 'Ohne FI';
    return `<tr class="zwischen"><th colspan="7" scope="rowgroup">${kopf}</th></tr>` + g.kreise.map((k) => {
      const p = z.pruefung!.kreise[k.nr];
      return `<tr><td>${k.nr + 1}</td><td>${esc(kreisName(k))}</td><td class="r">${aufschrift(k)}</td><td>${leiterText(k, e.leiter[k.id])}</td><td class="r">${z.pruefung!.adern.get(p.kreis.wurzel)!.verlegt.join(' + ')} × ${kurz(p.A)} mm²</td><td class="r">${zahl(p.Ib, 1)} A</td><td class="r">${zahl(p.duMax, 1)} %</td></tr>`;
    }).join('');
  }).join('');
  return {
    titel: 'Verteilerplan' + (z.pruefung!.verteiler.length > 1 ? ' ' + e.name : ''),
    inhalt: `${zu ? `<p>Zuleitung 5 × ${kurz(zu.A)} mm² vom Hauptverteiler, dort Nummer ${zu.kreis.nr + 1}. Vorsicherung ${kurz(zu.In)} A, Betriebsstrom ${zahl(zu.Ib, 1)} A, Spannungsfall ${zahl(zu.duMax, 1)} %.</p>` : ''}${ansicht}<table><thead><tr><th>Kreis</th><th>Verbraucher</th><th class="r">Sicherung</th><th>Außenleiter</th><th class="r">Leitung</th><th class="r">Betriebsstrom</th><th class="r">Spannungsfall</th></tr></thead><tbody>${zeilen}</tbody></table><p>Belastung: ${e.strom.map((s, i) => `L${i + 1} ${zahl(s, 1)} A`).join(', ')}. ${e.te} von ${e.reihen * proReihe} Teilungseinheiten belegt.${e.relais.length ? ` Schaltgeräte: ${e.relais.map((x) => `${x.kennung} ${esc(x.name)}`).join('; ')}.` : ''}${e.gruppen.some((g) => g.kreise.some((k) => k.zuleitung)) || zu ? ' Ob Vorsicherung und nachgeordnete Sicherungen selektiv auslösen, ist höchstens über die Nennströme verglichen.' : ''}</p>`,
  };
}

function schaltungsblatt(): Blatt {
  const p = z.pruefung!, name = (ids: number[]) => ids.map((id) => esc(geraetOrtName(id))).join('<br>') || 'fehlt';
  const zeilen = p.schaltungen.map((x) => {
    const g = x.gruppe, zusatz = [g.steuerung ? `über ${STEUERUNG[g.steuerung]}` : '', g.dose ? 'Aktor in der Dose der ersten Bedienstelle' : '', systemName(g), g.zentral ? 'mit Zentralsteuerung' : '', g.waechter ? 'mit Wind- oder Sonnenwächter' : '', g.dimmen ? 'dimmbar' : '', g.melder?.length ? `${g.melder.length} Bewegungsmelder` : '', g.uhr?.sonne ? 'nach Sonnenstand' : g.uhr?.an && g.uhr.aus ? `${g.uhr.an} bis ${g.uhr.aus} Uhr` : '', g.art === 'treppe' ? `Nachlauf ${kurz(g.zeit ?? NACHLAUF)} min` : '', g.halb?.length ? 'Doppeldosen: eine Hälfte immer an' : '', ...x.meldungen.filter((m) => m.stufe !== 'ok').map((m) => m.text)].filter(Boolean);
    return `<tr><td>${x.kennung}</td><td>${SCHALTUNGEN[g.art].name}</td><td>${name(g.stellen)}</td><td>${name(g.lasten)}</td><td>${x.kreis == null ? 'offen' : x.kreis + 1}</td><td>${zusatz.map(esc).join('<br>')}</td></tr>`;
  }).join('');
  return {
    titel: 'Schaltungen',
    inhalt: `<table><thead><tr><th>Nr.</th><th>Schaltung</th><th>Bedienstellen</th><th>Geschaltet</th><th>Kreis</th><th>Hinweise</th></tr></thead><tbody>${zeilen}</tbody></table><p>Die Buchstaben stehen im Installationsplan an den Geräten. Geklemmt wird ${z.S.klemmen === 'abzweig' ? 'in Abzweigdosen' : 'in tiefen Gerätedosen'}.</p>${p.ohneSchaltung.map((m) => `<p><b>${esc(m.text)}</b></p>`).join('')}`,
  };
}

/** Je Blatt höchstens vier Schaltungen */
function stromlaufBlaetter(): Blatt[] {
  const l = z.pruefung!.schaltungen.filter((x) => x.gruppe.lasten.length && (x.gruppe.stellen.length || x.gruppe.art === 'uhr')), blaetter: Blatt[] = [];
  for (let i = 0; i < l.length; i += 4) blaetter.push({ titel: 'Stromlaufpläne' + (l.length > 4 ? ` ${i / 4 + 1}` : ''), inhalt: `<div class="laufplaene">${l.slice(i, i + 4).map((x) => `<section><h3>Schaltung ${x.kennung}: ${SCHALTUNGEN[x.gruppe.art].name}</h3>${stromlauf(x)}</section>`).join('')}</div>` });
  return blaetter;
}

function grossblatt(): Blatt {
  const r = z.regeln!, w = (v: number | undefined, einheit = '') => (v == null ? 'offen' : kurz(v) + einheit);
  const zeilen = z.E.devs.flatMap((d) => {
    if (d.t !== 'big') return [];
    const P = aufnahme(d, r) ?? r.annahmeLeistung.big, m = d.motor, nr = z.kreise.vonGeraet.get(d.id), kreis = nr == null ? undefined : z.pruefung!.kreise[nr];
    const angaben = [
      nurErzeuger(d) ? 'speist ein' : '', d.p == null && m?.I == null ? 'Leistung angenommen' : '', d.eigen ? 'eigener Stromkreis' : '', d.fi ? `FI Typ ${d.fi}` : '',
      m ? `Motor: ${w(d.p, ' W')} an der Welle, cos φ ${w(d.cos)}, η ${w(m.eta)}, Bemessungsstrom ${w(m.I, ' A')}, Anlaufstrom ${m.k == null ? 'offen' : kurz(m.k) + '-fach'}` : '',
      m ? `Anlauf: ${ANLAUF[m.start ?? 'direkt']}. Schutz: ${m.schutz ? MOTORSCHUTZ[m.schutz] : 'offen'}` : '',
    ].filter(Boolean);
    return [`<tr><td>${esc(geraetOrtName(d.id))}${d.typ ? `<br><small>${esc(d.typ)}</small>` : ''}</td><td>${['ein', 'zwei', 'drei'][(d.ph ?? 1) - 1]}phasig, ${d.steck ? 'Steckdose' : 'fest'}</td><td class="r">${kurz(Math.round(P))} W</td><td class="r">${zahl(strom({ name: '', art: 'big', p: P, ph: d.ph, cos: d.cos }, r), 1)} A</td><td>${kreis ? `${nr! + 1}, ${aufschrift(kreis).replace(' ', '\u00a0')}` : 'offen'}</td><td>${angaben.map(esc).join('<br>')}</td></tr>`];
  }).join('');
  return {
    titel: 'Großverbraucher',
    inhalt: `<table><thead><tr><th>Gerät</th><th>Anschluss</th><th class="r">Aufnahme</th><th class="r">Strom</th><th>Kreis</th><th>Angaben</th></tr></thead><tbody>${zeilen}</tbody></table><p>Maßgeblich sind Typenschild und Anleitung des Herstellers.</p>`,
  };
}

export function materialblatt(m: Materialliste, preise: boolean): Blatt {
  const spalten = preise ? 5 : 3, zeilen: string[] = [];
  let gruppe = '';
  for (const p of m.positionen) {
    if (p.gruppe !== gruppe) zeilen.push(`<tr class="zwischen"><th colspan="${spalten}" scope="rowgroup">${(gruppe = p.gruppe)}</th></tr>`);
    zeilen.push(`<tr><td>${esc(p.name)}</td><td class="r">${p.menge}</td><td>${p.einheit}</td>${preise ? `<td class="r">${p.preis == null ? 'offen' : euro(p.preis)}</td><td class="r">${p.preis == null ? '' : euro(betrag(p))}</td>` : ''}</tr>`);
  }
  const summe = preise ? `<tfoot><tr><th colspan="4" scope="row">Summe netto, ohne Umsatzsteuer${m.ohnePreis ? `, ${m.ohnePreis} ${m.ohnePreis === 1 ? 'Position' : 'Positionen'} ohne Preis` : ''}</th><td class="r"><b>${euro(m.summe)}</b></td></tr></tfoot>` : '';
  return {
    titel: 'Materialliste',
    inhalt: `<table><thead><tr><th>Material</th><th class="r">Menge</th><th>Einheit</th>${preise ? '<th class="r">Einzelpreis</th><th class="r">Betrag</th>' : ''}</tr></thead><tbody>${zeilen.join('')}</tbody>${summe}</table>${m.hinweise.map((h) => `<p><b>${esc(h)}</b></p>`).join('')}<p>Leitungen mit ${kurz(z.S.waste)} % Zuschlag, auf ganze Meter gerundet. Abzweigdosen nur, soweit im Plan gesetzt. ${mitBestand(z.S) ? 'Vorhandenes, das bleibt, ist nicht enthalten. ' : ''}Nicht enthalten: Klemmen, Rohre, Befestigung, Rahmen und die Großgeräte selbst. Auslösecharakteristik und Fehlerstrom der Schutzgeräte legt die Elektrofachkraft fest.</p>`,
  };
}

export const warntext = (platzhalter: boolean, richtwerte = false) => richtwerte
  ? 'Mit Richtwerten berechnet, die nicht in jedem Fall VDE-konform sind. Nicht zur Ausführung geeignet.' : platzhalter
  ? 'Mit erfundenen Platzhalterwerten berechnet. Nicht zur Ausführung geeignet.' : 'Vor der Ausführung durch eine Elektrofachkraft zu prüfen.';

/** `links` und `rechts` stehen in der Fußzeile und sind bereits HTML */
export const blaetterHtml = (blaetter: Blatt[], warnung: string, links: string, rechts?: string) => blaetter.map((b, i) =>
  `<article class="blatt${b.quer ? ' quer' : ''}"><header><div><h2>${esc(b.titel)}</h2><b>${esc(z.S.name)}</b></div><div>${esc(z.S.kunde ?? '')}<br>${esc(z.S.adresse ?? '')}</div></header><p class="achtung">${warnung}</p>${b.inhalt}<footer><span>${links}</span><span>${rechts ?? `Unterlage ${i + 1} von ${blaetter.length}`}</span></footer></article>`).join('');

export function unterlagenZeichnen() {
  if (z.step !== 'unterlagen') return;
  const { material, pruefung, verteiler, regeln } = z;
  if (!material || !pruefung || !verteiler || !regeln) { flaeche.innerHTML = `<p>${esc(z.regelFehler || 'Regeldatei wird geladen …')}</p>`; return; }
  const blaetter = [
    ...(auswahlDruck.plan ? installationsplaene(pruefung.kreise.map((k) => ({ nr: k.kreis.nr, A: k.A, In: k.In }))) : []),
    ...(auswahlDruck.waende ? wandBlaetter() : []),
    ...(auswahlDruck.rohbau ? [rohbauBlatt()] : []),
    ...(auswahlDruck.lage ? lageplaene() : []),
    ...(auswahlDruck.plan ? netzplaene() : []),
    ...(auswahlDruck.bestand && mitBestand(z.S) ? [...rueckbauplaene(), { titel: 'Bestand und Befunde', inhalt: bestandInhalt() }] : []),
    ...(auswahlDruck.verteiler ? pruefung.verteiler.map(verteilerplan) : []),
    ...(auswahlDruck.uebersicht ? uebersichtBlaetter(QUER_MOEGLICH) : []),
    ...(auswahlDruck.verzeichnis ? pruefung.verteiler.map(verzeichnisBlatt) : []),
    ...(auswahlDruck.verzeichnis && !auswahlDruck.mappe && pruefung.verteiler.length ? [streifenBlatt(pruefung.verteiler, QUER_MOEGLICH)] : []),
    ...(auswahlDruck.anschluss && z.S.anschluss && pruefung.anschluss ? [{ titel: 'Hausanschluss', inhalt: anschlussTabellen(z.S.anschluss) }] : []),
    ...(auswahlDruck.anschluss && pruefung.einheiten ? [{ titel: 'Wohnungen und Zähler', inhalt: einheitenTabelle() + pruefung.einheiten.meldungen.filter((m) => m.stufe !== 'ok').map((m) => `<p>${esc(m.text)}</p>`).join('') }] : []),
    ...(auswahlDruck.anschluss && z.E.schutz ? [{ titel: 'Erdung und Schutzgeräte', inhalt: schutzInhalt() }] : []),
    ...(auswahlDruck.schaltungen && pruefung.schaltungen.length ? [schaltungsblatt()] : []),
    ...(auswahlDruck.stromlauf ? stromlaufBlaetter() : []),
    ...(auswahlDruck.gross && z.E.devs.some((d) => d.t === 'big') ? [grossblatt()] : []),
    ...(auswahlDruck.energie && hatEnergie() ? [{ titel: 'Energie und Anmeldungen', inhalt: energieInhalt() }] : []),
    ...(auswahlDruck.kabel ? [...kabelBlaetter(), ...portBlaetter()] : []),
    ...(auswahlDruck.material ? [materialblatt(material, auswahlDruck.preise)] : []),
    ...(auswahlDruck.angebot ? [angebotBlatt(material)] : []),
    ...(auswahlDruck.aufmass ? [aufmassBlatt(material)] : []),
    ...(auswahlDruck.baustelle ? tagebuchBlaetter() : []),
    ...(auswahlDruck.etiketten ? etiketten() : []),
  ];
  if (auswahlDruck.mappe) blaetter.unshift(deckblatt(blaetter));
  const offen = [...pruefung.kreise, ...pruefung.verteiler, ...pruefung.schaltungen, ...pruefung.ohneSchaltung, ...(pruefung.anschluss ? [pruefung.anschluss] : [])].some((x) => x.stufe !== 'ok') || material.hinweise.length > 0;
  const warnung = [
    warntext(regeln.platzhalter, regeln.richtwerte),
    offen ? 'Die Planung enthält offene Prüfhinweise.' : '',
  ].filter(Boolean).join(' ');
  const datum = new Date().toLocaleDateString('de-DE');
  const fassung = regeln.stand ? `. Regeldatei vom ${regeln.stand.split('-').reverse().join('.')}` : '';
  flaeche.innerHTML = blaetterHtml(blaetter, warnung, `Erstellt von ${esc(z.konto?.name ?? '')} am ${datum}${fassung}`) + (auswahlDruck.mappe ? dokumentBlaetter() : '')
    || '<p>Wählen Sie rechts mindestens eine Unterlage aus.</p>';
  vorschauAnpassen();
}

/** Verkleinert die Vorschau auf schmalen Bildschirmen; gedruckt wird immer in echter Größe. */
export function vorschauAnpassen() {
  const breite = Math.max(...[...flaeche.querySelectorAll<HTMLElement>('.blatt')].map((b) => (b.classList.contains('quer') ? 297 : 210)), 210) * (96 / 25.4);
  flaeche.style.setProperty('--zoom', String(Math.min(1, Math.max(0.2, (flaeche.clientWidth - 32) / breite))));
}

export function drucken(titelZusatz = 'Unterlagen') {
  // Ein Prüfbogen kann übrig sein, wenn der Browser das Ende des Druckens nicht meldet
  document.getElementById('bogen')?.remove();
  const titel = document.title;
  // Der Seitentitel wird zum vorgeschlagenen Dateinamen
  document.title = `${z.S.name} – ${titelZusatz}`;
  addEventListener('afterprint', () => { document.title = titel; }, { once: true });
  print();
}

export const preisFelder = (ps: Position[]) => ps.map((p) =>
  `<label>${esc(p.name)}, ${p.menge} ${p.einheit}<input id="pr-${esc(p.key)}" data-preis="${esc(p.key)}" type="number" inputmode="decimal" min="0" max="100000" step=".01" value="${p.preis ?? ''}" placeholder="€ je ${p.einheit === 'm' ? 'Meter' : 'Stück'}"></label>`).join('');
