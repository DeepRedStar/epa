/** Schreibt Zeichnungen als DXF im Format AutoCAD 2000 (AC1015). Kennt nur Linien und Texte, den Plan setzt `ui/dxfplan.ts` zusammen. */
import type { Punkt } from '../modell/typen';

export type Strich = 'GESTRICHELT' | 'PUNKTIERT' | 'STRICHPUNKT';
/** Farbe nach dem AutoCAD-Farbindex, Strichstärke in 1/100 mm */
export interface CadEbene { farbe: number; strich?: Strich; staerke?: number; /** Gefroren, also unsichtbar, bis jemand die Ebene im CAD auftaut */ aus?: true }
/** Ohne Farbe und Strich gilt die Ebene */
interface Stil { e: string; farbe?: number; strich?: Strich }
/** Längen in Metern, y nach unten wie im Plan, Winkel in Grad im Uhrzeigersinn */
export type Form = { t: 'linie'; p: Punkt[]; zu?: boolean } | { t: 'bogen'; m: Punkt; r: number; von: number; bis: number } | { t: 'kreis'; m: Punkt; r: number }
  | { t: 'text'; p: Punkt; h: number; text: string; /** Beginnt am Punkt statt dort die Mitte zu haben */ links?: boolean }
  | { t: 'zeichen'; p: Punkt; name: string; dreh?: number };
export type Element = Form & Stil;

export interface Zeichnung {
  ebenen: Record<string, CadEbene>;
  /** Zeichen, die oft vorkommen; im CAD sind es Blöcke */
  bloecke: Record<string, Form[]>;
  elemente: Element[];
  /** Kennzahl der Zeichnungseinheit: 1 Zoll, 4 mm, 5 cm, 6 m, 0 ohne */
  einheit: number;
  /** Zeichnungseinheiten je Meter */
  je: number;
  /** Wo der Nullpunkt des Plans in der Zeichnung liegt */
  ursprung: Punkt;
}

/** Windows-1252, der übliche Zeichensatz dieses Formats: die Zeichen 128 bis 159, alles andere bis 255 steht an seiner Stelle */
const WINDOWS = '€\0‚ƒ„…†‡ˆ‰Š‹Œ\0Ž\0\0‘’“”•–—˜™š›œ\0žŸ';
const byte = (c: string) => { const n = c.charCodeAt(0), w = c === '\0' ? -1 : WINDOWS.indexOf(c); return w >= 0 ? 128 + w : n < 128 || (n > 159 && n < 256) ? n : -1; };
/**
 * Text für eine Zeile. Ein Zeilenumbruch darin würde den Aufbau der Datei zerstören. Was nicht im Zeichensatz steht, wird zum Code;
 * %% und ^ leiten im CAD Sonderzeichen ein.
 */
export function dxfText(t: string): string {
  let r = '';
  for (const c of t.replace(/[\s\p{Cc}\u2028\u2029]+/gu, ' ').trim().replace(/%{2,}/g, '%')) {
    const n = c.codePointAt(0)!, x = n > 0xffff || (n >= 0xd800 && n < 0xe000) ? '?' : byte(c) < 0 || c === '\\' || c === '^' ? '\\U+' + n.toString(16).toUpperCase().padStart(4, '0') : c;
    if (r.length + x.length > 250) break;
    r += x;
  }
  return r;
}

/** Strichmuster in Metern: Strich positiv, Lücke negativ */
const MUSTER: Record<Strich, number[]> = { GESTRICHELT: [0.12, -0.08], PUNKTIERT: [0.02, -0.06], STRICHPUNKT: [0.25, -0.08, 0.04, -0.08] };
const rund = (v: number) => String(+v.toFixed(6));
const grad = (v: number) => rund(((v % 360) + 360) % 360);

