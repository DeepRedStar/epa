import { describe, expect, test } from 'vitest';
import regelDatei from '../public/regeln/regeln.json' with { type: 'json' };
import { projektLesen } from '../src/modell/pruefen';
import type { Projekt } from '../src/modell/typen';
import { daempfungMax, datenwerteLesen, streckeBewerten, strecken, streckenVorschlag, zielKategorie } from '../src/rechnen/datenmessung';
import { dokumentHtml } from '../src/rechnen/dokument';
import { allesRechnen, inhaltSumme, protokollPruefen } from '../src/rechnen/protokoll';
import { regelnPruefen } from '../src/rechnen/regeln';
import { datenPlan, fertigesDatenprotokoll } from './protokollhilfe';

const r = regelnPruefen(regelDatei);
const plan = datenPlan;
const gut = (S: Projekt) => {
  const x = fertigesDatenprotokoll(S);
  const unterschreiben = () => { x.unterschriften = [{ k: 'pruefer', name: 'Pia', zeit: '2026-12-29T10:00:00.000Z', striche: [[10, 10, 200, 100]], summe: inhaltSumme(S, x, r) }]; };
  return { x, unterschreiben, fehlt: () => protokollPruefen(S, x, allesRechnen(S, r), r).fehlt };
};

describe('Messprotokoll Datennetz', () => {
  test('eine Strecke je Anschluss und je Faserpaar, mit Port und Nummer wie auf dem Etikett', () => {
    const S = plan(), l = strecken(S, r);
    expect(l.map((x) => [x.nr, x.lwl])).toEqual([['D1/1', false], ['D1/2', false], ['D2/1', true], ['D2/2', true]]);
    expect(l[1].von).toMatch(/^Netzwerkverteiler.*, Port 2$/);
    expect(l[1].nach).toMatch(/^Datendose.*, Anschluss 2$/);
    expect(l[3].von).toMatch(/, Glasfaser 2$/);
    expect(zielKategorie(S)).toBe('Cat 6A');
  });
  test('ist vollständig, wenn alles ausgefüllt und unterschrieben ist, auch nach dem Speichern', () => {
    const S = plan(), { fehlt } = gut(S), kopie = projektLesen(JSON.parse(JSON.stringify(S)));
    expect(fehlt()).toEqual([]);
    expect(kopie).toEqual(S);
    expect(protokollPruefen(kopie, kopie.protokolle![0], allesRechnen(kopie, r), r).fehlt).toEqual([]);
  });
  test('leere Felder, Abweichungen und ausgelassene Strecken brauchen eine Angabe', () => {
    const S = plan(), { x, fehlt, unterschreiben } = gut(S), [a, b] = strecken(S, r);
    delete x.messung![a.k].werte.reserve;
    unterschreiben();
    expect(fehlt()).toEqual([]);
    delete x.messung![a.k].geraet;
    x.messung![b.k].geraet = 'ohne';
    x.strecken!.pop();
    unterschreiben();
    expect(fehlt()).toEqual(['Was nicht gemessen wurde', 'Strecke D1/1: Ergebnis des Messgeräts, oder eine Begründung', 'Strecke D1/2: Bemerkung zur Abweichung']);
  });
  test('ein Fehler passt nicht zum Ergebnis ohne Mängel, auch nicht mit Bemerkung', () => {
    const S = plan(), { x, fehlt, unterschreiben } = gut(S);
    Object.assign(x.messung![strecken(S, r)[0].k], { verdrahtung: 'fehler', grund: 'wird neu aufgelegt' });
    unterschreiben();
    expect(fehlt()).toEqual(['Das Ergebnis „in Ordnung“ passt nicht zu einer Strecke mit Fehler']);
    x.angaben.urteil = 'mangel';
    x.maengel = [{ text: 'D1/1 neu auflegen' }];
    unterschreiben();
    expect(fehlt()).toEqual([]);
  });
  test('die erlaubte Dämpfung folgt aus Länge, Faser und zwei Steckverbindungen', () => {
    const k = strecken(plan(), r)[2], max = daempfungMax(k, 500)!;
    expect(max).toBeCloseTo(r.netz!.lwlDaempfung!.os2! / 2 + 2 * r.netz!.steckerDaempfung!);
    const m = (d: number) => ({ werte: { laenge: 500, daempfung1: d, daempfung2: 0.1 }, verdrahtung: 'ok' as const });
    expect(streckeBewerten(k, m(max))).toEqual([]);
    expect(streckeBewerten(k, m(max + 0.1))[0]).toMatchObject({ stufe: 'unzulaessig', text: expect.stringContaining('Dämpfung Faser 1') });
    const { lwlDaempfung: _, ...alt } = r.netz!;
    expect(streckeBewerten(strecken(plan(), { ...r, netz: alt })[2], m(0.1))[0].stufe).toBe('pruefen');
  });
  test('Länge und Reserve werden bewertet', () => {
    const k = strecken(plan(), r)[0], m = (laenge: number, reserve: number) => streckeBewerten(k, { werte: { laenge, reserve }, verdrahtung: 'ok', geraet: 'ok' }).map((x) => x.stufe);
    expect([m(r.netz!.datenLaenge, 0), m(r.netz!.datenLaenge + 1, 1), m(5, -0.3)]).toEqual([[], ['unzulaessig'], ['unzulaessig']]);
  });
  test('bei Umbauten sind nur neue Leitungen vorgeschlagen', () => {
    const S = plan();
    S.art = 'erweiterung';
    for (const t of [...S.netz!, ...S.netzleitungen!]) t.status = 'bestand';
    expect(streckenVorschlag(S, r)).toEqual([]);
    delete S.netz![1].status;
    expect(streckenVorschlag(S, r)).toHaveLength(2);
  });
  test('negative Werte und fremde Schlüssel lehnt das Lesen ab, nur die Reserve darf negativ sein', () => {
    const lesen = (werte: Record<string, number>) => { const S = plan(), { x } = gut(S); x.messung![x.strecken![0]].werte = werte; return () => projektLesen(JSON.parse(JSON.stringify(S))); };
    expect(lesen({ reserve: -1 })).not.toThrow();
    expect(lesen({ laenge: -1 })).toThrow();
    expect(lesen({ fremd: 1 })).toThrow();
  });
  test('das Dokument nennt beide Arten und schützt vor fremdem HTML', () => {
    const S = plan(), { x } = gut(S);
    x.messung![x.strecken![0]].grund = '<img src=x>';
    const h = dokumentHtml(S, x, allesRechnen(S, r), r);
    expect(h).toContain('<h3>Kupfer</h3>');
    expect(h).toContain('<h3>Glasfaser</h3>');
    expect(h).toContain('D2/2');
    expect(h).not.toContain('<img src=x>');
  });
});

