/** Baut den lesbaren Teil eines Protokolls als HTML, für Vorschau, Abschluss und Archiv gleich. */
import type { Projekt, Protokoll, Unterschrift } from '../modell/typen';
import { ARTEN, BEFUNDE, befundeSortiert, STATUS } from '../modell/bestand';
import { finden, geraetName } from '../modell/projekt';
import { DREHFELD, ERGEBNISSE, FELDER, GERAETEURTEIL, istPruefung, mitKreisen, MESSUNGEN, PROTOKOLLE, UNTERSCHRIFTEN, VERDRAHTUNG, type Messgroesse } from '../modell/protokoll';
import { raumVon } from '../modell/raeume';
import type { Pruefung } from './pruefung';
import { offenerRundgang, protokollPruefen, type ProtokollStand } from './protokoll';
import { daempfungMax } from './datenmessung';
import { regelText, type Regeln } from './regeln';
import { zahlText } from './stromkreis';

const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const absatz = (s: string) => esc(s).replace(/\n/g, '<br>');
export const tagText = (d?: string) => (d ? d.split('-').reverse().join('.') : '');
const zahl = (v: number) => zahlText(v, 2).replace(/,?0+$/, '') || '0';
export const unterschriftSvg = (u: Pick<Unterschrift, 'striche'>) =>
  `<svg class="unterschrift" viewBox="0 0 1000 400" role="img" aria-label="Unterschrift"><path d="${u.striche.map((s) => 'M' + (s.length < 4 ? [...s, s[0] + 3, s[1]] : s).join(' ')).join('')}" fill="none" stroke="#1b2427" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** Ortszeit in Deutschland, damit Gerät und Server denselben Text erzeugen */
export const zeitText = (iso: string) => new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin' }).format(new Date(iso)).replace(/\u202f/g, ' ');

export function dokumentHtml(S: Projekt, x: Protokoll, p: Pruefung, r: Regeln, stand: ProtokollStand = protokollPruefen(S, x, p, r)): string {
  const teile: string[] = [], werte = (l: [string, string][]) => `<table class="angaben"><tbody>${l.map(([a, b]) => `<tr><th scope="row">${esc(a)}</th><td>${absatz(b || 'keine Angabe')}</td></tr>`).join('')}</tbody></table>`;
  const wert = (k: string) => { const f = FELDER[x.art].find((y) => y.k === k)!, v = x.angaben[k] ?? ''; return f.art === 'datum' ? tagText(v) : f.werte ? f.werte.find((w) => w[0] === v)?.[1] ?? '' : v; };
  const a = S.anschluss;
  teile.push(`<p>${esc(PROTOKOLLE[x.art].zweck)}</p>`);
  if (x.korrektur) teile.push(`<p><b>Berichtigung.</b> Ersetzt Dokument Nr. ${x.korrektur.nr}. Grund: ${esc(x.korrektur.grund)}</p>`);
  teile.push(werte([
    ['Projekt', S.name], ['Datum', tagText(x.datum)], ...FELDER[x.art].filter((f) => f.k !== 'urteil' && f.k !== 'naechste').map((f): [string, string] => [f.name, wert(f.k)]),
    ...(mitKreisen(x.art) && a ? [['Netz', `${a.netz ?? 'Netzform nicht erfasst'}, ${a.ph === 1 ? 'einphasig' : 'dreiphasig'}${a.In ? `, Sicherung im Hausanschluss ${zahl(a.In)} A` : ''}${a.netzbetreiber ? `, ${a.netzbetreiber}` : ''}`] as [string, string]] : []),
  ]));
  for (const bereich of new Set(stand.punkte.map((q) => q.bereich))) {
    teile.push(`<h3>${bereich}</h3><table><thead><tr><th>Punkt</th><th>Ergebnis</th><th>Bemerkung</th></tr></thead><tbody>${stand.punkte.filter((q) => q.bereich === bereich).map((q) => { const e = x.punkte[q.k]; return `<tr><td>${esc(q.text)}</td><td>${e ? ERGEBNISSE[e.e] : '<b>offen</b>'}</td><td>${esc(e?.text ?? '')}</td></tr>`; }).join('')}</tbody></table>`);
  }
  if (x.art === 'daten') {
    const v = (id: string, k: string) => { const n = x.messung?.[id]?.werte[k]; return `<td class="r">${n == null ? '–' : zahl(n)}</td>`; };
    for (const lwl of [false, true]) {
      const l = stand.strecken.filter((k) => k.lwl === lwl);
      if (!l.length) continue;
      teile.push(`<h3>${lwl ? 'Glasfaser' : 'Kupfer'}</h3><table class="messung"><thead><tr><th>Nr.</th><th>Von, nach</th><th>Leitung</th><th class="r">Länge<br><small>m</small></th>${lwl ? '<th class="r">Faser 1<br><small>dB</small></th><th class="r">Faser 2<br><small>dB</small></th><th class="r">höchstens<br><small>dB</small></th><th>Zuordnung</th>' : '<th class="r">Reserve<br><small>dB</small></th><th>Verdrahtung</th><th>Messgerät</th>'}</tr></thead><tbody>${l.map((k) => {
        const m = x.messung?.[k.k], max = daempfungMax(k, m?.werte.laenge), text = [...(stand.datenmeldungen.get(k.k) ?? []).map((q) => q.text), m?.grund ? `Bemerkung: ${m.grund}` : ''].filter(Boolean), verdrahtung = `<td>${m?.verdrahtung ? VERDRAHTUNG[m.verdrahtung] : '–'}</td>`;
        return `<tr><td>${esc(k.nr)}</td><td>${esc(k.von)}<br>${esc(k.nach)}</td><td>${esc(k.typ)}</td>${v(k.k, 'laenge')}${lwl ? `${v(k.k, 'daempfung1')}${v(k.k, 'daempfung2')}<td class="r">${max == null ? '–' : zahl(max)}</td>${verdrahtung}` : `${v(k.k, 'reserve')}${verdrahtung}<td>${m?.geraet ? GERAETEURTEIL[m.geraet] : '–'}</td>`}</tr>${text.length ? `<tr class="zusatz"><td></td><td colspan="7">${text.map(esc).join('<br>')}</td></tr>` : ''}`;
      }).join('')}</tbody></table>`);
    }
  }
  if (mitKreisen(x.art)) {
    const g = Object.keys(MESSUNGEN) as Messgroesse[];
    teile.push(`<h3>Messen</h3><table class="messung"><thead><tr><th>Kreis</th><th>Bezeichnung</th><th>Schutz</th>${g.map((k) => `<th class="r">${MESSUNGEN[k].kurz}<br><small>${MESSUNGEN[k].einheit}</small></th>`).join('')}<th>Drehfeld</th></tr></thead><tbody>${stand.kreise.map((k) => {
      const m = x.messung?.[k.wurzel], ms = stand.meldungen.get(k.wurzel) ?? [], text = [...ms.map((q) => q.text), m?.grund ? `Bemerkung: ${m.grund}` : ''].filter(Boolean);
      return `<tr><td>${k.nr}</td><td>${esc(k.name)}<br><small>${esc(k.leitung)}</small></td><td>${esc(k.schutz)}${k.fi ? `<br><small>${esc(k.fi)}</small>` : ''}</td>${g.map((q) => `<td class="r">${m?.werte[q] == null ? '–' : zahl(m.werte[q])}</td>`).join('')}<td>${k.dreiphasig ? (m?.drehfeld ? DREHFELD[m.drehfeld] : '–') : ''}</td></tr>${text.length ? `<tr class="zusatz"><td></td><td colspan="${g.length + 3}">${text.map(esc).join('<br>')}</td></tr>` : ''}`;
    }).join('')}</tbody></table>`);
  }
  if (istPruefung(x.art)) {
    teile.push(`<h3>Messgeräte</h3><table><thead><tr><th>Gerät</th><th>Seriennummer</th><th>Kalibriert bis</th></tr></thead><tbody>${(x.messgeraete ?? []).map((m) => `<tr><td>${esc(m.name)}</td><td>${esc(m.nr)}</td><td>${tagText(m.bis)}${m.bis < x.datum ? ' <b>abgelaufen</b>' : ''}</td></tr>`).join('') || '<tr><td colspan="3">keine Angabe</td></tr>'}</tbody></table>`);
  }
  if (x.art === 'bestand') {
    const ort = (id?: number) => { const t = id == null ? null : finden(S, id); return !t ? 'Ganze Anlage' : t.k === 'devs' ? [geraetName(t.o), raumVon(S, t.o)?.name].filter(Boolean).join(', ') : t.k === 'labels' ? t.o.name : 'Leitung'; };
    const anzahl = (s?: string) => S.devs.filter((d) => d.status === s).length, offen = offenerRundgang(S), befunde = befundeSortiert(S), fotos = befunde.flatMap((b) => (b.fotos ?? []).map((f) => ({ f, b })));
    teile.push(werte([['Art des Projekts', S.art ? ARTEN[S.art] : 'Neubau'], ['Geräte im Bestand', (Object.keys(STATUS) as (keyof typeof STATUS)[]).filter((s) => anzahl(s)).map((s) => `${anzahl(s)} × ${STATUS[s]}`).join(', ') || 'keine'], ['Rundgang', offen.length ? `Nicht aufgenommen: ${offen.join(', ')}` : 'vollständig']]));
    teile.push(`<h3>Befunde</h3>${befunde.length ? `<table><thead><tr><th>Einstufung</th><th>Ort</th><th>Befund</th><th>Entscheidung</th></tr></thead><tbody>${befunde.map((b) => `<tr><td>${BEFUNDE[b.stufe]}${b.erledigt ? '<br>erledigt' : ''}${b.frist ? `<br><small>bis ${tagText(b.frist)}</small>` : ''}</td><td>${esc(ort(b.an))}</td><td>${esc(b.text)}</td><td>${esc(b.entscheidung ?? 'offen')}${b.wer ? `<br><small>${esc(b.wer)}</small>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p>Keine.</p>'}`);
    if (fotos.length) teile.push(`<h3>Fotos</h3><div class="fotoblatt">${fotos.map(({ f, b }) => `<figure><img data-foto="${esc(f)}" alt=""><figcaption>${esc(ort(b.an))}: ${esc(b.text)}</figcaption></figure>`).join('')}</div>`);
  }
  const maengel = (x.maengel ?? []).filter((m) => m.text.trim());
  if (maengel.length) teile.push(`<h3>Mängel</h3><table><thead><tr><th>Beschreibung</th><th>Zu beheben bis</th></tr></thead><tbody>${maengel.map((m) => `<tr><td>${esc(m.text)}</td><td>${tagText(m.frist)}</td></tr>`).join('')}</tbody></table>`);
  if (FELDER[x.art].some((f) => f.k === 'urteil')) teile.push(`<h3>Ergebnis</h3><p><b>${esc(wert('urteil') || 'offen')}</b></p>${x.angaben.naechste ? `<p>Nächste Prüfung empfohlen bis ${tagText(x.angaben.naechste)}.</p>` : ''}`);
  if (istPruefung(x.art)) teile.push(`<p><small>Sollwerte: ${esc(regelText(r))}</small></p>`);
  teile.push(`<div class="unterschriften">${UNTERSCHRIFTEN[x.art].map((u) => {
    const v = x.unterschriften?.find((y) => y.k === u.k), gilt = v && !stand.ungueltig.includes(u.k);
    return `<div>${gilt ? unterschriftSvg(v) : '<div class="unterschrift"></div>'}<b>${esc(u.name)}</b><br>${gilt ? `${esc(v.name)}${v.quali ? `, ${esc(v.quali)}` : ''}<br><small>${zeitText(v.zeit)}</small>` : 'noch nicht unterschrieben'}</div>`;
  }).join('')}</div>`);
  return teile.join('');
}

export const DOKUMENT_STIL = 'body{font:10pt/1.4 sans-serif;color:#1b2427;max-width:190mm;margin:10mm auto;padding:0 5mm}h1{font-size:18pt}table{width:100%;border-collapse:collapse;margin:2mm 0}th,td{text-align:left;padding:1.2mm 1.5mm;border-bottom:.2mm solid #cdd5d5;vertical-align:top}.r{text-align:right}.angaben th{width:35%}.messung{font-size:8pt}.unterschriften{display:flex;gap:10mm;margin-top:8mm}.unterschriften>div{flex:1}.unterschrift{display:block;width:100%;height:28mm;border-bottom:.3mm solid #1b2427}.fotoblatt{display:grid;grid-template-columns:1fr 1fr;gap:5mm}figure{margin:0}img{max-width:100%}footer{margin-top:8mm;font-size:8pt;overflow-wrap:anywhere}';
