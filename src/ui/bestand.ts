/** Bestandsaufnahme: Projektart, Status je Bauteil, Ansicht, Befunde und das Blatt dazu. */
import { netzText } from '../rechnen/netz';
import type { Baustatus, Befund, Projektart } from '../modell/typen';
import { allesAlsBestand, ARTEN, BAU, BEFUNDE, befundeSortiert, BLICKE, mitBestand, offenePunkte, rueckbauListe, STATUS, TYPISCH, type Blick } from '../modell/bestand';
import { finden, neueId } from '../modell/projekt';
import { istTag } from '../modell/pruefen';
import { rundgang } from '../modell/rundgang';
import { esc, kurz, zahl } from './hilfen';
import { geraetOrtName } from './schaltleiste';
import { fotoAufnehmen, fotoBild, fotoSatz } from './fotos';
import { aendern, z, zeichnen } from './zustand';

const wahl = (k: string, titel: string, werte: [string, string][], wert = '', id: number | string = '') =>
  `<label>${titel}<select id="b-${k}${id}" data-best="${k}"${id === '' ? '' : ` data-befund="${id}"`}>${werte.map(([w, t]) => `<option value="${w}"${w === wert ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
const knopf = (was: string, titel: string, id: number | string = '', art = 'wide') => `<button class="${art}" data-bestact="${was}"${id === '' ? '' : ` data-befund="${id}"`}>${titel}</button>`;
/** Dieser Befund ist gerade aufgeklappt */
let offen: number | null = null;

export const artFelder = () => '<h3>Art des Projekts</h3>' + wahl('art', 'Es handelt sich um', [['', 'Neubau'], ...Object.entries(ARTEN)], z.S.art)
  + (mitBestand(z.S) ? '<p class="note">In den Schritten „Geräte“ und „Leitungen“ legen Sie fest, was vorhanden ist und was neu kommt.</p>' : '');

/** Über Geräten, Leitungen und Prüfung: was wird erfasst, was gezeigt */
export function bestandLeiste(): string {
  const S = z.S;
  if (!mitBestand(S)) return '';
  const ohne = [...S.devs, ...S.cables, ...(S.netz ?? []), ...(S.netzleitungen ?? [])].filter((x) => !x.status).length;
  return '<div class="two">' + wahl('aufnahme', 'Ich erfasse', [['', 'Planung, neu'], ['1', 'Bestand']], S.aufnahme ? '1' : '') + wahl('blick', 'Der Plan zeigt', Object.entries(BLICKE), z.blick) + '</div>'
    + (S.aufnahme && ohne ? knopf('alles', `${ohne} ${ohne === 1 ? 'neues Teil' : 'neue Teile'} als Bestand übernehmen`) : '');
}

export function statusFeld(id: number): string {
  const t = finden(z.S, id);
  if (t?.k === 'walls' && mitBestand(z.S)) return wahl('bau', 'Beim Umbau', [['', 'Bleibt, wie sie ist'], ...Object.entries(BAU)], t.o.bau);
  if (!mitBestand(z.S) || (t?.k !== 'devs' && t?.k !== 'cables' && t?.k !== 'netz' && t?.k !== 'netzleitungen')) return '';
  return wahl('status', 'Status', [['', 'Neu'], ...Object.entries(STATUS)], t.o.status);
}

const ortName = (b: Befund) => {
  const t = b.an == null ? null : finden(z.S, b.an);
  return !t ? 'Ganze Anlage' : t.k === 'devs' ? geraetOrtName(t.o.id) : t.k === 'labels' ? t.o.name : t.k === 'cables' ? 'Leitung' : t.k === 'netz' || t.k === 'netzleitungen' ? netzText(z.S, t.o.id) : 'Plan';
};
const datum = (d?: string) => (d ? d.split('-').reverse().join('.') : '');

const fotoReihe = (b: Befund) => (b.fotos?.length ? `<div class="fotos">${b.fotos.map((f, i) => `<figure>${fotoBild(f, `Foto ${i + 1}`)}<button data-bestact="fotoweg" data-befund="${b.id}" data-foto="${f}" aria-label="Foto ${i + 1} entfernen">×</button></figure>`).join('')}</div>` : '');

function befund(b: Befund, mitOrt: boolean): string {
  const auf = offen === b.id, art = b.erledigt || b.stufe === 'ok' ? 'ok' : b.stufe === 'gefahr' ? 'unzulaessig' : 'pruefen';
  const kopf = `<button class="row" data-bestact="auf" data-befund="${b.id}" aria-expanded="${auf}"><span><div class="stufe ${art}"><span>${esc(b.text || 'Neuer Befund')}</span></div><small>${b.erledigt ? 'Erledigt' : BEFUNDE[b.stufe]}${mitOrt ? `, ${esc(ortName(b))}` : ''}${b.frist && !b.erledigt ? `, bis ${datum(b.frist)}` : ''}</small></span><b>${auf ? 'schließen' : 'bearbeiten'}</b></button>`;
  if (!auf) return kopf;
  const id = b.id, feld = (k: string, titel: string, wert = '', mehr = '') => `<label>${titel}<input id="b-${k}${id}" data-best="${k}" data-befund="${id}" value="${esc(wert)}" ${mehr}></label>`;
  return kopf + '<div class="befund">' + feld('text', 'Was ist aufgefallen?', b.text, 'maxlength="500" list="typisch"') + `<datalist id="typisch">${TYPISCH.map((t) => `<option value="${esc(t)}">`).join('')}</datalist>`
    + wahl('stufe', 'Einstufung', Object.entries(BEFUNDE), b.stufe, id) + feld('frist', 'Zu erledigen bis', b.frist, 'type="date" max="2999-12-31"')
    + feld('entscheidung', 'Entscheidung und Begründung', b.entscheidung, 'maxlength="1000"') + feld('wer', 'Entschieden von', b.wer, 'maxlength="80"')
    + `<label class="chk"><input type="checkbox" id="b-erledigt${id}" data-best="erledigt" data-befund="${id}"${b.erledigt ? ' checked' : ''}>Erledigt</label>` + fotoReihe(b) + knopf('foto', 'Foto hinzufügen', id) + knopf('weg', 'Befund löschen', id) + '</div>';
}
/** Befunde am ausgewählten Gerät, an der Leitung oder am Raum */
export const befundeAn = (id: number) => (!mitBestand(z.S) ? '' : '<h3>Befunde</h3>' + befundeSortiert(z.S).filter((b) => b.an === id).map((b) => befund(b, false)).join('') + knopf('neu', 'Befund festhalten', id) + knopf('neufoto', 'Foto festhalten', id));

/** Im Schritt „Prüfen“ */
export function befundListe(): string {
  if (!mitBestand(z.S)) return '';
  const punkte = offenePunkte(z.S);
  return rundgangListe() + '<h3>Befunde</h3>' + befundeSortiert(z.S).map((b) => befund(b, true)).join('') + knopf('neu', 'Befund zur ganzen Anlage festhalten')
    + (punkte.length ? '<h3>Vor Ort zu klären</h3>' + punkte.map((p) => `<div class="stufe pruefen"><span>${esc(p)}</span></div>`).join('') : '')
    + '<p class="note">Ob Vorhandenes bleiben darf (Bestandsschutz), entscheidet die App nicht. Halten Sie Entscheidung und Begründung beim Befund fest.</p>';
}

export function bestandEingabe(el: HTMLInputElement | HTMLSelectElement) {
  const k = el.dataset.best!, wert = el.value.trim(), S = z.S;
  if (k === 'blick') { z.blick = el.value as Blick; return zeichnen(); }
  if (k === 'art') {
    return aendern(() => {
      const war = S.art;
      if (wert) S.art = wert as Projektart; else { delete S.art; delete S.aufnahme; }
      // Am Anfang steht die Aufnahme; bei fertigen Plänen entscheidet der Nutzer selbst
      if (wert === 'bestand' || (wert && !war && !S.devs.length)) S.aufnahme = true;
    });
  }
  if (k === 'bau') {
    const t = z.sel == null ? null : finden(S, z.sel);
    if (t?.k === 'walls') aendern(() => { if (wert) t.o.bau = wert as 'neu'; else delete t.o.bau; });
    return;
  }
  if (k === 'rundgang') {
    const p = el.dataset.punkt!;
    return aendern(() => {
      const l = (S.rundgang ?? []).filter((x) => x !== p);
      if ((el as HTMLInputElement).checked) l.push(p);
      if (l.length) S.rundgang = l; else delete S.rundgang;
    });
  }
  if (k === 'aufnahme') return aendern(() => { if (wert) S.aufnahme = true; else delete S.aufnahme; });
  if (k === 'status') {
    const t = finden(S, z.sel);
    if (t?.k !== 'devs' && t?.k !== 'cables' && t?.k !== 'netz' && t?.k !== 'netzleitungen') return;
    return aendern(() => { if (wert) t.o.status = wert as Baustatus; else delete t.o.status; });
  }
  const b = S.befunde?.find((x) => x.id === +el.dataset.befund!);
  if (!b) return;
  if (k === 'frist' && wert && !istTag(wert)) return zeichnen();
  aendern(() => {
    if (k === 'text') b.text = wert;
    else if (k === 'stufe') b.stufe = wert as Befund['stufe'];
    else if (k === 'erledigt') { if ((el as HTMLInputElement).checked) b.erledigt = true; else delete b.erledigt; }
    else if (k === 'frist' || k === 'entscheidung' || k === 'wer') { if (wert) b[k] = wert; else delete b[k]; }
  });
}

export function bestandKlick(el: HTMLButtonElement) {
  const was = el.dataset.bestact, id = el.dataset.befund == null ? undefined : +el.dataset.befund;
  if (was === 'auf') { offen = offen === id ? null : id!; return zeichnen(); }
  if (was === 'foto' || was === 'neufoto') {
    if (z.nurLesen) return;
    return fotoAufnehmen((foto) => {
      const S = z.S;
      let b = was === 'foto' ? S.befunde?.find((x) => x.id === id) : undefined;
      if (!b) {
        offen = neueId(S);
        b = { id: offen, stufe: 'ok', text: 'Foto', ...(id != null && was === 'neufoto' && finden(S, id) ? { an: id } : {}) };
        (S.befunde ??= []).push(b);
      }
      (b.fotos ??= []).push(foto);
    });
  }
  if (was === 'zeigen') {
    const t = finden(z.S, id!);
    if (!t) return;
    z.sel = id!;
    if ('g' in t.o && typeof t.o.g === 'number') z.g = t.o.g;
    return zeichnen();
  }
  aendern(() => {
    const S = z.S;
    if (was === 'fotoweg') {
      const b = S.befunde?.find((x) => x.id === id);
      if (b) { b.fotos = b.fotos?.filter((f) => f !== el.dataset.foto); if (!b.fotos?.length) delete b.fotos; }
    } else if (was === 'alles') allesAlsBestand(S);
    else if (was === 'neu') { offen = neueId(S); (S.befunde ??= []).push({ id: offen, stufe: 'mangel', text: '', ...(id == null ? {} : { an: id }) }); }
    else if (was === 'weg') { S.befunde = S.befunde?.filter((b) => b.id !== id); if (!S.befunde?.length) delete S.befunde; }
  });
}

/** Bedarf vor und nach den Arbeiten, je Außenleiter */
export function bilanzVergleich(): string {
  const heute = z.heute, neu = z.pruefung?.anschluss;
  if (!heute || !neu) return '';
  const t = (b: number[]) => (z.S.anschluss!.ph === 1 ? b.slice(0, 1) : b).map((s, i) => `L${i + 1} ${zahl(s, 1)} A`).join(', ');
  return `<p>Bestand: ${t(heute.bedarf)}<br>Nach den Arbeiten: ${t(neu.bedarf)}</p>`;
}

function rundgangListe() {
  const l = rundgang(z.S);
  return `<h3>Rundgang, ${l.filter((p) => p.fertig).length} von ${l.length} erledigt</h3>` + l.map((p) => `<div class="rundgang"><label class="chk"><input type="checkbox" id="b-rundgang${p.id}" data-best="rundgang" data-punkt="${p.id}"${p.fertig ? ' checked' : ''}><span>${esc(p.name)}<small>${esc(p.hilfe)}</small></span></label>${p.an == null ? '' : `<button data-bestact="zeigen" data-befund="${p.an}">Zeigen</button>`}</div>`).join('');
}
const rundgangBlatt = () => {
  const offen = rundgang(z.S).filter((p) => !p.fertig);
  return `<h3>Rundgang</h3><p>${offen.length ? `Noch nicht aufgenommen: ${esc(offen.map((p) => p.name).join(', '))}.` : 'Alle Stellen sind aufgenommen.'}</p>`;
};
const fotoBlatt = (l: Befund[]) => {
  const f = l.filter((b) => b.fotos?.length);
  return f.length ? `<h3>Fotos</h3><div class="fotoblatt">${f.flatMap((b) => b.fotos!.map((x) => `<figure>${fotoBild(x, b.text)}<figcaption>${esc(ortName(b))}: ${esc(b.text)}${fotoSatz(x)}</figcaption></figure>`)).join('')}</div>` : '';
};

export function bestandInhalt(): string {
  const S = z.S, befunde = befundeSortiert(S), punkte = offenePunkte(S), raus = rueckbauListe(S, (id) => z.wege.get(id)?.l ?? null);
  const anzahl = (s: Baustatus | undefined) => S.devs.filter((d) => d.status === s).length;
  const teile = ([['bestand', 'bleiben'], ['aendern', 'werden ersetzt'], ['rueckbau', 'werden zurückgebaut'], ['vermutet', 'sind nur vermutet']] as const).filter(([s]) => anzahl(s)).map(([s, t]) => `${anzahl(s)} ${t}`);
  return `<p>Art: ${S.art ? ARTEN[S.art] : 'Neubau'}. Geräte im Bestand: ${teile.join(', ') || 'keine'}. Neu: ${anzahl(undefined)}.</p>${bilanzVergleich()}`
    + rundgangBlatt() + `<h3>Befunde</h3>${befunde.length ? `<table><thead><tr><th>Einstufung</th><th>Ort</th><th>Befund</th><th>Frist</th><th>Entscheidung</th></tr></thead><tbody>${befunde.map((b) => `<tr><td>${BEFUNDE[b.stufe]}${b.erledigt ? '<br><b>erledigt</b>' : ''}</td><td>${esc(ortName(b))}</td><td>${esc(b.text || 'ohne Beschreibung')}</td><td>${datum(b.frist)}</td><td>${esc(b.entscheidung ?? 'offen')}${b.wer ? `<br><small>${esc(b.wer)}</small>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p>Keine Befunde festgehalten.</p>'}`
    + (punkte.length ? `<h3>Vor Ort zu klären</h3><ul>${punkte.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : '')
    + fotoBlatt(befunde)
    + (raus.length ? `<h3>Rückbau</h3><table><thead><tr><th>Teil</th><th class="r">Menge</th><th>Freigeschaltet am</th><th>Name</th></tr></thead><tbody>${raus.map((r) => `<tr><td>${esc(r.name)}</td><td class="r">${kurz(r.menge)} ${r.einheit}</td><td></td><td></td></tr>`).join('')}</tbody></table>` : '')
    + '<p>Dieses Blatt beurteilt nicht, ob für vorhandene Teile Bestandsschutz gilt.</p>';
}
