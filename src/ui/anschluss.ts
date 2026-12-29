/** Hausanschluss: Eingaben, Leistungsbilanz und Schaubild vom Netz bis zu den Unterverteilern. */
import { zaehlerZahl } from '../rechnen/einheiten';
import type { Hausanschluss, Netzform, Verlegeart } from '../modell/typen';
import { verteiler } from '../modell/projekt';
import { VERLEGEARTEN } from '../rechnen/regeln';
import { gleichVorschlag } from '../rechnen/anschluss';
import type { Meldung } from '../rechnen/stromkreis';
import { bilanzVergleich } from './bestand';
import { esc, kurz, zahl } from './hilfen';
import { aendern, z, zeichnen } from './zustand';

/** Kennzahl für `z.v`: Der Schritt „Verteiler“ zeigt den Hausanschluss */
export const HAK = -1;
const NETZE: Record<Netzform, string> = { 'TN-C-S': 'TN-C-S, PEN wird im Haus aufgeteilt', 'TN-S': 'TN-S, Schutzleiter kommt vom Netz', TT: 'TT, eigener Erder', IT: 'IT' };
const PEN: Record<NonNullable<Hausanschluss['pen']>, string> = { hak: 'im Hausanschlusskasten', zaehler: 'am Zählerplatz', verteiler: 'im Hauptverteiler' };
const HERKUNFT: Record<NonNullable<Hausanschluss['herkunft']>, string> = { netzbetreiber: 'Angabe des Netzbetreibers', messung: 'Messung' };

const nummer = (k: string, titel: string, wert: number | undefined, max: number, leer = '', schritt = 0.01, liste = '') =>
  `<label>${titel}<input id="h-${k}" data-hak="${k}" type="number" inputmode="decimal" min="${schritt}" max="${max}" step="${schritt}" value="${wert ?? ''}" placeholder="${esc(leer)}"${liste ? ` list="${liste}"` : ''}></label>`;
