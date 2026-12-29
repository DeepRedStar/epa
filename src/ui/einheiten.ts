/** Bedienung für Wohnungen und Zähler. */
import { geraetName, neueId } from '../modell/projekt';
import type { Geraet } from '../modell/typen';
import type { Meldung } from '../rechnen/stromkreis';
import { esc, kurz, zahl } from './hilfen';
import { aendern, z } from './zustand';

const strom = (s: number[]) => (z.S.anschluss?.ph === 1 ? [s[0] + s[1] + s[2]] : s).map((x) => zahl(x, 1)).join(' / ') + ' A';
export function einheitenTabelle() {
  const l = z.pruefung?.einheiten?.liste ?? [];
  return `<table><thead><tr><th>Wohnung</th><th>Zähler</th><th>Verteiler</th><th class="r">Stromkreise</th><th class="r">Vorsicherung</th><th class="r">Bedarf je Außenleiter</th></tr></thead><tbody>${l.map((x) => `<tr><td>${esc(x.name)}</td><td>${esc(x.zaehler ?? 'offen')}</td><td>${x.verteiler.map(esc).join(', ') || (x.id == null ? 'Hauptverteiler' : 'fehlt')}</td><td class="r">${x.kreise}</td><td class="r">${x.In.map((n) => `${kurz(n)} A`).join(', ')}</td><td class="r">${strom(x.strom)}</td></tr>`).join('')}</tbody></table>`;
}
export function einheitenFelder(meldungen: (ms: Meldung[]) => string) {
  const l = z.S.einheiten ?? [], p = z.pruefung?.einheiten;
  return '<h3>Wohnungen und Zähler</h3>' + (l.length ? meldungen(p?.meldungen ?? []) : '<p class="note">Nur für Mehrfamilienhäuser: Jede Wohnung bekommt einen eigenen Unterverteiler und Zähler.</p>')
    + l.map((e) => `<div class="two"><label>Name<input id="eh-${e.id}-name" data-einheit="name" data-id="${e.id}" maxlength="60" value="${esc(e.name)}"></label><label>Zählernummer<input id="eh-${e.id}-zaehler" data-einheit="zaehler" data-id="${e.id}" maxlength="40" value="${esc(e.zaehler ?? '')}" placeholder="noch offen"></label></div><button class="wide" data-einheitact="weg" data-id="${e.id}">${esc(e.name)} entfernen</button>`).join('')
    + '<button class="wide" data-einheitact="neu">Wohnung hinzufügen</button>' + (l.length ? '<p class="note">Welche Wohnung ein Unterverteiler versorgt, wählen Sie am Unterverteiler im Schritt „Geräte“.</p>' : '');
}
/** Am Unterverteiler */
export const einheitWahl = (d: Geraet) => (d.t === 'sub' && z.S.einheiten?.length
  ? `<label>Gehört zu<select id="eh-wahl" data-einheit="wahl" data-id="${d.id}"><option value="">Allgemeinstrom</option>${z.S.einheiten.map((e) => `<option value="${e.id}"${e.id === d.einheit ? ' selected' : ''}>${esc(e.name)}</option>`).join('')}</select></label>` : '');
export function einheitEingabe(el: HTMLInputElement | HTMLSelectElement) {
  const id = +el.dataset.id!, k = el.dataset.einheit!, w = el.value.trim();
  aendern(() => {
    if (k === 'wahl') { const d = z.S.devs.find((x) => x.id === id); if (d?.t === 'sub') { if (w) d.einheit = +w; else delete d.einheit; } return; }
    const e = z.S.einheiten?.find((x) => x.id === id);
    if (!e) return;
    if (k === 'name') e.name = w || e.name;
    else if (w) e.zaehler = w; else delete e.zaehler;
  });
}
export function einheitKlick(was: string, id: number) {
  aendern(() => {
    const S = z.S;
    if (was === 'neu') {
      const neu = neueId(S), l = (S.einheiten ??= []);
      let n = l.length + 1;
      while (l.some((e) => e.name === `Wohnung ${n}`)) n++;
      l.push({ id: neu, name: `Wohnung ${n}` });
      // Ein Unterverteiler, der schon so heißt, gehört dazu
      for (const d of S.devs) if (d.t === 'sub' && d.einheit == null && geraetName(d) === `Wohnung ${n}`) d.einheit = neu;
    } else {
      S.einheiten = S.einheiten?.filter((e) => e.id !== id);
      if (!S.einheiten?.length) delete S.einheiten;
      for (const d of S.devs) if (d.t === 'sub' && d.einheit === id) delete d.einheit;
    }
  });
}
