/** Bedienung und Blätter für Kabelliste, Rohre und Kanäle, Durchführungen, Klemmen und Ringe. */
import { dxfAusgeben, uebergeben } from './uebergabe';
import { knxKlick } from './knx';
import { adressText, knxPlan } from '../modell/knx';
import { typenText } from '../rechnen/kabel';
import { bauart, systemName } from '../modell/smarthome';
import { SCHALTUNGEN, STEUERUNG } from '../modell/schaltung';
import { geraetOrtName } from './schaltleiste';
import { KANALARTEN, KANALMASS, kanalLaenge, nummernFestschreiben, nummernFreigeben } from '../modell/kabel';
import { STATUS } from '../modell/bestand';
import { laenge } from '../modell/geometrie';
import { finden, neueId, wand } from '../modell/projekt';
import { istTag } from '../modell/pruefen';
import type { Durchgang, Kanal } from '../modell/typen';
import { csv, kanalName, type Durchfuehrung } from '../rechnen/kabel';
import type { Meldung } from '../rechnen/stromkreis';
import { fotoAufnehmen, fotoBild } from './fotos';
import { esc, kurz, meter, STUFEN, toast, zahl } from './hilfen';
import { aendern, z, zeichnen } from './zustand';

type Zeigen = (ms: Meldung[]) => string;
type Blatt = { titel: string; quer?: boolean; inhalt: string };
export const DURCHGANG: Record<Durchgang['art'], string> = { brandschott: 'Brandschott', abdichtung: 'Abdichtung gegen Wasser und Gas', luftdicht: 'Luftdicht verschlossen', ohne: 'Keine Anforderung, begründet' };
const datum = (d: string) => d.split('-').reverse().join('.');
const haken = (k: string, titel: string, an: boolean, mehr = '') => `<label class="chk"><input type="checkbox" id="kb-${k}" data-kabel="${k}"${mehr}${an ? ' checked' : ''}>${titel}</label>`;
const zahlfeld = (k: string, titel: string, wert: number | undefined, min: number, max: number, step = 1, leer = '') => `<label>${titel}<input id="kb-${k}" data-kabel="${k}" type="number" inputmode="decimal" min="${min}" max="${max}" step="${step}" value="${wert == null ? '' : +wert.toFixed(2)}" placeholder="${leer}"></label>`;
const wahl = (k: string, titel: string, werte: [string, string][], wert = '', mehr = '') => `<label>${titel}<select id="kb-${k}" data-kabel="${k}"${mehr}>${werte.map(([w, t]) => `<option value="${w}"${w === wert ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;

/** Nummer an der ausgewählten Leitung */
export const nummerFeld = (c: { id: number; nr?: string }) => `<label>Kabelnummer<input id="kb-nr" data-kabel="nr" maxlength="20" value="${esc(c.nr ?? '')}" placeholder="${esc(z.kabel?.nummern.get(c.id) ?? '')}"></label>`;
export const brandFeld = (an?: boolean) => haken('brand', 'Brandwand oder Wohnungstrennwand', !!an);

export function kanalFelder(k: Kanal, meldungen: Zeigen) {
  const e = z.kabel?.kanaele.find((x) => x.kanal.id === k.id), w = k.w == null ? undefined : wand(z.S, k.w);
  return `<p class="big">${meter(kanalLaenge(z.S, k))}</p>` + (e ? `<div class="stufe ${e.stufe}"><span><b>${STUFEN[e.stufe]}</b></span></div>` + meldungen(e.meldungen) : '')
    + wahl('art', 'Art', Object.entries(KANALARTEN), k.art)
    + (k.art === 'rohr' ? zahlfeld('m0', 'Innendurchmesser in mm', k.m[0], 5, 1000) : `<div class="two">${zahlfeld('m0', 'Breite innen in mm', k.m[0], 5, 1000)}${zahlfeld('m1', 'Höhe innen in mm', k.m[1], 5, 1000)}</div>`)
    + `<div class="two">${zahlfeld('n', 'Anzahl', k.n ?? 1, 1, 50)}${zahlfeld('reserve', 'Reserve in %', k.reserve ?? 0, 0, 90)}</div>`
    + (w ? `<div class="two">${zahlfeld('a', 'Von in m', k.a, 0, laenge(w), 0.01)}${zahlfeld('b', 'Bis in m', k.b, 0, laenge(w), 0.01)}</div>` + wahl('zone', 'Lage', [['', 'Oben, 30 cm unter der Decke'], ['unten', 'Unten, 30 cm über dem Boden']], k.unten ? 'unten' : '') : '')
    + (k.art === 'rohr' ? '' : haken('trenn', 'Mit Trennsteg für Datenleitungen', !!k.trenn))
    + `<p class="note">${e?.leitungen.length ? 'Darin: ' + e.leitungen.map((id) => esc(z.kabel!.nummern.get(id)!)).join(', ') : 'Keine Leitung läuft hier entlang.'}</p>`;
}
export const kanalTitel = (k: Kanal) => kanalName(z.S, k);
export const steigKanal = (id: number) => (z.S.kanaele?.some((k) => k.steig === id) ? z.S.kanaele.filter((k) => k.steig === id).map((k) => `<button class="row" data-sel="${k.id}"><span>${KANALARTEN[k.art]}</span><b>zeigen</b></button>`).join('') : '') + '<button class="wide" data-kabelact="schacht">Rohr oder Kanal im Schacht</button>';

let auf = false;
/** Aufklappbarer Teil im Schritt „Leitungen“ */
export function kabelLeiste() {
  const p = z.kabel, S = z.S;
  if (!p?.liste.length) return '';
  const fest = [...S.cables, ...(S.netzleitungen ?? [])].some((c) => c.nr);
  return `<details data-merk="kabel"${auf ? ' open' : ''}><summary>Kabelliste und Kanäle</summary>`
    + (p.doppelt.length ? `<p class="warn">Doppelte Nummern: ${esc(p.doppelt.join(', '))}</p>` : '')
    + p.kanaele.map((k) => `<button class="row" data-sel="${k.kanal.id}"><span>${esc(kanalTitel(k.kanal))}<small>${k.belegt == null ? (k.leitungen.length ? 'Füllgrad offen' : 'leer') : `${zahl(k.belegt * 100, 0)} % gefüllt`}</small><div class="stufe ${k.stufe}"><span>${STUFEN[k.stufe]}</span></div></span><b>${meter(kanalLaenge(S, k.kanal))}</b></button>`).join('')
    + p.liste.map((k) => `<button class="row" data-sel="${k.id}"><span><b>${esc(k.nr)}</b> ${esc(typenText(k.typen))}<small>${esc(k.von)} bis ${esc(k.nach)}</small></span><b>${k.l == null ? 'kein Weg' : meter(k.l, 1)}</b></button>`).join('')
    + wahl('gebinde', 'Ringe bestellen zu', [['50', '50 m'], ['', '100 m'], ['250', '250 m'], ['500', '500 m']], S.gebinde ? String(S.gebinde) : '')
    + `<button class="wide" data-kabelact="${fest ? 'frei' : 'fest'}">${fest ? 'Nummern wieder automatisch' : 'Nummern festschreiben'}</button><button class="wide" data-kabelact="csv">Kabelliste als CSV speichern</button></details>`;
}

const schluessel = (d: Durchfuehrung) => ` data-an="${d.an}"${d.g == null ? '' : ` data-g="${d.g}"`}`;
/** Im Schritt „Prüfen“ */
export function durchfuehrungListe() {
  const l = z.kabel?.durchfuehrungen ?? [];
  if (!l.length) return '';
  return '<h3>Durchführungen</h3>' + l.map((d, i) => {
    const e = d.eintrag, s = schluessel(d);
    return `<details data-merk="df${d.an}-${d.g ?? ''}"${offen.has(`df${d.an}-${d.g ?? ''}`) ? ' open' : ''}><summary>${esc(d.ort)}: ${e?.fertig ? `fertig am ${datum(e.fertig)}` : e?.art === 'ohne' ? 'keine Anforderung' : 'offen'}</summary>`
      + (d.pflicht && !e ? '<div class="stufe pruefen"><span>Hier ist ein Brandschott vorzusehen.</span></div>' : '')
      + `<p class="note">Leitungen: ${d.leitungen.map((id) => esc(z.kabel!.nummern.get(id)!)).join(', ')}</p>`
      + wahl('dart' + i, 'Ausführung', Object.entries(DURCHGANG), d.art, s).replace(`data-kabel="dart${i}"`, 'data-kabel="dart"')
      + `<label>System, Zulassung oder Begründung<input id="kb-dsys${i}" data-kabel="dsys"${s} maxlength="300" value="${esc(e?.system ?? '')}"></label><label>Ausgeführt am<input id="kb-dfertig${i}" data-kabel="dfertig"${s} type="date" max="2999-12-31" value="${esc(e?.fertig ?? '')}"></label>`
      + (e?.fotos?.length ? `<div class="fotos">${e.fotos.map((f, j) => `<figure>${fotoBild(f, `Foto ${j + 1}`)}<button data-kabelact="fotoweg"${s} data-foto="${f}" aria-label="Foto ${j + 1} entfernen">×</button></figure>`).join('')}</div>` : '')
      + `<button class="wide" data-kabelact="foto"${s}>Foto hinzufügen</button></details>`;
  }).join('');
}
const offen = new Set<string>();
export function kabelToggle(k: string, an: boolean) { if (k === 'kabel') auf = an; else if (k.startsWith('df')) { if (an) offen.add(k); else offen.delete(k); } }

function durchgang(el: HTMLElement): Durchgang {
  const an = +el.dataset.an!, g = el.dataset.g == null ? undefined : +el.dataset.g, l = (z.S.durchgaenge ??= []);
  let d = l.find((x) => x.an === an && x.g === g);
  if (!d) { d = { an, ...(g == null ? {} : { g }), art: z.kabel?.durchfuehrungen.find((x) => x.an === an && x.g === g)?.art ?? 'brandschott' }; l.push(d); }
  return d;
}

export function kabelEingabe(el: HTMLInputElement | HTMLSelectElement) {
  const k = el.dataset.kabel!, w = el.value.trim(), an = (el as HTMLInputElement).checked, t = finden(z.S, z.sel), v = parseFloat(w), zahlOk = Number.isFinite(v);
  if (k === 'gebinde') return aendern(() => { if (w) z.S.gebinde = +w; else delete z.S.gebinde; });
  if (k === 'dfertig' && w && !istTag(w)) return zeichnen();
  if (k[0] === 'd' && el.dataset.an) return aendern(() => {
    const d = durchgang(el);
    if (k === 'dart') d.art = w as Durchgang['art'];
    else { const f = k === 'dsys' ? 'system' : 'fertig'; if (w) d[f] = w; else delete d[f]; }
  });
  if (!t) return;
  if (el.type === 'number' && !zahlOk) return zeichnen();
  aendern(() => {
    if (t.k === 'walls' && k === 'brand') { if (an) t.o.brand = true; else delete t.o.brand; }
    else if ((t.k === 'cables' || t.k === 'netzleitungen') && k === 'nr') { if (w) t.o.nr = w; else delete t.o.nr; }
    else if (t.k === 'kanaele') {
      const o = t.o, q = el.type === 'number' ? Math.max(+(el as HTMLInputElement).min, Math.min(+(el as HTMLInputElement).max, v)) : 0;
      if (k === 'art') { o.art = w as Kanal['art']; o.m = [...KANALMASS[o.art]]; if (o.art === 'rohr') delete o.trenn; }
      else if (k === 'm0' || k === 'm1') o.m[+k[1]] = q;
      else if (k === 'n') { if (q > 1) o.n = Math.round(q); else delete o.n; }
      else if (k === 'reserve') { if (q) o.reserve = q; else delete o.reserve; }
      else if (k === 'a') o.a = Math.min(q, o.b! - 0.2);
      else if (k === 'b') o.b = Math.max(q, o.a! + 0.2);
      else if (k === 'zone') { if (w) o.unten = true; else delete o.unten; }
      else if (k === 'trenn') { if (an) o.trenn = true; else delete o.trenn; }
    }
  });
}

export function speichern(name: string, inhalt: BlobPart, endung = 'csv', typ = 'text/csv;charset=utf-8') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([inhalt], { type: typ }));
  a.download = `${z.S.name.replace(/[\\/:*?"<>|]/g, '_')} – ${name}.${endung}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
const kopf = ['Nummer', 'Leitung', 'Von', 'Nach', 'Länge in m', 'Verlegeart', 'Stromkreis', 'Status'];
export function kabelKlick(el: HTMLElement) {
  const was = el.dataset.kabelact, p = z.kabel, S = z.S;
  if (was === 'csv' && p) return speichern('Kabelliste', csv([kopf, ...p.liste.map((x) => [x.nr, typenText(x.typen), x.von, x.nach, x.l, x.verlegeart, x.kreis == null ? null : x.kreis + 1, x.status ? STATUS[x.status] : 'Neu'])]));
  if (was === 'dxf') return dxfAusgeben();
  if (was === 'knx' || was === 'knxneu') return knxKlick(was);
  if (was === 'x83' || was === 'xlsx' || was === 'matcsv') return uebergeben(was);
  const adressen = was === 'smartcsv' ? knxPlan(z.E).adressen : [];
  if (was === 'smartcsv') return speichern('Smart-Home', csv([['Schaltung', 'Funktion', 'System', 'Bauart', 'Rolle', 'Gerät und Ort', 'Stromkreis', 'Adresse oder Kanal'], ...(z.pruefung?.schaltungen ?? []).filter((x) => bauart(x.gruppe)).flatMap((x) => {
    const g = x.gruppe, zeile = (rolle: string) => (id: number) => [x.kennung, SCHALTUNGEN[g.art].name + (g.dimmen ? ', dimmbar' : ''), systemName(g) || 'offen', g.steuerung ? `${STEUERUNG[g.steuerung]}, Aktor im Verteiler` : 'Aktor in der Dose', rolle, geraetOrtName(id), z.kreise.vonGeraet.has(id) ? z.kreise.vonGeraet.get(id)! + 1 : null, g.knx == null ? null : adressen.find((a) => a.unter === g.knx && a.kennung === x.kennung) ?? null].map((v) => (v && typeof v === 'object' ? adressText(v) : v));
    return [...g.stellen.map((id) => zeile(g.melder?.includes(id) ? 'Bewegungsmelder' : 'Bedienstelle')(id)), ...g.lasten.map(zeile('Ausgang'))];
  })]));
  if (was === 'fest' && p) { aendern(() => nummernFestschreiben(S, p.nummern)); return toast('Die Nummern bleiben jetzt gleich, auch wenn Sie den Plan ändern.'); }
  if (was === 'frei') return aendern(() => nummernFreigeben(S));
  if (was === 'schacht') { const steig = z.sel!; return aendern(() => { z.sel = neueId(S); (S.kanaele ??= []).push({ id: z.sel, art: 'rohr', m: [40], steig }); }); }
  if (was === 'foto' && !z.nurLesen) return fotoAufnehmen((f) => { (durchgang(el).fotos ??= []).push(f); });
  if (was === 'fotoweg') aendern(() => { const d = durchgang(el); d.fotos = d.fotos?.filter((f) => f !== el.dataset.foto); if (!d.fotos?.length) delete d.fotos; });
}

/* Unterlagen */

export function kabelBlaetter(): Blatt[] {
  const p = z.kabel;
  if (!p?.liste.length) return [];
  const r: Blatt[] = [{
    titel: 'Kabelliste',
    inhalt: `<table><thead><tr><th>Nr.</th><th>Leitung</th><th>Von</th><th>Nach</th><th class="r">Länge</th><th>Art</th></tr></thead><tbody>${p.liste.map((x) => `<tr><td><b>${esc(x.nr)}</b></td><td>${esc(typenText(x.typen))}</td><td>${esc(x.von)}</td><td>${esc(x.nach)}</td><td class="r">${x.l == null ? 'offen' : meter(x.l, 1)}</td><td>${[x.verlegeart, x.status ? STATUS[x.status] : ''].filter(Boolean).join(', ')}</td></tr>`).join('')}</tbody></table><p>Längen aus dem Plan ohne Zuschlag. W steht für Stromkreis, D für Daten, A für Antenne, S für Sprechanlage, B für Bus, M für Melder.</p>
