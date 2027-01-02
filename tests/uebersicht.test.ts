import { describe, expect, it } from 'vitest';
import regelDatei from '../public/regeln/regeln.json' with { type: 'json' };
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { beispielProjekt, leeresProjekt } from '../src/modell/projekt';
import type { Projekt, WandGeraet } from '../src/modell/typen';
import { pruefbogen } from '../src/rechnen/pruefbogen';
import { projektPruefen } from '../src/rechnen/pruefung';
import { regelnBereinigen, wertSetzen } from '../src/rechnen/regelfelder';
import { regelnPruefen } from '../src/rechnen/regeln';
import { aufteilen, stromlaufBlaetterBauen, umbrechen, type EinspeisungBlatt, type VerteilerBlatt } from '../src/rechnen/uebersicht';

const R = regelnPruefen(regelDatei);
const plan = (S: Projekt, spalten = 12) => { const w = wegeBerechnen(S), k = stromkreiseBilden(S); return stromlaufBlaetterBauen(S, projektPruefen(S, w, k, R), k, (x) => `Ziel ${x.nr + 1}`, spalten); };
const pfade = (b: unknown) => (b as VerteilerBlatt).pfade;

/** Zwei Wohnungen mit eigenem Unterverteiler und Zähler, dazu wahlweise eine Steckdose am Hauptverteiler */
function haus(allgemein = false) {
  const S = beispielProjekt(), leitung = (a: number, b: number) => S.cables.push({ id: ++S.n, a, b });
  const uv = [3.4, 3.8].map((s, i) => { const id = ++S.n; S.devs.push({ id, t: 'sub', w: 2, s, d: 1, h: 1.4, name: `Wohnung ${i + 1}` }); return id; });
  S.einheiten = [{ id: ++S.n, name: 'Wohnung 1', zaehler: '111' }, { id: ++S.n, name: 'Wohnung 2' }];
  uv.forEach((id, i) => { (S.devs.find((d) => d.id === id) as WandGeraet).einheit = S.einheiten![i].id; });
  S.cables = [];
  leitung(20, uv[0]); leitung(20, uv[1]); leitung(uv[0], 26);
  if (allgemein) leitung(20, 28); else leitung(uv[1], 28);
  return { S, uv };
}