describe('Messwerte aus CSV', () => {
  const l = strecken(plan(), r), lesen = (t: string) => { const e = datenwerteLesen(t, l); return { ...e, werte: Object.fromEntries([...e.werte].map(([k, m]) => [l.find((x) => x.k === k)!.nr, m])) }; };
  test('englische Datei mit Fuß als Längenmaß, Reserven und Gesamtergebnis', () => {
    const e = lesen('Project,Test\nCable ID,Pass/Fail,Limit,Length (ft),NEXT Margin (dB),RL Margin (dB),Return Loss (dB),Wire Map\nD1-1,PASS,Cat 6A,100,5.1,3.2,12,PASS\nd1/2,FAIL,Cat 6A,50,-0.4,2,12,PASS\n');
    expect(e.werte).toEqual({ 'D1/1': { werte: { laenge: 30.48, reserve: 3.2 }, verdrahtung: 'ok', geraet: 'ok' }, 'D1/2': { werte: { laenge: 15.24, reserve: -0.4 }, verdrahtung: 'ok', geraet: 'mangel' } });
    expect(e.hinweise).toEqual([]);
  });
  test('deutsche Datei mit Glasfaser, der ungünstigste Wert zählt', () => {
    const e = lesen('Kabelnummer;Länge m;Dämpfung Faser 1 dB;Dämpfung Faser 2 dB;Polarität\nD2/1;12,5;0,4;0,5;in Ordnung ok\nD2/1;12,5;0,6;0,3;ok\n');
    expect(e.werte).toEqual({ 'D2/1': { werte: { laenge: 12.5, daempfung1: 0.6, daempfung2: 0.5 }, verdrahtung: 'ok' } });
  });
  test('nennt, was nicht passt', () => {
    const e = lesen('Kabel;Länge;Ergebnis\nD1/1;12;bestanden*\nD1/2;12;nicht bestanden\nX9;1;ok\nD2/1;OL;\n');
    expect([e.werte['D1/1'].geraet, e.werte['D1/2'].geraet]).toEqual(['ok', 'mangel']);
    expect(e.hinweise.join(' ')).toMatch(/Messunsicherheit.*„X9“ passt zu keiner.*„OL“ ist keine Zahl.*angenommen ist m/);
    expect(() => lesen('a;b\n1;2')).toThrow('Überschriften');
    expect(() => lesen('Kabel;Länge m\nX1;2')).toThrow('Kein Messwert');
  });
});