<h3>Bestellung in Ringen zu ${kurz(z.S.gebinde ?? 100)} m</h3><table><thead><tr><th>Leitung</th><th class="r">Bedarf</th><th class="r">Ringe</th><th>Meterware</th><th class="r">Rest auf den Ringen</th></tr></thead><tbody>${p.bestellung.map((b) => `<tr><td>${esc(b.typ)}</td><td class="r">${b.meter} m</td><td class="r">${b.ringe}</td><td>${b.stuecke.map((m) => m + ' m').join(', ')}</td><td class="r">${meter(b.rest, 0)}</td></tr>`).join('')}</tbody></table><p>Bedarf mit ${kurz(z.S.waste)} % Zuschlag. Jede Strecke wird aus einem Stück geschnitten.</p>`,
  }];
  if (p.klemmen.length || p.kanaele.length || p.durchfuehrungen.length) r.push({
    titel: 'Dosen, Kanäle und Durchführungen',
    inhalt: (p.klemmen.length ? `<h3>Klemmenplan</h3><table><thead><tr><th>Dose</th><th>Klemmen, Zahl der Leiter</th></tr></thead><tbody>${p.klemmen.map((s) => `<tr><td>${esc(s.ort)}</td><td>${s.klemmen.map((x) => `${esc(x.leiter)}: ${x.n}`).join(', ')}</td></tr>`).join('')}</tbody></table>` : '')
      + (p.kanaele.length ? `<h3>Rohre und Kanäle</h3><table><thead><tr><th>Teil</th><th>Innenmaß</th><th class="r">Länge</th><th class="r">Füllgrad</th><th>Leitungen</th></tr></thead><tbody>${p.kanaele.map((k) => `<tr><td>${esc(kanalTitel(k.kanal))}${(k.kanal.n ?? 1) > 1 ? `, ${k.kanal.n} Stück` : ''}</td><td>${k.kanal.m.map((m) => kurz(m)).join(' × ')} mm</td><td class="r">${meter(kanalLaenge(z.E, k.kanal), 1)}</td><td class="r">${k.belegt == null ? 'offen' : zahl(k.belegt * 100, 0) + ' %'}</td><td>${k.leitungen.map((id) => esc(p.nummern.get(id)!)).join(', ')}</td></tr>`).join('')}</tbody></table>` : '')
      + (p.durchfuehrungen.length ? `<h3>Durchführungen</h3><table><thead><tr><th>Ort</th><th>Ausführung</th><th>System oder Begründung</th><th>Ausgeführt</th><th>Leitungen</th></tr></thead><tbody>${p.durchfuehrungen.map((d) => `<tr><td>${esc(d.ort)}</td><td>${d.eintrag ? DURCHGANG[d.art] : 'offen'}</td><td>${esc(d.eintrag?.system ?? '')}</td><td>${d.eintrag?.fertig ? datum(d.eintrag.fertig) : ''}</td><td>${d.leitungen.map((id) => esc(p.nummern.get(id)!)).join(', ')}</td></tr>`).join('')}</tbody></table><div class="fotos">${p.durchfuehrungen.flatMap((d) => (d.eintrag?.fotos ?? []).map((f) => `<figure>${fotoBild(f, d.ort)}<figcaption>${esc(d.ort)}</figcaption></figure>`)).join('')}</div>` : ''),
  });
  return r;
}
/** Zwei Schilder je Leitung, eines für jedes Ende, zum Ausschneiden */
export const etiketten = (): Blatt[] => (z.kabel?.liste.length ? [{ titel: 'Etiketten', inhalt: `<p>Je Leitung zwei Schilder, eines für jedes Ende.</p><div class="etiketten">${z.kabel.liste.filter((x) => x.status !== 'rueckbau').flatMap((x) => (x.typen.length > 1 && x.kreis == null ? x.typen.map((_, i) => `${x.nr}/${i + 1}`) : [x.nr]).flatMap((nr) => Array(2).fill(`<div><b>${esc(nr)}</b><span>${esc(x.kreis == null ? x.typen[0] : typenText(x.typen))}</span><span>${esc(x.von)} – ${esc(x.nach)}</span></div>`))).join('')}</div>` }] : []);
