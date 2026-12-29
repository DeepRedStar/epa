/** Stromlaufplan einer Schaltgruppe in aufgelöster Darstellung: oben der Außenleiter, unten der Neutralleiter. */
import { imVerteiler, mitTaster, nurMelder, STEUERUNG } from '../modell/schaltung';
import type { Schaltgruppe } from '../modell/typen';
import { esc } from './hilfen';

const OBEN = 24, UNTEN = 316;
const linie = (...p: number[]) => `<path d="M${p.map((v, i) => (i && i % 2 === 0 ? 'L' : i ? ' ' : '') + v).join('')}"/>`;
const wort = (x: number, y: number, t: string, mitte = false) => `<text x="${x}" y="${y}"${mitte ? ' text-anchor="middle"' : ''}>${esc(t)}</text>`;
const punkt = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="2.5" fill="currentColor"/>`;
/** Schließer von y bis y+40 */
const kontakt = (x: number, y: number, name: string, taster = false) => linie(x, y, x, y + 10) + linie(x - 11, y + 12, x, y + 30) + linie(x, y + 30, x, y + 40) + (taster ? linie(x - 24, y + 20, x - 7, y + 20) + linie(x - 24, y + 14, x - 24, y + 26) : '') + wort(x + 8, y + 25, name);
const kasten = (x: number, y: number, name: string, innen = '') => `<rect x="${x - 17}" y="${y}" width="34" height="28" fill="none"/>` + (innen ? wort(x, y + 18, innen, true) : '') + (name ? wort(x + 22, y + 18, name) : '');
const lampe = (x: number, name: string, i: number) => linie(x, 236, x, 256) + `<circle cx="${x}" cy="268" r="12" fill="none"/>` + linie(x - 8, 260, x + 8, 276) + linie(x + 8, 260, x - 8, 276) + linie(x, 280, x, UNTEN) + wort(x + 15, 272 - (i % 2) * 14, name);
const last = (x: number, name: string, i: number) => linie(x, 236, x, 254) + kasten(x, 254, '') + linie(x, 282, x, UNTEN) + wort(x + 21, 272 - (i % 2) * 14, name);

/** `art` je Last: Leuchten bekommen ihr Zeichen, alles andere einen Kasten */
export function stromlaufPlan(g: Schaltgruppe, nr: string, sicherung: string, istLeuchte: (id: number) => boolean): string {
  const S = g.stellen.map((id, i) => ({ id, name: `S${i + 1}`, melder: !!g.melder?.includes(id) })), E = g.lasten.map((id, i) => ({ id, name: `E${i + 1}` }));
  const mitGeraet = !!g.steuerung || mitTaster(g.art) || !!g.dose, jalousie = g.art === 'jalousie';
  let h = '', x = 60;
  // Lasten nebeneinander unter einem gemeinsamen Punkt
  const lasten = (ab: number) => {
    const orte = E.map((_, i) => ab + i * 62);
    h += orte.map((o, i) => (istLeuchte(E[i].id) ? lampe : last)(o, E[i].name, i)).join('');
    if (orte.length > 1) h += linie(orte[0], 236, orte.at(-1)!, 236) + orte.slice(0, -1).map((o) => punkt(o, 236)).join('');
    x = Math.max(ab + 60, (orte.at(-1) ?? ab) + 70);
  };
  const zumMelder = (o: number, y: number, name: string) => linie(o, OBEN, o, y) + kasten(o, y, name, 'PIR') + linie(o - 17, y + 20, o - 28, y + 20, o - 28, UNTEN);
  if (jalousie) {
    // Zwei Wege, die sich gegenseitig ausschließen
    const aktor = !!g.steuerung || !!g.dose, y = aktor ? 110 : 60, name = aktor ? 'K1' : 'S1';
    if (aktor) { h += linie(60, OBEN, 60, 150) + kasten(60, 150, 'K1', 'Aktor') + linie(60, 178, 60, UNTEN); x = 200; } else x = 90;
    h += linie(x, OBEN, x, y - 10) + linie(x, y - 10, x + 70, y - 10) + kontakt(x, y - 10, '') + wort(x - 58, y + 15, `${name} Auf`) + kontakt(x + 70, y - 10, `${name} Ab`) + `<path d="M${x - 4} ${y + 9}H${x + 60}" stroke-dasharray="4 3"/>` + wort(x + 4, y - 16, 'gegeneinander verriegelt');
    h += linie(x, y + 30, x, 236) + linie(x + 70, y + 30, x + 70, 224, x + 12, 224, x + 12, 236) + `<circle cx="${x + 6}" cy="254" r="18" fill="none"/>` + wort(x + 6, 258, 'M', true) + wort(x + 30, 260, E.map((e) => e.name).join(', ')) + linie(x + 6, 272, x + 6, UNTEN);
    x += 160;
  } else if (mitGeraet) {
    const spule = 60 + Math.max(0, S.length - 1) * 64, funk = !!g.steuerung;
    if (funk) {
      S.forEach((s, i) => { h += kasten(60, 60 + i * 38, s.name, s.melder ? 'PIR' : 'T') + linie(43, 74 + i * 38, 26, 74 + i * 38); });
      if (S.length) h += `<path d="M26 74V${Math.max(210, 74 + (S.length - 1) * 38)}H143" stroke-dasharray="5 3"/>` + wort(60, 52, STEUERUNG[g.steuerung!], true);
      h += linie(160, OBEN, 160, 196) + kasten(160, 196, 'K1', g.dimmen ? 'Dim' : 'Akt') + linie(160, 224, 160, UNTEN) + linie(230, OBEN, 230, 90) + kontakt(230, 90, 'K1') + linie(230, 130, 230, 236);
      lasten(230);
    } else {
      S.forEach((s, i) => { const o = 60 + i * 64; h += s.melder ? zumMelder(o, 74, s.name) + linie(o, 102, o, 160) : linie(o, OBEN, o, 74) + kontakt(o, 74, s.name, mitTaster(g.art) || !!g.dimmen) + linie(o, 114, o, 160); });
      if (S.length) h += linie(60, 160, spule, 160) + linie(60, 160, 60, 196);
      const zeichen = g.dose ? (g.dimmen ? 'Dim' : 'Akt') : { stromstoss: g.dimmen ? 'Dim' : '⎍', treppe: 't', uhr: 'Uhr' }[g.art as 'uhr'];
      h += kasten(60, 196, '', zeichen) + wort(66, 238, 'K1') + linie(60, 224, 60, UNTEN);
      // Uhr und Treppenlicht brauchen auch ohne Taster Spannung
      if (g.art !== 'stromstoss' || g.dimmen || g.dose) h += linie(28, OBEN, 28, 206, 43, 206);
      const k = spule + 90;
      h += linie(k, OBEN, k, 90) + kontakt(k, 90, 'K1') + linie(k, 130, k, 236);
      lasten(k);
    }
  } else if (nurMelder(g)) {
    S.forEach((s, i) => { h += zumMelder(60 + i * 70, 90, s.name) + linie(60 + i * 70, 118, 60 + i * 70, 180); });
    const ende = 60 + (S.length - 1) * 70;
    h += linie(60, 180, ende, 180) + linie(ende, 180, ende, 236);
    lasten(ende);
  } else {
    // Bei vielen Schaltern rückt alles zusammen
    const n = S.length, hoehe = Math.min(70, 190 / Math.max(1, n)), k = hoehe / 70;
    let y = 40;
    h += linie(60, OBEN, 60, y);
    S.forEach((s, i) => {
      const erster = i === 0, letzter = i === n - 1;
      if (g.art === 'aus' || n < 2) h += kontakt(60, y, s.name) + (g.dimmen && erster ? linie(48, y + 30, 72, y + 8) : '') + linie(60, y + 40, 60, y + hoehe);
      else {
        const o = y + 8 * k, u = y + 40 * k;
        if (erster) h += linie(60, y, 60, o) + linie(60, o, 50, u) + linie(46, u, 46, y + hoehe) + linie(74, u, 74, y + hoehe) + (g.dimmen ? linie(44, u - 6, 70, o) : '');
        else if (letzter) h += linie(46, y, 46, o) + linie(74, y, 74, o) + linie(50, o, 60, u) + linie(60, u, 60, y + hoehe);
        else h += linie(46, y, 46, o, 74, u, 74, y + hoehe) + linie(74, y, 74, o, 46, u, 46, y + hoehe);
        h += wort(86, y + 28 * k, s.name);
      }
      y += hoehe;
    });
    h += linie(60, y, 60, 236);
    lasten(60);
  }
  const breite = Math.max(260, x + 10);
  return `<svg class="stromlauf" viewBox="0 0 ${breite} 334" style="max-width:${breite * 1.5}px" role="img" aria-label="Stromlaufplan"><g fill="none" stroke="currentColor" stroke-width="1.5">${linie(20, OBEN, breite - 10, OBEN)}${linie(20, UNTEN, breite - 10, UNTEN)}${h.replace(/<text[^]*?<\/text>/g, '')}</g><g fill="currentColor" font-size="12">${wort(4, OBEN - 9, `L, Stromkreis ${nr}${sicherung ? `, ${sicherung}` : ''}`)}${wort(4, UNTEN + 14, 'N')}${(h.match(/<text[^]*?<\/text>/g) ?? []).join('')}</g></svg>`;
}
export const stromlaufLegende = (g: Schaltgruppe, geraetOrtName: (id: number) => string) => [...g.stellen.map((id, i) => `S${i + 1} ${geraetOrtName(id)}`), ...g.lasten.map((id, i) => `E${i + 1} ${geraetOrtName(id)}`), ...(imVerteiler(g) ? ['K1 Gerät im Verteiler'] : g.dose ? ['K1 Aktor in der Dose von S1'] : [])];
