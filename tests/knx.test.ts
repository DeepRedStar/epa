import { describe, expect, test } from 'vitest';
import { adressText, KNX_MAX, knxFestschreiben, knxFreigeben, knxPlan } from '../src/modell/knx';
import { projektLesen } from '../src/modell/pruefen';
import { beispielProjekt } from '../src/modell/projekt';
import { mitgliedUmschalten } from '../src/modell/schaltung';
import type { Geraet, Projekt, Schaltgruppe } from '../src/modell/typen';
import { etsXml } from '../src/rechnen/ets';

const neu = (S: Projekt, lasten: Geraet[], mehr: Partial<Schaltgruppe> = {}) => {
  const s = { id: ++S.n, t: 'switch', w: 3, s: 1, d: 1, h: 1.05 } as Geraet, g: Schaltgruppe = { id: ++S.n, art: 'aus', stellen: [], lasten: [], steuerung: 'bus', system: 'knx' };
  S.devs.push(s, ...lasten); S.gruppen.push(g);
  for (const d of [s, ...lasten]) mitgliedUmschalten(S, g, d);
  return Object.assign(g, mehr);
};
const leuchte = (S: Projekt, name?: string) => ({ id: ++S.n, t: 'lamp', g: S.geschosse[0].id, x: 2, y: 3, ...(name ? { name } : {}) }) as Geraet;
const antrieb = (S: Projekt, art: 'rollladen' | 'jalousie') => ({ id: ++S.n, t: 'big', w: 3, s: 2, d: 1, h: 2.2, p: 200, ph: 1, antrieb: { art } }) as Geraet;
const leer = () => { const S = beispielProjekt(); S.gruppen = []; return S; };
const kurz = (S: Projekt) => knxPlan(S).adressen.map((a) => `${adressText(a)} ${a.dpt.join('.')}`);

describe('KNX-Gruppenadressen', () => {
  test('nur für KNX-Schaltungen mit Verbrauchern', () => {
    const S = leer();
    neu(S, [leuchte(S)], { system: 'shelly' }); neu(S, [leuchte(S)], { system: undefined }); neu(S, []); neu(S, [leuchte(S)], { steuerung: undefined });
    expect(knxPlan(S).adressen).toEqual([]);
    expect(() => etsXml([])).toThrow('Keine Gruppenadressen');
  });
  test('Licht, Dimmen, Steckdose, Rollladen und Jalousie', () => {
    const S = leer();
    neu(S, [leuchte(S)]); neu(S, [leuchte(S)], { dimmen: true });
    neu(S, [{ id: ++S.n, t: 'socket', w: 3, s: 3, d: 1, h: 0.3 } as Geraet]);
    neu(S, [antrieb(S, 'rollladen')], { zentral: true }); neu(S, [antrieb(S, 'jalousie')], { waechter: true });
    expect(kurz(S)).toEqual(['1/0/1 1.1', '1/0/2 1.1', '1/1/2 3.7', '1/2/2 5.1', '1/3/1 1.11', '1/3/2 1.11', '1/4/2 5.1',
      '2/0/4 1.8', '2/0/5 1.8', '2/1/4 1.10', '2/1/5 1.7', '2/2/4 5.1', '2/2/5 5.1', '2/3/4 5.1', '2/3/5 5.1', '2/4/5 5.1', '2/5/5 5.1',
      '3/0/3 1.1', '3/3/3 1.11', '5/0/1 1.1', '5/1/1 1.8', '5/1/2 1.5']);
    expect(knxPlan(S).adressen[0].name).toMatch(/Leuchte 1 Schalten$/);
  });
  test('festgeschriebene Nummern überstehen Löschen, Umstellen und Ergänzen', () => {
    const S = leer(), a = neu(S, [leuchte(S)]), b = neu(S, [leuchte(S)]), c = neu(S, [leuchte(S)]);
    expect(knxPlan(S).vorlaeufig).toBe(true);
    knxFestschreiben(S, knxPlan(S).nummern);
    expect([a.knx, b.knx, c.knx, S.knxNr]).toEqual([1, 2, 3, 3]);
    S.gruppen = [b]; // auch die höchste Nummer ist weg
    const d = neu(S, [leuchte(S)]);
    S.gruppen.reverse();
    expect(Object.fromEntries(knxPlan(S).nummern)).toEqual({ [b.id]: 2, [d.id]: 4 });
    b.system = 'shelly';
    expect([...knxPlan(S).nummern.values()]).toEqual([4]);
    knxFreigeben(S); b.system = 'knx';
    expect([...knxPlan(S).nummern.values()]).toEqual([1, 2]);
  });
  test('ab 255 Schaltungen fehlt eine Nummer, doppelt wird keine', () => {
    const S = leer();
    for (let i = 0; i < KNX_MAX + 2; i++) neu(S, [leuchte(S)]);
    const p = knxPlan(S);
    expect([p.ohneNummer, p.nummern.size, Math.max(...p.nummern.values())]).toEqual([2, 255, 255]);
    expect(new Set(p.adressen.map(adressText)).size).toBe(p.adressen.length);
  });
  test('Projekt liest Nummern streng', () => {
    const S = leer(), a = neu(S, [leuchte(S)]), b = neu(S, [leuchte(S)]), lesen = () => projektLesen(JSON.parse(JSON.stringify(S)));
    knxFestschreiben(S, knxPlan(S).nummern);
    expect(lesen().gruppen.map((g) => g.knx)).toEqual([1, 2]);
    expect(lesen().knxNr).toBe(2);
    for (const v of [0, 256, 1.5, '1', 2]) { a.knx = v as number; expect(lesen).toThrow(); }
    a.knx = 1; S.knxNr = 300; expect(lesen).toThrow();
    expect(b.knx).toBe(2);
  });
  test('ETS-Datei: Bereiche als Zahl, Namen maskiert', () => {
    const S = leer();
    neu(S, [leuchte(S, 'A & "B" <c>\u0007\nx')]);
    const t = etsXml(knxPlan(S).adressen);
    expect(t).toContain('<GroupAddress-Export xmlns="http://knx.org/xml/ga-export/01">');
    expect(t).toContain('<GroupRange Name="Beleuchtung" RangeStart="2048" RangeEnd="4095">');
    expect(t).toContain('<GroupRange Name="Status Schalten" RangeStart="2816" RangeEnd="3071">');
    expect(t).toContain('A &amp; &quot;B&quot; &lt;c&gt; x 1 Schalten" Address="1/0/1"');
    expect(t).toContain('DPTs="DPST-1-1"');
    expect(t).not.toContain('\u0007');
  });
});
