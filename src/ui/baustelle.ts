/** Baustelle: Arbeitsstand, Bautagebuch und die Blätter zum Mitnehmen. */
import { bauformVon } from '../modell/bauform';
import { arbeitsraeume, fortschritt, SCHRITTE, SCHRITTFOLGE, schrittSetzen, stunden, tagebuchSortiert } from '../modell/baustelle';
import { auf, oeffnungHoehe } from '../modell/geometrie';
import { geschossSicht, hoehenlagen } from '../modell/geschosse';
import { geraet, geraetName } from '../modell/projekt';
import { raumVon } from '../modell/raeume';
import { MODUL } from '../modell/rahmen';
import type { Arbeitsschritt, Geraet, Tageseintrag } from '../modell/typen';
import { wandansichten, type Wandansicht } from '../modell/wandansicht';
import { blickSicht } from '../modell/bestand';
import { angebotRechnen } from '../rechnen/angebot';
import type { VerteilerPruefung } from '../rechnen/pruefung';
import { rohbauErmitteln } from '../rechnen/rohbau';
import { aufschrift, platzieren, TE_FI, teKreis, type VKreis } from '../rechnen/verteiler';
import { klappe } from './angebot';
import { esc, farbe, kurz, meter, zahl } from './hilfen';
import type { Blatt } from './unterlagen';
import { aendern, z, zeichnen } from './zustand';

const tag = (d: string) => d.split('-').reverse().join('.');
const heute = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const mehrere = () => z.S.geschosse.length > 1;
const raumName = (l: { name: string; g: number }) => l.name + (mehrere() ? `, ${z.S.geschosse.find((g) => g.id === l.g)?.name ?? ''}` : '');

/* Eingabe im Schritt „Protokolle“ */

export function baustellenFelder(): string {
  const S = z.S, raeume = arbeitsraeume(S), f = fortschritt(S), h = stunden(S), l = tagebuchSortiert(S).reverse();
  const stand = raeume.map((r) => `<fieldset><legend>${esc(raumName(r))}</legend>${SCHRITTFOLGE.map((s) => `<label class="chk"><input type="checkbox" id="bau-${r.id}-${s}" data-bau="schritt:${r.id}:${s}"${S.arbeiten?.[r.id]?.includes(s) ? ' checked' : ''}>${SCHRITTE[s]}</label>`).join('')}</fieldset>`).join('');
  const feld = (i: number, k: string, titel: string, wert: string | number, mehr = '') => `<label>${titel}<input id="bau-${k}-${i}" data-bau="${k}:${i}" value="${esc(wert)}" ${mehr}></label>`;
  const eintrag = (x: Tageseintrag & { i: number }) => `<div class="befund"><div class="two">${feld(x.i, 'datum', 'Datum', x.datum, 'type="date" required max="2999-12-31"')}${feld(x.i, 'stunden', 'Stunden zusammen', x.stunden, 'type="number" inputmode="decimal" min="0" max="1000" step="0.25"')}</div>`
    + feld(x.i, 'wer', 'Wer', x.wer, 'maxlength="200"') + `<label>Arbeiten, Behinderungen, Absprachen<textarea id="bau-text-${x.i}" data-bau="text:${x.i}" rows="2" maxlength="3000">${esc(x.text)}</textarea></label>` + feld(x.i, 'material', 'Zusätzliches Material', x.material ?? '', 'maxlength="1000"')
    + `<label class="chk"><input type="checkbox" id="bau-regie-${x.i}" data-bau="regie:${x.i}"${x.regie ? ' checked' : ''}>Regiearbeit, nicht im Angebot enthalten</label><button class="wide" data-bauact="weg" data-id="${x.i}">Eintrag löschen</button></div>`;
  return '<h3>Baustelle</h3>'
    + (raeume.length ? klappe('b', `Arbeitsstand, ${f.fertig} von ${f.gesamt} Schritten`, stand) : '<p class="note">Der Arbeitsstand erscheint, sobald Geräte in benannten Räumen sitzen.</p>')
    + f.ohneFotos.map((r) => `<div class="stufe pruefen"><span>${esc(raumName(r))}: Bitte vor dem Verputzen Fotos der Leitungen machen.</span></div>`).join('')
    + klappe('t', `Bautagebuch${l.length ? `, ${zahl(h.alle, h.alle % 1 ? 2 : 0)} h` : ''}`, '<button class="go" data-bauact="neu">Heute eintragen</button>' + l.map(eintrag).join('') + (l.length ? '' : '<p class="note">Tage, Stunden und Regiearbeiten. Kunden sehen das Tagebuch nicht über ihren Link.</p>'));
}

