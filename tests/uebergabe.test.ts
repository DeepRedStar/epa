import { crc32 as crcNode } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import regelDatei from '../public/regeln/regeln.json' with { type: 'json' };
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { beispielProjekt } from '../src/modell/projekt';
import { materialErmitteln } from '../src/rechnen/material';
import { projektPruefen } from '../src/rechnen/pruefung';
import { regelnPruefen } from '../src/rechnen/regeln';
import { gaebEinheit, gaebX83, kuerzen, leistungen, tabelle, xlsx } from '../src/rechnen/uebergabe';
import { crc32 } from '../src/rechnen/zip';

const R = regelnPruefen(regelDatei), K = { datum: '2027-01-02', version: '0.0.0', hinweis: 'Test' };
const S = () => { const s = beispielProjekt(); s.name = 'Haus "A" & <B>\u0001'; s.kunde = 'Geheim'; return s; };
const mat = (s: ReturnType<typeof S>) => { const w = wegeBerechnen(s); return materialErmitteln(s, w, projektPruefen(s, w, stromkreiseBilden(s), R), R); };

describe('Übergabe an Handwerkersoftware', () => {
  it('nummeriert je Gruppe und lässt Kleinmaterial und leere Mengen weg', () => {
    const s = S(), m = mat(s), k = m.positionen[0].key;
    s.preise = { [k]: 2 };
    s.angebot = { klein: 5, satz: 60, zeiten: { [k]: 30 }, zusatz: [{ text: 'Baustelle einrichten', menge: 1, einheit: 'pauschal', preis: 90 }, { text: 'Entfällt', menge: 0, einheit: 'h' }] };
    const l = leistungen(s, m);
    expect(l).toHaveLength(m.positionen.length + 1);
    expect(l[0]).toMatchObject({ oz: '01.0010', material: 2, ep: 32 });
    expect(new Set(l.map((x) => x.oz)).size).toBe(l.length);
    expect(l.at(-1)).toMatchObject({ name: 'Baustelle einrichten', material: null, ep: 90 });
  });
  it('nimmt auf Wunsch das Aufmaß', () => {
    const s = S(), m = mat(s), p = m.positionen[0];
    s.aufmass = [{ key: p.key, name: p.name, einheit: p.einheit, menge: 7.5 }, { key: 'weg', name: 'Entfallen', einheit: 'Stück', menge: 1 }];
    expect(leistungen(s, m)[0].menge).toBe(p.menge);
    const l = leistungen(s, m, 'aufmass');
    expect(l[0].menge).toBe(7.5);
    expect(l.some((x) => x.gruppe === 'Nicht mehr im Plan')).toBe(true);
  });
  it('schreibt GAEB ohne Preise, ohne Kunden und mit maskierten Zeichen', () => {
    const s = S(), m = mat(s);
    s.preise = Object.fromEntries(m.positionen.map((p) => [p.key, 1234.56]));
    m.positionen[0].hersteller = 'Muster'; m.positionen[0].nr = 'A1';
    s.angebot = { zusatz: [{ text: 'x'.repeat(200), menge: 1, einheit: 'pauschal' }, { text: 'Gerüst', menge: 2, einheit: 'Wochen' }] };
    const t = gaebX83(s, leistungen(s, m), K);
    expect(t).toContain('http://www.gaeb.de/GAEB_DA_XML/DA83/3.3');
    expect(t).not.toMatch(/1234|Geheim|<UP>|<IT>|\u0001/);
    expect(t).toContain('Haus &quot;A&quot; &amp; &lt;B&gt;');
    expect(t).toContain('Fabrikat: Muster A1');
    expect(t).toContain('<LumpSumItem>Yes</LumpSumItem><Qty>1.000</Qty><QU>psch</QU>');
    expect(t).toContain('<QU>Woch</QU>');
    expect(t).toContain('Einheit: Wochen');
    for (const x of t.matchAll(/<TextOutlTxt><p><span>(.*?)</g)) expect(x[1].length).toBeLessThanOrEqual(70);
    expect(t.match(/<Item /g)).toHaveLength(m.positionen.length + 2);
    expect(() => gaebX83(s, [], K)).toThrow();
  });
  it('kürzt am Wortende und übersetzt Einheiten', () => {
    expect(kuerzen('Leitung  NYM-J 3 x 1,5', 11)).toBe('Leitung');
    expect(kuerzen('Abcdefghijkl', 5)).toBe('Abcde');
    expect(['Stück', 'm', 'Stunden', 'pauschal', 'm²'].map(gaebEinheit)).toEqual(['St', 'm', 'h', 'psch', 'm²']);
  });
  it('baut eine Excel-Datei mit Zahlen als Zahl und Text als Text', () => {
    const s = S(), z = tabelle(leistungen(s, mat(s)));
    z[1][2] = '=1+1';
    const d = xlsx('Liste', z), t = Buffer.from(d).toString('utf8');
    expect(t.startsWith('PK')).toBe(true);
    expect(t).toContain('<t xml:space="preserve">=1+1</t>');
    expect(t).not.toContain('<f>');
    expect(t).toMatch(/<c r="D2"><v>[\d.]+<\/v>/);
    expect(crc32(d)).toBe(crcNode(d));
  });
});
