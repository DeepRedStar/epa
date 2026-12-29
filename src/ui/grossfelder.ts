/** Felder für Großverbraucher und Motoren, samt Auswahl aus Katalog und eigenen Vorlagen. */
import type { Anlaufart, FiArt, WandGeraet } from '../modell/typen';
import { geschoss, geschossVon } from '../modell/geschosse';
import { alsVorlage, ANLAUF, FI_ARTEN, istLink, KATALOG, MOTORSCHUTZ, vorlageAnwenden } from '../modell/grossgeraete';
import { geraet, geraetName } from '../modell/projekt';
import { energieFelder } from './energie';
import { esc, kurz, toast } from './hilfen';
import { aendern, z, zeichnen } from './zustand';

/** Auf dem Server pflegen Meister und Admins die Vorlagen der Firma */
const darfPflegen = () => z.ablage.art === 'browser' || (!!z.konto?.rolle && z.konto.rolle !== 'mitarbeiter');
const eigene = (name: string) => z.eigene.find((v) => v.name === name);
const kw = (v: { p?: number; motor?: object }) => (v.p == null ? '' : `, ${kurz(Math.round(v.p / 10) / 100)} kW`);

export function katalogAuswahl() {
  const gruppe = (titel: string, l: [string, string][]) => (l.length ? `<optgroup label="${titel}">${l.map(([w, t]) => `<option value="${w}">${esc(t)}</option>`).join('')}</optgroup>` : '');
  return '<label>Schnellauswahl<select id="f-gross" data-gross="vorlage"><option value="">Gerät wählen …</option>'
    + gruppe('Eigene Vorlagen', z.eigene.map((v, i) => [`e${i}`, v.name + kw(v)]))
    + KATALOG.map((k, i) => gruppe(k.titel, k.geraete.map((v, j) => [`${i}-${j}`, v.name + kw(v)]))).join('') + '</select></label>';
}
const zahlFeld = (k: string, titel: string, wert: number | undefined, min: number, max: number, schritt: number, leer = '') =>
  `<label>${titel}<input id="g-${k}" data-gross="${k}" type="number" inputmode="decimal" min="${min}" max="${max}" step="${schritt}" value="${wert ?? ''}" placeholder="${leer}"></label>`;
