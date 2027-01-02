/** Übergabe an Handwerkersoftware: Leistungsverzeichnis als GAEB DA XML 3.3 (X83) und Tabelle für Excel und CSV. Reine Funktionen ohne Oberfläche. */
import type { Projekt } from '../modell/typen';
import { angebotRechnen, aufmassRechnen } from './angebot';
import type { Materialliste } from './material';
import { zipBauen } from './zip';

export type Mengen = 'plan' | 'aufmass';
export interface Leistung { oz: string; gruppe: string; name: string; menge: number; einheit: string; hersteller?: string; nr?: string; /** Material je Einheit, netto */ material: number | null; /** mit Material und Montage, netto */ ep: number | null }

/** Positionen mit Ordnungszahl. Das pauschale Kleinmaterial fehlt, denn es ist ein Zuschlag der Kalkulation und keine Leistung. */
export function leistungen(S: Projekt, m: Materialliste, mengen: Mengen = 'plan'): Leistung[] {
  const artikel = new Map(m.positionen.map((p) => [p.key, p])), titel = new Map<string, number>();
  return (mengen === 'aufmass' ? aufmassRechnen(S, m) : angebotRechnen(S, m)).zeilen.filter((x) => !x.klein && x.menge > 0).map((x) => {
    const n = (titel.get(x.gruppe) ?? 0) + 1, p = x.key ? artikel.get(x.key) : undefined;
    titel.set(x.gruppe, n);
    const t = [...titel.keys()].indexOf(x.gruppe) + 1;
    return {
      oz: `${String(t).padStart(2, '0')}.${String(n * 10).padStart(4, '0')}`, gruppe: x.gruppe, name: p?.name ?? x.name, menge: x.menge, einheit: x.einheit,
      ...(p?.hersteller ? { hersteller: p.hersteller } : {}), ...(p?.nr ? { nr: p.nr } : {}), material: (x.key ? S.preise?.[x.key] : undefined) ?? null, ep: x.ep,
    };
  });
}

/** Zeichen, die in XML 1.0 auch maskiert verboten sind, fallen weg. */
export const xml = (t: string) => t.replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** Eine Zeile mit höchstens n Zeichen, möglichst am Wortende getrennt */
export function kuerzen(t: string, n: number): string {
  const s = [...t.replace(/\s+/g, ' ').trim()];
  if (s.length <= n) return s.join('');
  const teil = s.slice(0, n).join(''), wort = teil.lastIndexOf(' ');
  return (s[n] === ' ' || wort < n / 2 ? teil : teil.slice(0, wort)).trim().replace(/[,;:–-]+$/, '');
}

/** GAEB erlaubt für die Einheit höchstens vier Zeichen. */
const EINHEIT: Record<string, string> = { stück: 'St', stk: 'St', 'stk.': 'St', st: 'St', meter: 'm', stunde: 'h', stunden: 'h', std: 'h', 'std.': 'h', pauschal: 'psch', pauschale: 'psch', tag: 'd', tage: 'd' };
export const gaebEinheit = (e: string) => EINHEIT[e.trim().toLowerCase()] ?? [...e.trim()].slice(0, 4).join('');