const text = (k: string, titel: string, wert = '', leer = '') => `<label>${titel}<input id="h-${k}" data-hak="${k}" maxlength="80" value="${esc(wert)}" placeholder="${esc(leer)}"></label>`;
const wahl = (k: string, titel: string, werte: [string, string][], wert: string | number | undefined) =>
  `<label>${titel}<select id="h-${k}" data-hak="${k}">${werte.map(([w, t]) => `<option value="${esc(w)}"${w === String(wert ?? '') ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
const zwei = (...x: string[]) => `<div class="two">${x.join('')}</div>`;

export function anschlussFelder(meldungen: (m: Meldung[]) => string): string {
  const a = z.S.anschluss, r = z.regeln;
  if (!a) {
    return '<p>Mit den Daten des Hausanschlusses prüft die App, ob er für die geplante Anlage reicht und ob Sicherungen im Fehlerfall rechtzeitig abschalten.</p><button class="go" data-hakact="anlegen">Hausanschluss erfassen</button>'
      + '<p class="note">Was Sie nicht wissen, lassen Sie leer. Die App nimmt dafür keine Werte an.</p>';
  }
  return meldungen(z.pruefung?.anschluss?.meldungen ?? []) + (verteiler(z.E) ? '' : '<p class="warn">Es fehlt noch ein Verteiler (Schritt Geräte).</p>')
    + '<h3>Hausanschlusskasten</h3>' + zwei(wahl('ph', 'Phasen', [['3', 'Dreiphasig'], ['1', 'Einphasig']], a.ph), nummer('In', 'Sicherung in A', a.In, 2000, 'fehlt', 1, 'hak-a'))
    + `<datalist id="hak-a">${(r?.hausanschluss?.nennstroeme ?? []).map((n) => `<option value="${n}">`).join('')}</datalist>`
    + text('kasten', 'Größe des Kastens', a.kasten, 'zum Beispiel KH00')
    + wahl('netz', 'Netzform', [['', 'Noch offen'], ...Object.entries(NETZE)], a.netz)
    + (a.netz === 'TN-C-S' ? wahl('pen', 'PEN wird aufgeteilt', [['', 'Noch offen'], ...Object.entries(PEN)], a.pen) : '')
    + (a.netz === 'TT' ? nummer('RA', 'Erdungswiderstand der Anlage in Ω', a.RA, 100000, 'gemessen') : '')
    + zwei(nummer('Zs', 'Schleifenimpedanz in Ω', a.Zs, 100, 'fehlt', 0.001), nummer('Ik', 'Kurzschlussstrom in kA', a.Ik, 200, 'höchster Wert'))
    + wahl('herkunft', 'Herkunft dieser Werte', [['', 'Keine Angabe'], ...Object.entries(HERKUNFT)], a.herkunft)
    + (z.S.netz?.some((n) => n.k === 'hak') && z.S.netz.some((n) => n.k === 'zaehler') ? '' : `<button class="wide" data-hakact="setzen">${z.S.netz?.some((n) => n.k === 'hak') ? 'Zählerschrank' : 'Hausanschlusskasten'} im Plan setzen</button>`)
    + '<h3>Hauptleitung bis zum Verteiler</h3>' + zwei(nummer('l', 'Länge in m', a.l, 1000, 'fehlt', 0.1), wahl('A', 'Querschnitt', [['', 'Noch offen'], ...(r?.querschnitte ?? []).map((q): [string, string] => [String(q), kurz(q) + ' mm²'])], a.A))
    + (z.pruefung?.netz.haupt != null && Math.abs(z.pruefung.netz.haupt - (a.l ?? 0)) > 0.05 ? `<button class="wide" data-hakact="laenge">Länge aus dem Plan übernehmen: ${zahl(z.pruefung.netz.haupt, 1)} m</button>` : '')
    + (r ? wahl('verlegeart', 'Verlegeart', VERLEGEARTEN.map((v): [string, string] => [v, `${v}: ${r.strombelastbarkeit[v].name}`]), a.verlegeart ?? 'C') : '')
    + '<h3>Zähler</h3>' + zwei(nummer('zaehler', 'Anzahl', a.zaehler, 100, String(zaehlerZahl(z.E) ?? 1), 1), nummer('sls', 'Schutz davor in A', a.sls, 2000, 'keiner', 1, 'hak-a'))
    + text('zaehlerplatz', 'Zählerplatz', a.zaehlerplatz, 'zum Beispiel Keller, Flur') + text('netzbetreiber', 'Netzbetreiber', a.netzbetreiber)
    + '<h3>Gleichzeitigkeit</h3>' + zwei(nummer('wohnungen', 'Wohnungen', a.wohnungen, 500, String(z.S.einheiten?.length ?? 1), 1), nummer('gleich', 'Faktor', a.gleich, 1, r ? `Vorschlag ${kurz(gleichVorschlag(a.wohnungen ?? z.S.einheiten?.length, r))}` : '1'))
    + '<p class="note">Schätzung, welcher Anteil der Last zur selben Zeit läuft. Geräte mit „Läuft lange mit voller Leistung“, zum Beispiel die Wallbox, zählen immer ganz.</p>'
    + '<button class="wide" data-hakact="entfernen">Angaben entfernen</button>';
}

/** Stationen vom Netz bis zu den Unterverteilern */
function kette(a: Hausanschluss) {
  const p = z.pruefung!, A = (v: number | undefined) => (v == null ? 'offen' : `${kurz(v)} A`);
  const zu = p.verteiler.filter((v) => v.zuleitung != null).map((v) => `${v.name}: ${p.kreise[v.zuleitung!].A.toString().replace('.', ',')} mm², ${kurz(p.kreise[v.zuleitung!].In)} A`);
  const stationen: [string, string[]][] = [
    ['Netz', [a.netz ?? 'Netzform offen', a.netzbetreiber ?? '']],
    ['Hausanschluss', [`${a.ph === 1 ? 'einphasig' : 'dreiphasig'}, ${A(a.In)}`, a.kasten ?? '']],
    ['Zähler', [`${a.zaehler ?? zaehlerZahl(z.E) ?? 1} Zähler${a.sls == null ? '' : `, davor ${A(a.sls)}`}`, a.zaehlerplatz ?? '']],
    ['Hauptverteiler', [a.A == null ? 'Hauptleitung offen' : `Hauptleitung ${kurz(a.A)} mm²${a.l == null ? '' : `, ${kurz(a.l)} m`}`, '']],
    ...(zu.length ? [['Unterverteiler', zu] as [string, string[]]] : []),
  ];
  return `<ol class="kette">${stationen.map(([t, l]) => `<li><b>${t}</b>${l.filter(Boolean).map((x) => `<small>${esc(x)}</small>`).join('')}</li>`).join('')}</ol>`;
}

export function anschlussBild(): string {
  const a = z.S.anschluss, p = z.pruefung?.anschluss;
  if (!a) return '<p>Der Hausanschluss ist noch nicht erfasst.</p>';
  if (!p) return '<p>Die Bilanz erscheint, sobald ein Verteiler gesetzt ist.</p>';
  const max = Math.max(p.grenze ?? 0, ...p.bedarf, 1), leiter = a.ph === 1 ? p.bedarf.slice(0, 1) : p.bedarf;
  return kette(a) + `<h3>Bedarf je Außenleiter</h3><div class="leiter">${leiter.map((s, i) => `<span>L${i + 1}</span><i><i style="width:${(s / max) * 100}%${p.grenze != null && s > p.grenze ? ';background:#b3202c' : ''}"></i></i><b>${zahl(s, 1)} A${p.grenze == null ? '' : ` von ${kurz(p.grenze)} A`}</b>`).join('')}</div>`
    + `<p class="note">Höchstlasten der Räume, Gleichzeitigkeit ${kurz(p.gleich)}${Math.max(...p.dauer) ? `, Dauerläufer mit bis zu ${zahl(Math.max(...p.dauer), 1)} A voll gerechnet` : ''}${a.ph === 3 ? `. Größter Unterschied zwischen den Außenleitern ${zahl(Math.max(...p.bedarf) - Math.min(...p.bedarf), 1)} A` : ''}.</p>` + (z.heute ? '<h3>Vorher und nachher</h3>' + bilanzVergleich() : '');
}

/** Bilanz und Fehlerfall je Stromkreis für die Unterlagen */
export function anschlussTabellen(a: Hausanschluss): string {
  const p = z.pruefung!, e = p.anschluss!, zeile = (t: string, w: string) => `<tr><td>${t}</td><td>${w}</td></tr>`, offen = 'offen', mit = (v: number | undefined, einheit: string) => (v == null ? offen : `${kurz(v)} ${einheit}`);
  const daten = [
    zeile('Netzform', a.netz ? esc(NETZE[a.netz]) : offen), ...(a.netz === 'TN-C-S' ? [zeile('PEN aufgeteilt', a.pen ? PEN[a.pen] : offen)] : []), ...(a.netz === 'TT' ? [zeile('Erdungswiderstand', mit(a.RA, 'Ω'))] : []),
    zeile('Hausanschlusskasten', `${a.ph === 1 ? 'einphasig' : 'dreiphasig'}, Sicherung ${mit(a.In, 'A')}${a.kasten ? ', ' + esc(a.kasten) : ''}`),
    zeile('Schleifenimpedanz, Kurzschlussstrom', `${mit(a.Zs, 'Ω')}, ${mit(a.Ik, 'kA')}${a.herkunft ? `, ${HERKUNFT[a.herkunft]}` : ''}`),
    zeile('Hauptleitung', `${mit(a.A, 'mm²')}, ${mit(a.l, 'm')}`), zeile('Zähler', `${a.zaehler ?? zaehlerZahl(z.E) ?? 1}${a.zaehlerplatz ? ', ' + esc(a.zaehlerplatz) : ''}${a.sls == null ? '' : `, Schutz davor ${kurz(a.sls)} A`}`),
    ...(a.netzbetreiber ? [zeile('Netzbetreiber', esc(a.netzbetreiber))] : []),
    zeile('Bedarf', `${(a.ph === 1 ? e.bedarf.slice(0, 1) : e.bedarf).map((s, i) => `L${i + 1} ${zahl(s, 1)} A`).join(', ')}, Gleichzeitigkeit ${kurz(e.gleich)}${Math.max(...e.dauer) ? `, Dauerläufer bis ${zahl(Math.max(...e.dauer), 1)} A voll gerechnet` : ''}`),
    ...(e.reserve == null ? [] : [zeile('Reserve', `${zahl(e.reserve, 1)} A`)]),
  ].join('');
  const faelle = p.kreise.filter((k) => k.fehlerfall).map((k) => {
    const f = k.fehlerfall!;
    return `<tr><td>${k.kreis.nr + 1}</td><td class="r">${zahl(f.Zs, 2)} Ω</td><td class="r">${zahl(f.Ik, 0)} A</td><td class="r">${zahl(f.Ia, 0)} A</td><td>${f.Ia <= f.Ik + 1e-9 ? 'schaltet sofort ab' : '<b>zu wenig Strom</b>'}</td></tr>`;
  }).join('');
  const offene = e.meldungen.filter((m) => m.stufe !== 'ok');
  return `<table><tbody>${daten}</tbody></table>${offene.map((m) => `<p><b>${esc(m.text)}</b></p>`).join('')}`
    + (faelle ? `<h3>Fehlerfall je Stromkreis, berechnet</h3><table><thead><tr><th>Kreis</th><th class="r">Schleifenimpedanz</th><th class="r">Kurzschlussstrom</th><th class="r">Nötig</th><th>Ergebnis</th></tr></thead><tbody>${faelle}</tbody></table><p>Berechnete Werte ersetzen keine Messung.</p>` : '');
}

const TEXTE = ['kasten', 'zaehlerplatz', 'netzbetreiber'] as const, ZAHLEN = ['In', 'sls', 'Zs', 'Ik', 'RA', 'l', 'gleich', 'wohnungen', 'zaehler'] as const;
export function anschlussEingabe(el: HTMLInputElement | HTMLSelectElement) {
  const a = z.S.anschluss, k = el.dataset.hak!, wert = el.value.trim();
  if (!a) return;
  let v: number | undefined;
  if (el.type === 'number') {
    if (el.validity.badInput) return zeichnen();
    const n = parseFloat(wert), { min, max } = el as HTMLInputElement;
    v = Number.isFinite(n) ? Math.max(+min, Math.min(+max, k === 'zaehler' || k === 'wohnungen' ? Math.round(n) : n)) : undefined;
  }
  aendern(() => {
    const t = TEXTE.find((x) => x === k), n = ZAHLEN.find((x) => x === k);
    if (t) { if (wert) a[t] = wert; else delete a[t]; }
    else if (n) { if (v == null) delete a[n]; else a[n] = v; }
    else if (k === 'ph') a.ph = wert === '1' ? 1 : 3;
    else if (k === 'A') { if (wert) a.A = +wert; else delete a.A; }
    else if (k === 'verlegeart') { if (wert === 'C') delete a.verlegeart; else a.verlegeart = wert as Verlegeart; }
    else if (k === 'netz') { if (wert) a.netz = wert as Netzform; else delete a.netz; if (a.netz !== 'TN-C-S') delete a.pen; if (a.netz !== 'TT') delete a.RA; }
    else if (k === 'pen') { if (wert) a.pen = wert as 'hak'; else delete a.pen; }
    else if (k === 'herkunft') { if (wert) a.herkunft = wert as 'messung'; else delete a.herkunft; }
  });
}
export const anschlussKlick = (was: string) => aendern(() => { if (was === 'laenge' && z.S.anschluss && z.pruefung?.netz.haupt != null) z.S.anschluss.l = Math.round(z.pruefung.netz.haupt * 10) / 10; else if (was === 'anlegen') z.S.anschluss = { ph: 3 }; else if (was === 'entfernen') delete z.S.anschluss; });