const wahl = (k: string, titel: string, werte: [string, string][], wert = '') =>
  `<label>${titel}<select id="g-${k}" data-gross="${k}">${werte.map(([w, t]) => `<option value="${w}"${w === wert ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
const haken = (k: string, titel: string, an: boolean) => `<label class="chk"><input type="checkbox" id="g-${k}" data-gross="${k}"${an ? ' checked' : ''}>${titel}</label>`;

const vorrangFeld = (d: WandGeraet) => {
  const l = z.S.devs.filter((x): x is WandGeraet => x.t === 'big' && x !== d && !x.antrieb && x.status !== 'rueckbau');
  return l.length && !d.antrieb ? wahl('vorrang', 'Abschalten, solange ein anderes Gerät läuft', [['', 'Nein'], ...l.map((x): [string, string] => [String(x.id), esc(geraetName(x))])], d.vorrang == null ? '' : String(d.vorrang)) : '';
};
export function grossFelder(d: WandGeraet): string {
  const m = d.motor, vorhanden = eigene(geraetName(d));
  return haken('eigen', 'Eigener Stromkreis', !!d.eigen) + haken('dauer', 'Läuft lange mit voller Leistung', !!d.dauer) + haken('steck', 'Anschluss über Steckdose', !!d.steck)
    + wahl('fi', 'FI-Typ laut Hersteller', [['', 'Keine Angabe'], ...FI_ARTEN.map((a): [string, string] => [a, `Typ ${a}`])], d.fi)
    + energieFelder(d)
    + wahl('antrieb', 'Antrieb am Fenster', [['', 'Nein'], ['rollladen', 'Rollladen'], ['jalousie', 'Jalousie'], ['markise', 'Markise']], d.antrieb?.art)
    + (d.antrieb ? haken('rettung', 'Fenster gehört zum Rettungsweg', !!d.antrieb.rettung) + (d.antrieb.rettung ? haken('hand', 'Öffnet auch bei Stromausfall, von Hand oder mit Akku', !!d.antrieb.hand) : '') + '<p class="note">Schalter und Antrieb verbinden Sie mit dem Werkzeug „Schaltung“.</p>' : '')
    + vorrangFeld(d)
    + haken('motor', 'Motor mit Werten vom Typenschild', !!m)
    + (m ? '<h3>Motor</h3><div class="two">' + zahlFeld('eta', 'Wirkungsgrad η', m.eta, 0.05, 1, 0.01, 'zum Beispiel 0,85') + zahlFeld('I', 'Bemessungsstrom in A', m.I, 0.05, 1000, 0.01, 'falls bekannt') + '</div>'
      + zahlFeld('k', 'Anlaufstrom, Vielfaches vom Bemessungsstrom', m.k, 1, 20, 0.1, 'laut Typenschild oder Hersteller')
      + wahl('start', 'Anlauf', Object.entries(ANLAUF), m.start ?? 'direkt')
      + wahl('schutz', 'Motorschutz', [['', 'Noch offen'], ...Object.entries(MOTORSCHUTZ)], m.schutz)
      + '<p class="note">Der Bemessungsstrom ersetzt die Rechnung aus Leistung, cos φ und η. Wiederanlauf nach Netzausfall und Not-Halt klären Sie bitte vor Ort.</p>' : '')
    + `<h3>Hersteller</h3><label>Hersteller und Typ<input id="g-typ" data-gross="typ" maxlength="80" value="${esc(d.typ ?? '')}"></label>`
    + `<label>Datenblatt, Webadresse<input id="g-link" data-gross="link" type="url" maxlength="500" placeholder="https://" value="${esc(d.link ?? '')}"></label>`
    + (d.link && istLink(d.link) ? `<p><a href="${esc(d.link)}" target="_blank" rel="noopener noreferrer">Datenblatt öffnen</a></p>` : '')
    + (darfPflegen() ? `<button class="wide" data-grossact="merken">${vorhanden ? 'Eigene Vorlage aktualisieren' : 'Als eigene Vorlage speichern'}</button>${vorhanden ? '<button class="wide" data-grossact="vergessen">Eigene Vorlage löschen</button>' : ''}` : '');
}

const gewaehlt = () => { const d = geraet(z.S, z.sel ?? -1); return d?.t === 'big' ? d : undefined; };

export function grossEingabe(el: HTMLInputElement | HTMLSelectElement) {
  const d = gewaehlt(), k = el.dataset.gross!, an = (el as HTMLInputElement).checked, text = el.value.trim();
  if (!d) return;
  let v: number | undefined;
  if (el.type === 'number') {
    if (el.validity.badInput) return zeichnen();
    const n = parseFloat(text), { min, max } = el as HTMLInputElement;
    v = Number.isFinite(n) ? Math.max(+min, Math.min(+max, n)) : undefined;
  }
  if (k === 'link' && text && !istLink(text)) { toast('Bitte eine vollständige Webadresse eingeben, zum Beispiel https://…'); return zeichnen(); }
  if (k === 'vorlage') {
    const [i, j] = text.split('-').map(Number), quelle = text[0] === 'e' ? z.eigene[+text.slice(1)] : KATALOG[i]?.geraete[j];
    if (quelle) aendern(() => vorlageAnwenden(d, quelle, geschoss(z.S, geschossVon(z.S, d))!.H - 0.1));
    return;
  }
  aendern(() => {
    const m = d.motor;
    if (k === 'eigen' || k === 'dauer' || k === 'steck') { if (an) d[k] = true; else delete d[k]; }
    else if (k === 'motor') { if (an) d.motor = {}; else delete d.motor; }
    else if (k === 'antrieb') { if (text) d.antrieb = { ...d.antrieb, art: text as 'rollladen' }; else delete d.antrieb; }
    else if ((k === 'rettung' || k === 'hand') && d.antrieb) { if (an) d.antrieb[k] = true; else delete d.antrieb[k]; }
    else if (k === 'vorrang') { if (text) d.vorrang = +text; else delete d.vorrang; }
    else if (k === 'fi') { if (text) d.fi = text as FiArt; else delete d.fi; }
    else if (k === 'typ' || k === 'link') { if (text) d[k] = text; else delete d[k]; }
    else if (m && (k === 'eta' || k === 'I' || k === 'k')) { if (v == null) delete m[k]; else m[k] = v; }
    else if (m && k === 'start') { if (text === 'direkt') delete m.start; else m.start = text as Anlaufart; }
    else if (m && k === 'schutz') { if (text) m.schutz = text as 'schalter'; else delete m.schutz; }
  });
}

export async function grossKlick(was: string) {
  const d = gewaehlt(), ablage = z.ablage;
  if (!d) return;
  const name = geraetName(d), alt = eigene(name);
  try {
    if (was === 'merken') await ablage.geraeteVorlageSpeichern(alsVorlage(d, name));
    else if (alt) await ablage.geraeteVorlageLoeschen(alt.id);
    if (z.ablage !== ablage) return;
    z.eigene = await ablage.geraeteVorlagen();
    toast(was === 'merken' ? `„${name}“ steht jetzt in der Schnellauswahl aller Projekte${ablage.art === 'server' ? ' Ihrer Firma' : ' in diesem Browser'}.` : `Vorlage „${name}“ gelöscht. Geräte in Projekten bleiben unverändert.`);
  } catch (e) { toast((e as Error).message, 6000); }
  zeichnen();
}