export function baustellenEingabe(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement) {
  const [k, a, b] = el.dataset.bau!.split(':'), an = el instanceof HTMLInputElement && el.checked, wert = el.value.trim();
  if (k === 'schritt') return aendern(() => schrittSetzen(z.S, +a, b as Arbeitsschritt, an));
  const x = z.S.tagebuch?.[+a];
  if (!x || (el instanceof HTMLInputElement && !el.validity.valid)) return zeichnen();
  aendern(() => {
    if (k === 'datum') x.datum = wert;
    else if (k === 'stunden') x.stunden = parseFloat(wert) || 0;
    else if (k === 'wer' || k === 'text') x[k] = wert;
    else if (k === 'material') { if (wert) x.material = wert; else delete x.material; }
    else if (k === 'regie') { if (an) x.regie = true; else delete x.regie; }
  });
}
export function baustellenKlick(el: HTMLElement) {
  aendern(() => {
    if (el.dataset.bauact === 'neu') (z.S.tagebuch ??= []).push({ datum: heute(), wer: z.konto?.name ?? '', stunden: 0, text: '' });
    else { z.S.tagebuch!.splice(+el.dataset.id!, 1); if (!z.S.tagebuch!.length) delete z.S.tagebuch; }
  });
}

/* Wandansichten */