describe('Stromlaufplan der Anlage', () => {
  it('zeigt jeden Stromkreis genau einmal, von der Einspeisung an', () => {
    const S = beispielProjekt(), l = plan(S);
    expect(l.map((b) => [b.art, b.nr])).toEqual([['einspeisung', 1], ['verteiler', 2]]);
    expect(pfade(l[1]).flatMap((x) => x.nr ?? []).sort()).toEqual(stromkreiseBilden(S).liste.map((k) => k.nr + 1));
    expect((l[1] as VerteilerBlatt).quelle).toEqual({ blatt: 1 });
    expect((l[0] as EinspeisungBlatt).angaben.join()).toContain('Sicherung offen');
    expect((l[0] as EinspeisungBlatt).abzweige[0].ziele[0].ort.blatt).toBe(2);
  });
  it('ohne Verteiler gibt es keinen Plan', () => expect(plan(leeresProjekt())).toEqual([]));
  it('übernimmt Angaben zum Hausanschluss und Schutzgeräte', () => {
    const S = beispielProjekt(), wurzel = stromkreiseBilden(S).liste[0].wurzel;
    S.anschluss = { ph: 3, In: 50, sls: 35, netz: 'TN-C-S', pen: 'hak', A: 10, l: 4 };
    S.schutz = { spd: 'typ2', erder: 'ring' };
    S.cables.find((c) => c.id === wurzel)!.kreis = { afdd: true };
    const [e, v] = plan(S) as [EinspeisungBlatt, VerteilerBlatt];
    expect(e.angaben.join()).toMatch(/50 A.*TN-C-S.*Hausanschlusskasten.*10 mm²/);
    expect(e.abzweige[0].schutz).toBe('35 A');
    expect(e.erdung).toBe('Erder: Ringerder');
    expect(v.pfade[0].art).toBe('schutz');
    expect(v.pfade.find((x) => x.nr === 1)!.geraete).toContain('AFDD');
  });
  it('verweist hin und zurück, auch bei Wohnungen mit eigenem Zähler', () => {
    const l = plan(haus().S), [e, hv, ...uv] = l as [EinspeisungBlatt, ...VerteilerBlatt[]];
    expect(e.abzweige.map((x) => [x.name, x.zaehler, x.ziele[0].ort])).toEqual([['Wohnung 1', 'Zähler 111', { blatt: 2, pfad: 1 }], ['Wohnung 2', 'Zähler', { blatt: 2, pfad: 2 }]]);
    expect(hv.quelle).toBeUndefined();
    hv.pfade.forEach((x, i) => {
      expect(x.zaehler).toEqual({ name: `Wohnung ${i + 1}`, blatt: 1 });
      const ziel = uv.find((b) => b.nr === x.nach!.blatt)!;
      expect(ziel.name).toBe(x.nach!.name);
      expect(ziel.quelle).toEqual({ blatt: hv.nr, pfad: i + 1 });
    });
  });
  it('hängt den Hauptverteiler an den Allgemeinzähler, wenn es einen gibt', () => {
    const [e, hv] = plan(haus(true).S, 4) as [EinspeisungBlatt, EinspeisungBlatt];
    expect([e.art, hv.art, e.danach, hv.davor]).toEqual(['einspeisung', 'einspeisung', 2, 1]);
    expect(hv.abzweige[0].name).toBe('Allgemeinstrom');
    expect((plan(haus(true).S, 4)[2] as VerteilerBlatt).quelle).toEqual({ blatt: 2 });
  });
  it('hält Gruppen zusammen und teilt nur zu große', () => {
    const f = (n: number, fi = true) => ({ fi: fi ? ['FI'] : null, pfade: Array.from({ length: n }, (_, i) => ({ nr: i }) as never) });
    expect(aufteilen([f(3), f(3), f(2)], 5).map((b) => b.pfade.length)).toEqual([3, 5]);
    expect(aufteilen([f(1), f(7)], 5).map((b) => b.pfade.length)).toEqual([1, 5, 2]);
    expect(aufteilen([f(3), f(4, false)], 5).map((b) => b.pfade.length)).toEqual([5, 2]);
    expect(aufteilen([], 5)).toEqual([{ pfade: [], gruppen: [] }]);
  });
  it('kennzeichnet geteilte Gruppen auf beiden Blättern', () => {
    const l = plan(beispielProjekt(), 1).filter((b): b is VerteilerBlatt => b.art === 'verteiler');
    for (const [i, b] of l.entries()) {
      expect([b.davor, b.danach]).toEqual([i ? b.nr - 1 : undefined, i < l.length - 1 ? b.nr + 1 : undefined]);
      if (b.gruppen[0].danach) expect(l[i + 1].gruppen[0].davor).toBe(b.nr);
    }
  });
  it('bricht Texte um', () => {
    expect(umbrechen('Steckdosen, Küche', 11, 3)).toEqual(['Steckdosen,', 'Küche']);
    expect(umbrechen('Abcdefghij', 5, 3)).toEqual(['Abcd-', 'efgh-', 'ij']);
    expect(umbrechen('a b c d', 1, 2)).toEqual(['a', '…']);
  });
});

describe('Prüfbogen für Grenzwerte', () => {
  const V = regelnBereinigen(regelDatei);
  it('führt alles als erfunden, nur die Anmeldeschwellen nicht', () => {
    const b = pruefbogen(V, V);
    expect(b.eigene.map((a) => a.titel)).toEqual(['Anmeldungen nach Gesetz']);
    expect(b.erfunden.find((a) => a.belastung)!.belastung).toHaveLength((V.querschnitte as unknown[]).length);
  });
  it('verschiebt Geändertes und nennt Weggelassenes', () => {
    const d = structuredClone(V), n = pruefbogen(V, V).anzahl;
    wertSetzen(d, 'leitfaehigkeit', 12.5);
    (d.strombelastbarkeit as { C: { zweiAdern: number[] } }).C.zweiAdern[0] = 999;
    delete d.motoren;
    const b = pruefbogen(d, V), eigen = b.eigene.flatMap((a) => a.zeilen);
    expect(eigen).toContainEqual({ titel: 'Leitfähigkeit Kupfer', wert: '12,5', einheit: 'm/(Ω·mm²)' });
    expect(b.eigene.flatMap((a) => a.belastung ?? [])).toHaveLength(1);
    expect(b.anzahl.eigene).toBe(n.eigene + 2);
    expect(b.weggelassen).toEqual(['Motoren']);
  });
  it('ohne erfundene Vorlage steht alles in einem Teil', () => expect(pruefbogen(V, null).erfunden).toEqual([]));
  it('meldet fehlende Werte', () => {
    const d = structuredClone(V);
    wertSetzen(d, 'leitfaehigkeit', null);
    expect(pruefbogen(d, V).eigene[0].zeilen[0].wert).toBe('fehlt');
  });
});
