/** KNX-Gruppenadressen im Schritt „Unterlagen“ und als Blatt */
import { adressText, dptText, istKnx, KNX_GRUPPEN, KNX_MAX, knxFestschreiben, knxFreigeben, knxPlan } from '../modell/knx';
import { bauart } from '../modell/smarthome';
import { etsXml } from '../rechnen/ets';
import { esc, toast } from './hilfen';
import { speichern } from './kabel';
import type { Blatt } from './unterlagen';
import { aendern, z } from './zustand';

export const hatKnx = () => z.E.gruppen.some(istKnx);
const voll = (n: number) => (n ? `Für ${n} ${n === 1 ? 'Schaltung' : 'Schaltungen'} ist keine Adresse mehr frei, möglich sind ${KNX_MAX}.` : '');

export function knxFelder(): string {
  const offen = z.E.gruppen.filter((g) => bauart(g) && !g.system).length;
  if (!hatKnx()) return offen ? '<p class="note">Gruppenadressen für die ETS gibt es, sobald bei den Schaltungen das System KNX gewählt ist.</p>' : '';
  const p = knxPlan(z.E), fest = z.S.gruppen.some((g) => g.knx != null);
  return `<h3>KNX-Gruppenadressen</h3><button class="wide" data-kabelact="knx">Gruppenadressen für die ETS speichern</button>`
    + (fest ? '<button class="wide" data-kabelact="knxneu">Adressen neu vergeben</button>' : '')
    + `<p class="note">${p.adressen.length} Adressen für ${p.nummern.size} ${p.nummern.size === 1 ? 'Schaltung' : 'Schaltungen'}. ${p.vorlaeufig ? 'Beim Speichern werden sie festgeschrieben und bleiben auch nach Planänderungen gleich.' : 'Die Adressen sind festgeschrieben.'} In der ETS: Gruppenadressen importieren, im Projekt mit dreistufigen Adressen.</p>`
    + (offen ? `<p class="note">${offen} Smart-Home-${offen === 1 ? 'Schaltung hat' : 'Schaltungen haben'} noch kein System und ${offen === 1 ? 'fehlt' : 'fehlen'} hier.</p>` : '') + (p.ohneNummer ? `<p class="note"><b>${voll(p.ohneNummer)}</b></p>` : '');
}
export function knxKlick(was: 'knx' | 'knxneu') {
  if (was === 'knxneu') { aendern(() => knxFreigeben(z.S)); return toast('Die Adressen werden neu gezählt. Eine schon programmierte ETS passt dann nicht mehr. Mit „Rückgängig“ nehmen Sie das zurück.', 8000); }
  const p = knxPlan(z.E);
  if (!p.adressen.length) return toast('Es gibt noch keine KNX-Schaltung mit Verbrauchern.');
  speichern('Gruppenadressen', etsXml(p.adressen), 'xml', 'application/xml');
  if (p.vorlaeufig) aendern(() => knxFestschreiben(z.S, p.nummern));
  if (p.ohneNummer) toast(voll(p.ohneNummer), 8000);
}
export function knxBlatt(): Blatt {
  const p = knxPlan(z.E);
  let gruppe = '';
  const zeilen = p.adressen.map((a) => {
    const g = `${a.haupt}/${a.mittel} ${KNX_GRUPPEN[a.haupt].name}, ${KNX_GRUPPEN[a.haupt].mittel[a.mittel]}`, kopf = g === gruppe ? '' : `<tr><th colspan="4">${esc(g)}</th></tr>`;
    gruppe = g;
    return `${kopf}<tr><td><b>${adressText(a)}</b></td><td>${esc(a.name)}</td><td>${dptText(a.dpt)}</td><td>${esc(a.text)}</td></tr>`;
  }).join('');
  return { titel: 'KNX-Gruppenadressen', inhalt: `<table><thead><tr><th>Adresse</th><th>Name</th><th>Datentyp</th><th>Gehört zu</th></tr></thead><tbody>${zeilen}</tbody></table><p>${p.vorlaeufig ? '<b>Vorläufig:</b> Fest werden die Adressen erst mit dem Speichern für die ETS. ' : ''}Die letzte Zahl ist bei allen Adressen einer Schaltung gleich. ${voll(p.ohneNummer)}</p>` };
}