/** Angebotsaufforderung (Austauschphase 83): Positionen mit Mengen und ohne Preise. Kunde und Anschrift gehen nicht mit. */
export function gaebX83(S: Projekt, l: Leistung[], { datum, version, hinweis }: { datum: string; version: string; hinweis: string }): string {
  if (!l.length) throw new Error('Keine Positionen für die Ausgabe.');
  const feld = (tag: string, t: string) => `<${tag}>${xml(t)}</${tag}>`, text = (tag: string, zeilen: string[]) => `<${tag}>${zeilen.map((x) => `<p><span>${xml(x)}</span></p>`).join('')}</${tag}>`;
  const name = S.name.trim() || 'Elektroinstallation', gruppen = [...new Set(l.map((x) => x.gruppe))].map((g) => [g, l.filter((x) => x.gruppe === g)] as const), breite = Math.max(4, ...l.map((x) => x.oz.length - x.oz.indexOf('.') - 1));
  const position = (x: Leistung, i: number) => {
    const qu = gaebEinheit(x.einheit) || 'St', fremd = qu !== x.einheit.trim() && !EINHEIT[x.einheit.trim().toLowerCase()];
    return `<Item ID="P${i}" RNoPart="${x.oz.split('.')[1].padStart(breite, '0')}">${qu === 'psch' ? '<LumpSumItem>Yes</LumpSumItem>' : ''}<Qty>${x.menge.toFixed(3)}</Qty>${feld('QU', qu)}<Description><CompleteText><DetailTxt>`
      + text('Text', [x.name, ...(x.hersteller || x.nr ? [`Fabrikat: ${[x.hersteller, x.nr].filter(Boolean).join(' ')}`] : []), ...(fremd && x.einheit.trim() ? [`Einheit: ${x.einheit}`] : [])])
      + `</DetailTxt><OutlineText><OutlTxt>${text('TextOutlTxt', [kuerzen(x.name, 70)])}</OutlTxt></OutlineText></CompleteText></Description></Item>`;
  };
  let i = 0;
  return '<?xml version="1.0" encoding="UTF-8"?>\n<GAEB xmlns="http://www.gaeb.de/GAEB_DA_XML/DA83/3.3">'
    + `<GAEBInfo><Version>3.3</Version><VersDate>2021-05</VersDate>${feld('Date', datum)}${feld('ProgSystem', `Elektroplaner ${version}`)}<ProgName>Elektroplaner</ProgName></GAEBInfo>`
    + `<PrjInfo>${feld('NamePrj', kuerzen(name, 20))}${feld('LblPrj', kuerzen(name, 60))}${text('Descrip', [hinweis])}<Cur>EUR</Cur><CurLbl>Euro</CurLbl></PrjInfo>`
    + `<Award><DP>83</DP><AwardInfo><Cur>EUR</Cur><CurLbl>Euro</CurLbl></AwardInfo><BoQ ID="LV"><BoQInfo><Name>Elektro</Name>${feld('LblBoQ', kuerzen(`Elektroinstallation ${name}`, 60))}<OutlCompl>AllTxt</OutlCompl>`
    + `<BoQBkdn><Type>BoQLevel</Type><Length>2</Length><Num>Yes</Num></BoQBkdn><BoQBkdn><Type>Item</Type><Length>${breite}</Length><Num>Yes</Num></BoQBkdn></BoQInfo><BoQBody>`
    + gruppen.map(([g, ps]) => { const t = ps[0].oz.split('.')[0]; return `<BoQCtgy ID="T${t}" RNoPart="${t}">${text('LblTx', [g])}<BoQBody><Itemlist>${ps.map((x) => position(x, ++i)).join('')}</Itemlist></BoQBody></BoQCtgy>`; }).join('')
    + '</BoQBody></BoQ></Award></GAEB>\n';
}

export type Zelle = string | number | null;
export const tabelle = (l: Leistung[]): Zelle[][] => [
  ['Position', 'Gruppe', 'Bezeichnung', 'Menge', 'Einheit', 'Hersteller', 'Artikelnummer', 'Materialpreis netto in Euro', 'Einzelpreis netto mit Montage in Euro'],
  ...l.map((x) => [x.oz, x.gruppe, x.name, x.menge, x.einheit, x.hersteller ?? null, x.nr ?? null, x.material, x.ep]),
];

/** Kleinste gültige Excel-Datei mit einem Blatt. Texte stehen als Text in den Zellen, Formeln gibt es keine. */
export function xlsx(blatt: string, zeilen: Zelle[][]): Uint8Array<ArrayBuffer> {
  const kopf = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', pakete = 'http://schemas.openxmlformats.org/package/2006', dok = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', art = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const breite = zeilen[0].map((_, j) => Math.min(60, Math.max(...zeilen.map((z) => String(z[j] ?? '').length)) + 2));
  const zelle = (v: Zelle, i: number, j: number) => {
    const ort = `${String.fromCharCode(65 + j)}${i + 1}`, s = i ? '' : ' s="1"';
    return v == null ? '' : typeof v === 'number' ? `<c r="${ort}"${s}><v>${v}</v></c>` : `<c r="${ort}"${s} t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
  };
  const dateien = {
    '[Content_Types].xml': `<Types xmlns="${pakete}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${art}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${art}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${art}.styles+xml"/></Types>`,
    '_rels/.rels': `<Relationships xmlns="${pakete}/relationships"><Relationship Id="rId1" Type="${dok}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="${ns}" xmlns:r="${dok}"><sheets><sheet name="${xml(blatt.replace(/[\\/?*[\]:']/g, ' ').slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${pakete}/relationships"><Relationship Id="rId1" Type="${dok}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${dok}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Standard" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${breite.map((b, j) => `<col min="${j + 1}" max="${j + 1}" width="${b}" customWidth="1"/>`).join('')}</cols><sheetData>${zeilen.map((z, i) => `<row r="${i + 1}">${z.map((v, j) => zelle(v, i, j)).join('')}</row>`).join('')}</sheetData></worksheet>`,
  };
  const text = new TextEncoder();
  return zipBauen(Object.entries(dateien).map(([name, inhalt]) => ({ name, inhalt: text.encode(kopf + inhalt) })));
}