const MASSSTAEBE = [20, 25, 50, 75, 100, 150, 200];
function wandbild(a: Wandansicht, boden: number): { html: string; hoehe: number } {
  const m = MASSSTAEBE.find((x) => (a.breite * 1000) / x <= 172 && (a.H * 1000) / x <= 85) ?? 200, mm = 1000 / m, pt = (n: number) => (n * 0.3528) / mm;
  const y = (h: number) => a.H - h, strich = `stroke="var(--ink)" stroke-width="${pt(0.6)}" fill="none"`;
  const oeffnungen = a.oeffnungen.map(({ o, x0, x1 }) => { const [u, ob] = oeffnungHoehe(o, a.H); return `<rect x="${x0}" y="${y(ob)}" width="${x1 - x0}" height="${ob - u}" fill="var(--wall)" ${strich.replace('fill="none"', '')}/>`; }).join('');
  let leitungen = '';
  for (const [id, weg] of new Map([...z.wege, ...z.netzwege])) weg?.pts.forEach((q, i) => {
    const p = weg.pts[i - 1];
    if (!p || weg.g[i] !== a.g || weg.g[i - 1] !== a.g) return;
    const A = auf(a.w, [p[0], p[1]]), B = auf(a.w, [q[0], q[1]]);
    if (A.dist > 0.03 || B.dist > 0.03) return;
    const grenze = (v: number) => Math.max(0, Math.min(a.breite, v)), x0 = a.x(A.s), x1 = a.x(B.s);
    if (Math.max(x0, x1) < 0 || Math.min(x0, x1) > a.breite) return;
    leitungen += `<path d="M${grenze(x0)} ${y(p[2] - boden)}L${grenze(x1)} ${y(q[2] - boden)}" stroke="${farbe(z.kreise.vonLeitung.get(id), '#7b878b')}" stroke-width="${pt(0.9)}" stroke-dasharray="${pt(3)} ${pt(1.5)}" fill="none"/>`;
  });
  let letzte = -Infinity;
  const punkte = a.punkte.map((p, i) => {
    const gross = !p.dosen.length && p.art !== 'dose', r = MODUL / 2 - 0.002;
    const form = gross ? `<rect x="${p.x - 0.11}" y="${y(p.h) - 0.08}" width=".22" height=".16" fill="var(--paper)" ${strich.replace('fill="none"', '')}/>` : (p.dosen.length ? p.dosen : [p.x]).map((x) => `<circle cx="${x}" cy="${y(p.h)}" r="${r}" fill="var(--paper)" ${strich.replace('fill="none"', '')}/><path d="M${x - r} ${y(p.h)}H${x + r}M${x} ${y(p.h) - r}V${y(p.h) + r}" ${strich}/>`).join('');
    // Maße unten nur, wo sie nicht übereinander stünden; vollständig stehen sie in der Tabelle
    const platz = p.x - letzte > pt(8);
    if (platz) letzte = p.x;
    return `${form}<text x="${p.x}" y="${y(p.h) - (gross ? 0.08 : r) - pt(2.5)}" text-anchor="middle" font-size="${pt(8)}" font-weight="700" fill="var(--ink)" stroke="var(--paper)" stroke-width="${pt(2)}" paint-order="stroke">${i + 1}</text>`
      + (platz ? `<path d="M${p.x} ${y(p.h) + (gross ? 0.08 : r)}V${a.H + pt(4)}" stroke="var(--mute)" stroke-width="${pt(0.35)}"/><text transform="translate(${p.x + pt(2.5)} ${a.H + pt(6)}) rotate(90)" font-size="${pt(7.5)}" fill="var(--ink)">${zahl(p.x, 2)}</text>` : '');
  }).join('');
  const rand = pt(4), unten = pt(32), b = a.breite + 2 * rand, h = a.H + rand + unten;
  const bild = `<svg class="zeichnung" style="width:${b * mm}mm;height:${h * mm}mm" viewBox="${-rand} ${-rand} ${b} ${h}" role="img" aria-label="Wandansicht ${esc(a.raum)}"><rect width="${a.breite}" height="${a.H}" ${strich}/>${oeffnungen}${leitungen}${punkte}</svg>`;
  const zeilen = a.punkte.map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.name)}</td><td class="r">${meter(p.x)}</td><td class="r">${meter(a.breite - p.x)}</td><td class="r">${meter(p.h)}</td><td>${p.dosen.length > 1 ? p.dosen.map((x) => zahl(x, 2)).join(' / ') : ''}</td></tr>`).join('');
  return {
    hoehe: h * mm + 16 + 7 * (a.punkte.length + 1),
    html: `<section class="wand"><h3>${esc(a.raum || 'Ohne Raum')}, Wand ${meter(a.breite)} breit, ${bauformVon(a.w).kurz}${a.w.tragend ? ', tragend' : ''}, 1:${m}</h3>${bild}<table><thead><tr><th>Nr.</th><th>Gerät</th><th class="r">von links</th><th class="r">von rechts</th><th class="r">Höhe</th><th>Mitten der Dosen</th></tr></thead><tbody>${zeilen}</tbody></table></section>`,
  };
}
export function wandBlaetter(): Blatt[] {
  const r: Blatt[] = [], lagen = hoehenlagen(z.S);
  for (const f of z.S.geschosse) {
    const S = blickSicht(geschossSicht(z.S, f.id), 'ergebnis'), seiten: string[][] = [[]];
    let voll = 0;
    for (const a of wandansichten(S, f)) {
      const { html, hoehe } = wandbild(a, lagen.get(f.id)!);
      if (voll && voll + hoehe > 210) { seiten.push([]); voll = 0; }
      seiten.at(-1)!.push(html);
      voll += hoehe;
    }
    if (seiten[0].length) seiten.forEach((s, i) => r.push({ titel: 'Wandansichten' + (mehrere() ? ' ' + f.name : '') + (seiten.length > 1 ? `, ${i + 1} von ${seiten.length}` : ''), inhalt: `<p>Ansicht im Raum davorstehend. Maße in Metern ab der Raumecke bis zur Mitte, mit den Wanddicken aus dem Plan. Putz und Fußbodenaufbau bitte berücksichtigen. Gestrichelt: Leitungen.</p>${s.join('')}` }));
  }
  return r;
}

/* Rohbau */

export const rohbau = () => rohbauErmitteln(z.S, new Map([...z.wege, ...z.netzwege]));
export function rohbauBlatt(): Blatt {
  const l = rohbau(), m = (v: number) => `<td class="r">${zahl(v, 1)} m</td>`, summe = (k: 'waagerecht' | 'senkrecht' | 'tragend' | 'decke' | 'dosen') => l.reduce((s, x) => s + x[k], 0), d = z.kabel?.durchfuehrungen ?? [];
  return {
    titel: 'Schlitze, Dosen und Durchbrüche',
    inhalt: `<table><thead><tr><th>Geschoss</th><th class="r">Schlitze waagerecht</th><th class="r">Schlitze senkrecht</th><th class="r">davon tragend</th><th class="r">An der Decke</th><th class="r">Dosen</th><th class="r">Leitungen je Schlitz</th></tr></thead><tbody>${l.map((x) => `<tr><td>${esc(x.name)}</td>${m(x.waagerecht)}${m(x.senkrecht)}${m(x.tragend)}${m(x.decke)}<td class="r">${x.dosen}</td><td class="r">bis ${x.hoechstens}</td></tr>`).join('')}</tbody>${l.length > 1 ? `<tfoot><tr><th>Zusammen</th>${m(summe('waagerecht'))}${m(summe('senkrecht'))}${m(summe('tragend'))}${m(summe('decke'))}<td class="r">${summe('dosen')}</td><td></td></tr></tfoot>` : ''}</table>`
      + (d.length ? `<h3>Durchbrüche</h3><table><thead><tr><th>Ort</th><th class="r">Leitungen</th></tr></thead><tbody>${d.map((x) => `<tr><td>${esc(x.ort)}</td><td class="r">${x.leitungen.length}</td></tr>`).join('')}</tbody></table>` : '')
      + '<p>Gezählt ist nur Neues. Parallele Leitungen teilen sich einen Schlitz, in Kabelkanälen, Hohlwänden und auf Putz entfällt er. Maßgebend ist die Bauform der Wand. Leitungen im Fußboden bitte abziehen.</p><p><b>Tragende Wände:</b> Lage, Tiefe und Länge von Schlitzen vorher mit der Tragwerksplanung klären, besonders bei waagerechten Schlitzen.</p>',
  };
}

/* Verteiler beschriften */

const geraeteVon = (k: VKreis): Geraet[] => (z.kreise.liste[k.nr]?.abschnitte ?? []).map((a) => geraet(z.S, a.nach)!).filter((d) => d && d.t !== 'dose' && d.t !== 'switch');
/** So steht es an der Verteilertür: erst was, dann wo */
export function kreisText(k: VKreis): { was: string; wo: string } {
  const l = geraeteVon(k), orte = [...new Set(l.flatMap((d) => { const r = raumVon(z.S, d); return r ? [raumName(r)] : []; }))];
  const was = [l.some((d) => d.t === 'socket') ? 'Steckdosen' : '', l.some((d) => d.t === 'lamp') ? 'Licht' : '', ...l.filter((d) => d.t === 'big' || d.t === 'sub').map(geraetName)].filter(Boolean);
  return { was: [...new Set(was)].join(', ') || 'Reserve', wo: orte.join(', ') };
}
export function verzeichnisBlatt(e: VerteilerPruefung): Blatt {
  let nr = 0;
  const zeilen = e.gruppen.map((g) => `<tr class="zwischen"><th colspan="4" scope="rowgroup">${g.fi ? `FI ${++nr}` : 'Ohne FI'}</th></tr>` + g.kreise.map((k) => { const t = kreisText(k); return `<tr><td><b>${k.nr + 1}</b></td><td>${esc(t.was)}</td><td>${esc(t.wo)}</td><td class="r">${aufschrift(k)}</td></tr>`; }).join('')).join('');
  return {
    titel: 'Stromkreisverzeichnis' + (z.pruefung!.verteiler.length > 1 ? ' ' + e.name : ''),
    inhalt: `<table class="verzeichnis"><thead><tr><th>Nr.</th><th>Stromkreis</th><th>Ort</th><th class="r">Sicherung</th></tr></thead><tbody>${zeilen}</tbody></table><p>Löst ein FI aus: alle Sicherungen dahinter ausschalten, FI einschalten, dann einzeln wieder einschalten. Bleibt der Fehler, eine Elektrofachkraft rufen.</p><p>Gehört in die Tür des Verteilers. Nach jeder Änderung neu ausdrucken.</p>${z.konto?.firma ? `<p>Errichtet von ${esc(z.konto.firma)}</p>` : ''}`,
  };
}
/** Streifen in echter Breite zum Ausschneiden, eine Teilungseinheit ist 17,5 mm breit */
export function streifenBlatt(l: VerteilerPruefung[], quer: boolean): Blatt {
  const jeZeile = quer ? 15 : 10;
  const inhalt = l.map((e) => {
    let nr = 0;
    const teile = e.gruppen.flatMap((g) => [...(g.fi ? [{ te: TE_FI, oben: `FI ${++nr}`, unten: `${kurz(g.fi.In)} A${g.fi.selektiv ? ' S' : ''}` }] : []), ...g.kreise.map((k) => { const t = kreisText(k); return { te: teKreis(k), oben: String(k.nr + 1), unten: [t.was, t.wo].filter(Boolean).join(' ') }; })]);
    teile.push(...e.relais.map((x) => ({ te: x.te, oben: x.kennung, unten: '' })));
    const plaetze = platzieren(teile.map((t) => t.te), z.regeln!.verteiler.teJeReihe), zeilen: string[] = [];
    for (let r = 0; r <= Math.max(0, ...plaetze.map((p) => p.reihe)); r++) {
      let html = '', breite = 0;
      const fertig = () => { if (html) zeilen.push(`<div class="streifen">${html}</div>`); html = ''; breite = 0; };
      teile.forEach((t, i) => {
        if (plaetze[i].reihe !== r) return;
        if (breite + t.te > jeZeile) fertig();
        html += `<div style="width:${t.te * 17.5}mm"><b>${t.oben}</b><span>${esc(t.unten)}</span></div>`;
        breite += t.te;
      });
      fertig();
    }
    return `<h3>${esc(e.name)}</h3>${zeilen.join('')}`;
  }).join('');
  return { titel: 'Beschriftungsstreifen', quer, inhalt: `<p>Ausschneiden und über oder unter die Geräte kleben. Nur bei 100 % Skalierung passt die Breite.</p>${inhalt}` };
}

/* Arbeitsstand und Tagebuch drucken */

export function tagebuchBlaetter(): Blatt[] {
  const S = z.S, l = tagebuchSortiert(S), raeume = arbeitsraeume(S), h = stunden(S), std = (v: number) => zahl(v, 2) + ' h', r: Blatt[] = [];
  const geplant = z.material ? angebotRechnen(S, z.material).stunden : 0;
  const tabelle = (x: Tageseintrag[]) => `<table><thead><tr><th>Datum</th><th>Wer</th><th>Arbeit und Material</th><th class="r">Stunden</th></tr></thead><tbody>${x.map((e) => `<tr><td>${tag(e.datum)}</td><td>${esc(e.wer)}</td><td>${esc(e.text)}${e.material ? `<br><small>Material: ${esc(e.material)}</small>` : ''}</td><td class="r">${std(e.stunden)}</td></tr>`).join('')}</tbody><tfoot><tr><th colspan="3">Zusammen</th><td class="r"><b>${std(x.reduce((s, e) => s + e.stunden, 0))}</b></td></tr></tfoot></table>`;
  if (raeume.length) r.push({ titel: 'Arbeitsstand', inhalt: `<table><thead><tr><th>Raum</th>${SCHRITTFOLGE.map((s) => `<th>${SCHRITTE[s]}</th>`).join('')}</tr></thead><tbody>${raeume.map((x) => `<tr><td>${esc(raumName(x))}</td>${SCHRITTFOLGE.map((s) => `<td>${S.arbeiten?.[x.id]?.includes(s) ? '✓' : '☐'}</td>`).join('')}</tr>`).join('')}</tbody></table>` });
  if (l.length) r.push({ titel: 'Bautagebuch', inhalt: tabelle(l) + (geplant ? `<p>Montagezeit laut Angebot: ${std(geplant)}. Bisher ohne Regie: ${std(h.alle - h.regie)}.</p>` : '') });
  const regie = l.filter((x) => x.regie);
  if (regie.length) r.push({ titel: 'Regiebericht', inhalt: `<p>Arbeiten, die nicht im Angebot enthalten sind und nach Aufwand abgerechnet werden.</p>${tabelle(regie)}<p style="margin-top:14mm">Anerkannt, Datum und Unterschrift Auftraggeber: ______________________________</p>` });
  return r;
}