export function dxfSchreiben({ ebenen, bloecke, elemente, einheit, je, ursprung }: Zeichnung): Uint8Array<ArrayBuffer> {
  let nr = 0x10;
  const neu = () => (nr++).toString(16).toUpperCase(), zeilen: (string | number)[] = [];
  const g = (...paare: (string | number)[]) => { zeilen.push(...paare); };
  const X = ([x, y]: Punkt, o: Punkt = ursprung): Punkt => [o[0] + x * je, o[1] - y * je];

  const grenze = [Infinity, Infinity, -Infinity, -Infinity];
  for (const f of elemente) for (const p of f.t === 'linie' ? f.p : [f.t === 'bogen' || f.t === 'kreis' ? f.m : f.p]) {
    const [x, y] = X(p), r = (f.t === 'bogen' || f.t === 'kreis' ? f.r : f.t === 'zeichen' ? 0.3 : 0) * je;
    grenze[0] = Math.min(grenze[0], x - r); grenze[1] = Math.min(grenze[1], y - r); grenze[2] = Math.max(grenze[2], x + r); grenze[3] = Math.max(grenze[3], y + r);
  }
  const [x0, y0, x1, y1] = elemente.length ? grenze : [0, 0, 1, 1];

  /** Ein Element; in Blöcken liegt alles auf Ebene 0 und übernimmt Farbe und Strich von der Stelle, an der der Block steht */
  const form = (f: Form & Partial<Stil>, besitzer: string, o?: Punkt) => {
    const p = (q: Punkt, c = 0) => { const [x, y] = X(q, o); g(10 + c, rund(x), 20 + c, rund(y), 30 + c, 0); };
    const kopf = (art: string, klasse: string) => {
      g(0, art, 5, neu(), 330, besitzer, 100, 'AcDbEntity', 8, f.e ?? '0');
      if (!f.e) g(6, 'BYBLOCK', 62, 0, 370, -2);
      else { if (f.strich) g(6, f.strich); if (f.farbe) g(62, f.farbe); }
      g(100, klasse);
    };
    if (f.t === 'linie' && f.p.length === 2) { kopf('LINE', 'AcDbLine'); p(f.p[0]); p(f.p[1], 1); }
    else if (f.t === 'linie') {
      kopf('LWPOLYLINE', 'AcDbPolyline');
      // 128: Strichmuster laufen über die Ecken weiter
      g(90, f.p.length, 70, (f.zu ? 1 : 0) + 128, 43, 0);
      for (const q of f.p) { const [x, y] = X(q, o); g(10, rund(x), 20, rund(y)); }
    } else if (f.t === 'kreis') { kopf('CIRCLE', 'AcDbCircle'); p(f.m); g(40, rund(f.r * je)); }
    // Im CAD zeigt y nach oben und Winkel laufen gegen den Uhrzeigersinn
    else if (f.t === 'bogen') { kopf('ARC', 'AcDbCircle'); p(f.m); g(40, rund(f.r * je), 100, 'AcDbArc', 50, grad(-f.bis), 51, grad(-f.von)); }
    else if (f.t === 'zeichen') { kopf('INSERT', 'AcDbBlockReference'); g(2, f.name); p(f.p); g(50, grad(-(f.dreh ?? 0))); }
    else {
      kopf('TEXT', 'AcDbText');
      p(f.p); g(40, rund(f.h * je), 1, dxfText(f.text), 7, 'Standard', 72, f.links ? 0 : 1); p(f.p, 1); g(100, 'AcDbText', 73, 2);
    }
  };

  const abschnitt = (name: string, f: () => void) => { g(0, 'SECTION', 2, name); f(); g(0, 'ENDSEC'); };
  const tabelle = (name: string, satz: string, eintraege: [string, (string | number)[]][], kennungen?: Map<string, string>) => {
    const t = neu();
    g(0, 'TABLE', 2, name, 5, t, 330, 0, 100, 'AcDbSymbolTable', 70, eintraege.length);
    if (name === 'DIMSTYLE') g(100, 'AcDbDimStyleTable');
    for (const [n, rest] of eintraege) {
      const h = neu();
      kennungen?.set(n, h);
      g(0, name, name === 'DIMSTYLE' ? 105 : 5, h, 330, t, 100, 'AcDbSymbolTableRecord', 100, satz, 2, n, ...rest);
    }
    g(0, 'ENDTAB');
  };
  const raeume = new Map<string, string>(), namen = ['*Model_Space', '*Paper_Space', ...Object.keys(bloecke)];

  abschnitt('TABLES', () => {
    tabelle('VPORT', 'AcDbViewportTableRecord', [['*Active', [70, 0, 10, 0, 20, 0, 11, 1, 21, 1, 12, rund((x0 + x1) / 2), 22, rund((y0 + y1) / 2), 13, 0, 23, 0, 14, 1, 24, 1, 15, 1, 25, 1, 16, 0, 26, 0, 36, 1, 17, 0, 27, 0, 37, 0,
      40, rund(Math.max(y1 - y0, (x1 - x0) / 1.5) * 1.1), 41, 1.5, 42, 50, 43, 0, 44, 0, 50, 0, 51, 0, 71, 0, 72, 1000, 73, 1, 74, 3, 75, 0, 76, 0, 77, 0, 78, 0]]]);
    tabelle('LTYPE', 'AcDbLinetypeTableRecord', [
      ...['ByBlock', 'ByLayer', 'Continuous'].map((n): [string, (string | number)[]] => [n, [70, 0, 3, '', 72, 65, 73, 0, 40, 0]]),
      ...Object.entries(MUSTER).map(([n, m]): [string, (string | number)[]] => [n, [70, 0, 3, '', 72, 65, 73, m.length, 40, rund(m.reduce((s, v) => s + Math.abs(v), 0) * je), ...m.flatMap((v) => [49, rund(v * je), 74, 0])]]),
    ]);
    tabelle('LAYER', 'AcDbLayerTableRecord', Object.entries({ 0: { farbe: 7 }, ...ebenen } as Record<string, CadEbene>).map(([n, e]) => [n, [70, e.aus ? 1 : 0, 62, e.farbe, 6, e.strich ?? 'Continuous', 370, e.staerke ?? -3]]));
    tabelle('STYLE', 'AcDbTextStyleTableRecord', [['Standard', [70, 0, 40, 0, 41, 1, 50, 0, 71, 0, 42, rund(0.12 * je), 3, 'arial.ttf', 4, '']]]);
    tabelle('VIEW', '', []);
    tabelle('UCS', '', []);
    tabelle('APPID', 'AcDbRegAppTableRecord', [['ACAD', [70, 0]]]);
    tabelle('DIMSTYLE', 'AcDbDimStyleTableRecord', [['Standard', [70, 0]]]);
    tabelle('BLOCK_RECORD', 'AcDbBlockTableRecord', namen.map((n) => [n, [340, 0]]), raeume);
  });
  abschnitt('BLOCKS', () => {
    for (const n of namen) {
      const b = raeume.get(n)!;
      g(0, 'BLOCK', 5, neu(), 330, b, 100, 'AcDbEntity', 8, 0, 100, 'AcDbBlockBegin', 2, n, 70, 0, 10, 0, 20, 0, 30, 0, 3, n, 1, '');
      for (const f of bloecke[n] ?? []) form(f, b, [0, 0]);
      g(0, 'ENDBLK', 5, neu(), 330, b, 100, 'AcDbEntity', 8, 0, 100, 'AcDbBlockEnd');
    }
  });
  abschnitt('ENTITIES', () => { for (const f of elemente) form(f, raeume.get('*Model_Space')!); });
  abschnitt('OBJECTS', () => {
    const wurzel = neu(), gruppen = neu();
    g(0, 'DICTIONARY', 5, wurzel, 330, 0, 100, 'AcDbDictionary', 281, 1, 3, 'ACAD_GROUP', 350, gruppen);
    g(0, 'DICTIONARY', 5, gruppen, 330, wurzel, 100, 'AcDbDictionary', 281, 1);
  });
  g(0, 'EOF');
  // Der Kopf nennt die nächste freie Kennung und entsteht deshalb zuletzt
  const rest = zeilen.splice(0);
  abschnitt('HEADER', () => g(9, '$ACADVER', 1, 'AC1015', 9, '$DWGCODEPAGE', 3, 'ANSI_1252', 9, '$INSBASE', 10, 0, 20, 0, 30, 0, 9, '$EXTMIN', 10, rund(x0), 20, rund(y0), 30, 0, 9, '$EXTMAX', 10, rund(x1), 20, rund(y1), 30, 0,
    9, '$LTSCALE', 40, 1, 9, '$TEXTSTYLE', 7, 'Standard', 9, '$CLAYER', 8, 0, 9, '$INSUNITS', 70, einheit, 9, '$MEASUREMENT', 70, 1, 9, '$HANDSEED', 5, nr.toString(16).toUpperCase()));
  return Uint8Array.from([...zeilen, ...rest].map((v, i) => (i % 2 ? v : String(v).padStart(3)) + '\r\n').join(''), byte);
}
