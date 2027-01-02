/** Zeichnet den einpoligen Stromlaufplan der Anlage, alle Maße in mm auf dem Papier. */
import { stromlaufBlaetterBauen, umbrechen, type EinspeisungBlatt, type Gruppe, type Pfad, type Stromlaufblatt, type VerteilerBlatt, type Verweis } from '../rechnen/uebersicht';
import { kreisText } from './baustelle';
import { esc, farbe } from './hilfen';
import type { Blatt } from './unterlagen';
import { z } from './zustand';

const RAND = 24, SPALTE = 20, SAMMEL = 9, FI = 15, GRUPPE = 33, LS = 37, GERAET = 52, PFEIL = 76, TABELLE = 80;
const strich = (d: string, mehr = '') => `<path d="${d}" fill="none" stroke="var(--ink)" stroke-width=".35"${mehr}/>`;
const wort = (x: number, y: number, t: string, { mitte = false, fett = false, gr = 2.6 } = {}) => `<text x="${x}" y="${y}" font-size="${gr}"${mitte ? ' text-anchor="middle"' : ''}${fett ? ' font-weight="700"' : ''}>${esc(t)}</text>`;
const worte = (x: number, y: number, l: string[], o: Parameters<typeof wort>[3] = {}) => l.map((t, i) => wort(x, y + i * 3.2, t, o)).join('');
const punkt = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r=".7" fill="var(--ink)"/>`;
const kasten = (x: number, y: number, b: number, h: number, t = '') => `<rect x="${x - b / 2}" y="${y}" width="${b}" height="${h}" fill="var(--paper)" stroke="var(--ink)" stroke-width=".35"/>` + (t ? wort(x, y + h / 2 + 0.9, t, { mitte: true, gr: 2.4 }) : '');
const verweis = (v: Verweis) => `Blatt ${v.blatt}${v.pfad ? `, Pfad ${v.pfad}` : ''}`;
const pfeil = (x: number, y: number, hoch = false) => `<path d="M${x - 1.2} ${y}h2.4L${x} ${y + (hoch ? -2.6 : 2.6)}z" fill="var(--ink)"/>`;
/** Schaltkontakt mit Kreuz: Leitungsschutzschalter */
const schalter = (x: number, y: number) => strich(`M${x} ${y}v3M${x - 1} ${y + 2}l2 2M${x + 1} ${y + 2}l-2 2M${x - 3.4} ${y + 4}L${x} ${y + 9.5}V${y + 12}`);
/** FI: Kontakt und Summenstromwandler um den Leiter */
const fiSchalter = (x: number, y: number) => strich(`M${x} ${y}v3M${x - 3.4} ${y + 3.5}L${x} ${y + 9}V${y + 15}M${x - 1.8} ${y + 6}H${x - 6}V${y + 12}h3`) + `<ellipse cx="${x}" cy="${y + 12}" rx="3" ry="1.3" fill="none" stroke="var(--ink)" stroke-width=".35"/>`;
const sicherung = (x: number, y: number) => strich(`M${x} ${y}v12`) + `<rect x="${x - 1.5}" y="${y + 2}" width="3" height="8" fill="none" stroke="var(--ink)" stroke-width=".35"/>`;
const erde = (x: number, y: number) => strich(`M${x} ${y}v3M${x - 3} ${y + 3}h6M${x - 2} ${y + 4}h4M${x - 1} ${y + 5}h2`);

const mitteVon = (i: number) => RAND + i * SPALTE + SPALTE / 2;

/** Tabelle unter der Zeichnung: links die Zeilennamen, je Spalte ein Pfad */
function tabelle(kopf: [string, number][], spalten: string[][], breite: number): string {
  const hoehe = kopf.reduce((s, [, h]) => s + h, 0), zeichen = Math.floor((breite - 1) / 1.35), ganz = RAND + spalten.length * breite;
  let y = TABELLE, h = '';
  kopf.forEach(([name, zh], j) => {
    h += strich(`M0 ${y}H${ganz}`) + wort(1, y + 3.4, name, { gr: 2.5 });
    spalten.forEach((s, i) => { h += worte(RAND + i * breite + 1, y + 3.4, umbrechen(s[j], zeichen, Math.floor(zh / 3.2)), { gr: 2.4, fett: j === 0 }); });
    y += zh;
  });
  return h + strich(`M0 ${y}H${ganz}`) + [0, ...spalten.map((_, i) => RAND + i * breite), ganz].map((x) => strich(`M${x} ${TABELLE}v${hoehe}`)).join('');
}

function gruppeZeichnen(g: Gruppe, pfade: Pfad[]): string {
  if (!g.fi) return pfade.map((x, i) => {
    const m = mitteVon(i);
    if (i < g.von || i > g.bis) return '';
    // Eine Wohnung hängt an ihrem eigenen Zähler, nicht an der Sammelschiene
    return x.zaehler ? pfeil(m, LS - 6) + strich(`M${m} ${LS - 4}V${LS}`) + worte(m - SPALTE / 2 + 1, LS - 15, umbrechen(`Zähler ${x.zaehler.name}, Blatt ${x.zaehler.blatt}`, 13, 3), { gr: 2.4 }) : punkt(m, SAMMEL) + strich(`M${m} ${SAMMEL}V${LS}`);
  }).join('');
  const a = mitteVon(g.von), b = mitteVon(g.bis);
  return (g.davor ? wort(a - 8, GRUPPE - 2, `${g.fi[0]}, von Blatt ${g.davor}`, { gr: 2.4 }) + strich(`M${a - 8} ${GRUPPE}H${a}`)
    : punkt(a, SAMMEL) + strich(`M${a} ${SAMMEL}V${FI}`) + fiSchalter(a, FI) + strich(`M${a} ${FI + 15}V${GRUPPE}`) + wort(a + 4, FI + 3, g.fi[0], { fett: true }) + worte(a + 4, FI + 6.2, g.fi.slice(1)))
    + strich(`M${a} ${GRUPPE}H${b + (g.danach ? 8 : 0)}`, '') + (g.danach ? wort(b - 4, GRUPPE - 2, `weiter Blatt ${g.danach}`, { gr: 2.4 }) : '')
    + pfade.map((_, i) => (i < g.von || i > g.bis ? '' : punkt(mitteVon(i), GRUPPE) + strich(`M${mitteVon(i)} ${GRUPPE}V${LS}`))).join('');
}

function pfadZeichnen(x: Pfad, i: number): string {
  const m = mitteVon(i);
  if (x.art === 'leer') return '';
  if (x.art === 'schutz') return sicherungslos(m) + kasten(m, GERAET, 8, 8, 'ÜS') + strich(`M${m} ${GERAET + 8}v4`) + erde(m, GERAET + 12);
  if (x.art === 'netzteil') return sicherungslos(m) + kasten(m, GERAET, 10, 8, 'Bus');
  let y = LS + 12, h = schalter(m, LS) + wort(m + 2.2, LS + 5, `F${x.nr}`, { fett: true }) + wort(m + 2.2, LS + 8.5, x.sicherung);
  for (const g of x.geraete) { h += strich(`M${m} ${y}v1.4`) + kasten(m, y + 1.4, 9, 5.2, g); y += 6.6; }
  h += strich(`M${m} ${y}V${PFEIL}`);
  return h + `<path d="M${m} ${y + 0.6}V${PFEIL}" stroke="${farbe(x.nr! - 1, '')}" stroke-width=".9" fill="none"/>` + (x.speist === 'nur' ? '' : pfeil(m, PFEIL)) + (x.speist ? pfeil(m, PFEIL - 1, true) + wort(m + 2, PFEIL - 1, 'speist ein', { gr: 2.2 }) : '');
}
const sicherungslos = (m: number) => strich(`M${m} ${LS}V${GERAET}`);

function verteilerSvg(b: VerteilerBlatt): string {
  const ende = RAND + b.pfade.length * SPALTE;
  return strich(`M2 ${SAMMEL}H${ende + (b.danach ? 4 : 0)}`, ' style="stroke-width:.8"') + wort(RAND, SAMMEL - 3, z.E.anschluss?.ph === 1 ? 'L1 N PE' : 'L1 L2 L3 N PE', { fett: true }) + pfeil(3, SAMMEL - 3.4)
    + worte(1, SAMMEL + 5, [...b.von.flatMap((t) => umbrechen(t, 17, 3)), ...(b.quelle ? umbrechen(`von ${verweis(b.quelle)}`, 17, 2) : [])], { gr: 2.4 }) + (b.danach ? wort(ende - 18, SAMMEL - 3, `weiter Blatt ${b.danach}`) : '')
    + b.gruppen.map((g) => gruppeZeichnen(g, b.pfade)).join('') + b.pfade.map(pfadZeichnen).join('')
    + tabelle([['Pfad', 4.6], ['Stromkreis', 4.6], ['Sicherung', 4.6], ['Außenleiter', 4.6], ['Leitung', 4.6], ['Länge bis Ende', 4.6], ['Schaltgeräte', 7.4], ['Ziel', 13.6]],
      b.pfade.map((x, i) => [String(i + 1), x.nr == null ? '' : String(x.nr), x.sicherung, x.leiter, x.leitung, x.laenge, x.schaltgeraete, x.nach ? `Blatt ${x.nach.blatt}: ${x.nach.name}` : x.ziel]), SPALTE);
}

function einspeisungSvg(b: EinspeisungBlatt): string {
  const breite = SPALTE * 2, x0 = RAND + breite / 2, orte = b.abzweige.map((_, i) => RAND + i * breite + breite / 2), ende = orte.at(-1)!;
  return (b.davor ? wort(2, GRUPPE - 2, `von Blatt ${b.davor}`) + strich(`M2 ${GRUPPE}H${x0}`) : wort(x0 - 2, 3.5, 'Netz', { fett: true }) + pfeil(x0, 5) + strich(`M${x0} 7.6V10`) + sicherung(x0, 10) + strich(`M${x0} 22V${GRUPPE}`) + worte(x0 + 5, 12, b.angaben)
    + strich(`M8 ${GRUPPE}H${x0}`) + erde(8, GRUPPE) + worte(1, GRUPPE + 9, umbrechen(b.erdung, 16, 3), { gr: 2.4 }))
    + strich(`M${x0} ${GRUPPE}H${ende + (b.danach ? 12 : 0)}`) + (b.danach ? wort(ende - 6, GRUPPE - 2, `weiter Blatt ${b.danach}`) : '')
    + b.abzweige.map((a, i) => { const m = orte[i]; return punkt(m, GRUPPE) + strich(`M${m} ${GRUPPE}V${LS}`) + schalter(m, LS) + wort(m + 3, LS + 6, `Schutz ${a.schutz}`) + strich(`M${m} ${LS + 12}v5`) + kasten(m, LS + 17, 11, 9, 'kWh') + strich(`M${m} ${LS + 26}V${PFEIL}`) + pfeil(m, PFEIL); }).join('')
    + tabelle([['Anlage', 4.6], ['Zähler', 7.4], ['Schutz davor', 4.6], ['Geht nach', 14]], b.abzweige.map((a) => [a.name, a.zaehler, a.schutz, a.ziele.map((t) => `${t.name}, ${verweis(t.ort)}`).join('; ') || 'noch kein Verteiler']), breite);
}

/** Schriftfeld unten auf jedem Blatt */
const schriftfeld = (b: Stromlaufblatt, von: number, datum: string) => `<table class="schriftfeld"><tbody><tr>${([['Projekt', z.S.name], ['Anlagenteil', b.name], ['Erstellt', [z.konto?.name, datum].filter(Boolean).join(', ')], ['Geprüft, Datum', ''], ['Blatt', `${b.nr} von ${von}`]]).map(([k, w]) => `<td><small>${k}</small><br>${esc(w)}</td>`).join('')}</tr></tbody></table>`;

export function uebersichtBlaetter(quer: boolean): Blatt[] {
  const spalten = quer ? 12 : 8, breite = RAND + spalten * SPALTE + 1, hoehe = (b: Stromlaufblatt) => (b.art === 'einspeisung' ? 111.5 : 129.5);
  const l = stromlaufBlaetterBauen(z.E, z.pruefung!, z.kreise, (k) => { const t = kreisText(k); return [t.was, t.wo].filter(Boolean).join(', '); }, spalten), datum = new Date().toLocaleDateString('de-DE');
  return l.map((b) => ({
    titel: `Stromlaufplan, Blatt ${b.nr}: ${b.name}`, quer,
    inhalt: `<svg class="uebersicht" viewBox="-.5 0 ${breite} ${hoehe(b)}" style="width:${breite}mm" role="img" aria-label="Stromlaufplan ${esc(b.name)}, Blatt ${b.nr}">${b.art === 'einspeisung' ? einspeisungSvg(b) : verteilerSvg(b)}</svg>${schriftfeld(b, l.length, datum)}`
      + (b.nr === 1 ? '<p>Einpolig aus der Planung erzeugt. Ersetzt keinen allpoligen Schaltplan und keinen Klemmenplan. ÜS: Überspannungsschutz, AFDD: Brandschutzschalter, Q: Vorrangschaltung, K: Schaltgerät.</p>' : ''),
  }));
}
