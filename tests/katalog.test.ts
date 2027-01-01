import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import regelDatei from '../public/regeln/regeln.json' with { type: 'json' };
import { katalogAusDatei } from '../src/import/katalogdatei';
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { grenzeSuchen, hersteller, katalogLesen, LEER, ohneHersteller, reihenFuer, zusammenfuehren, type Katalog } from '../src/modell/katalog';
import { beispielProjekt } from '../src/modell/projekt';
import { projektLesen } from '../src/modell/pruefen';
import type { Projekt } from '../src/modell/typen';
import { freigabeErstellen } from '../src/rechnen/freigabe';
import { materialErmitteln } from '../src/rechnen/material';
import { projektPruefen } from '../src/rechnen/pruefung';
import { regelnPruefen, regelSperre } from '../src/rechnen/regeln';
import { mitArtikeln, nachTabelle } from '../src/rechnen/selektivitaet';

const R = regelnPruefen(regelDatei), BEISPIEL = katalogAusDatei('beispiel.json', readFileSync('public/katalog/beispiel.json', 'utf8'));
const S_ = { h: 'Beispiel Elektro', r: 'Schmelzsicherung S' }, L = { h: 'Beispiel Elektro', r: 'Automat L' };
const pruefen = (S: Projekt) => { const wege = wegeBerechnen(S), kreise = stromkreiseBilden(S), p = projektPruefen(S, wege, kreise, R); return { p, m: materialErmitteln(S, wege, p, R) }; };
/** Zwei erfundene Tabellen mit einer Zeile */
const klein = (kA: (number | 'T' | null)[]): Katalog => katalogLesen({ quelle: 'Test', produkte: [], tabellen: [{ vorn: { h: 'X', r: 'S', In: [50, 63] }, hinten: { h: 'X', r: 'L', kennlinie: 'B' }, zeilen: [10, 16, 20, 25, 32].map((In) => ({ In, kA })), quelle: 'Test' }] });
const mitKette = (Ik?: number) => { const S = beispielProjekt(); S.anschluss = { ph: 3, In: 63, ...(Ik ? { Ik } : {}) }; S.produkte = { hak: { h: 'X', r: 'S' }, ls: { h: 'X', r: 'L' } }; return S; };

describe('Katalog', () => {
  it('liest das Beispiel, sucht Grenzen und Reihen', () => {
    expect(BEISPIEL.beispiel).toBe(true);
    expect(reihenFuer(BEISPIEL, 'hak')).toEqual([S_]);
    expect(reihenFuer(BEISPIEL, 'ls')).toEqual([L]);
    expect(grenzeSuchen(BEISPIEL, S_, 100, L, 10, 'B')!.kA).toBe('T');
    expect(grenzeSuchen(BEISPIEL, S_, 99, L, 10, 'B')!.kA).toBeNull();
    expect(grenzeSuchen(BEISPIEL, S_, 100, L, 10, 'D')).toBeUndefined();
    expect(grenzeSuchen(BEISPIEL, L, 100, S_, 10)).toBeUndefined();
  });
  it('lehnt beschädigte Dateien ab', () => {
    const d = () => JSON.parse(JSON.stringify(BEISPIEL));
    const a = d(); a.tabellen[0].zeilen[0].kA.pop();
    expect(() => katalogLesen(a)).toThrow('Spalten');
    const b = d(); b.produkte[0].In = -1;
    expect(() => katalogLesen(b)).toThrow('Nennstrom');
    const c = d(); c.produkte[0].art = 'constructor';
    expect(() => katalogLesen(c)).toThrow('Art');
    expect(() => katalogAusDatei('x', '{kaputt')).toThrow('kein gültiges JSON');
    expect(() => katalogAusDatei('x', 'hallo')).toThrow('Nicht erkannt');
  });
  it('führt zusammen, mischt Erfundenes nicht mit Echtem und entfernt je Hersteller', () => {
    const k = klein([1, 'T']), m = zusammenfuehren(zusammenfuehren(BEISPIEL, k), klein([2, 'T']));
    expect(m.beispiel).toBeUndefined();
    expect(m.produkte).toHaveLength(0);
    expect(m.tabellen).toHaveLength(1);
    expect(m.tabellen[0].zeilen[0].kA[0]).toBe(2);
    expect(hersteller(ohneHersteller(m, 'X'))).toEqual([]);
    expect(zusammenfuehren(LEER, BEISPIEL).produkte).toHaveLength(BEISPIEL.produkte.length);
  });
  it('liest CSV und BMEcat', () => {
    const c = katalogAusDatei('a.csv', '\uFEFFHersteller;Reihe;Art;In;Kennlinie;Pole;Nr;Name\r\nMuster;"L;1";ls;16;b;1;A1;"Ein ""guter"""\r\n');
    expect(c.produkte).toEqual([{ h: 'Muster', r: 'L;1', art: 'ls', In: 16, kennlinie: 'B', pole: 1, nr: 'A1', name: 'Ein "guter"' }]);
    expect(() => katalogAusDatei('a.csv', 'hersteller;reihe;art;in\nA;B;ls;viel')).toThrow('Zeile 2');
    const artikel = (klasse: string, text: string) => `<ARTICLE mode="new"><SUPPLIER_AID>AB116</SUPPLIER_AID><ARTICLE_DETAILS><DESCRIPTION_SHORT>${text}</DESCRIPTION_SHORT><MANUFACTURER_NAME>Muster &amp; Co</MANUFACTURER_NAME></ARTICLE_DETAILS><ARTICLE_FEATURES><REFERENCE_FEATURE_GROUP_ID>${klasse}</REFERENCE_FEATURE_GROUP_ID><FEATURE><FNAME>EF000227</FNAME><FVALUE>16</FVALUE></FEATURE></ARTICLE_FEATURES></ARTICLE>`;
    const b = katalogAusDatei('a.xml', `<?xml version="1.0"?><BMECAT version="1.2"><T_NEW_CATALOG>${artikel('EC000042', 'LS-Schalter B16 1-polig 6kA')}${artikel('EC000001', 'Kabel')}</T_NEW_CATALOG></BMECAT>`);
    expect(b.produkte).toEqual([{ h: 'Muster & Co', r: 'AB', art: 'ls', In: 16, kennlinie: 'B', pole: 1, kA: 6, nr: 'AB116', name: 'LS-Schalter B16 1-polig 6kA' }]);
    expect(() => katalogAusDatei('a.xml', '<html></html>')).toThrow('kein BMEcat');
  });
});

describe('Selektivität nach Tabelle', () => {
  const urteil = (S: Projekt, K: Katalog) => nachTabelle(S, pruefen(S).p, K);
  it('vergleicht die Grenze mit dem Kurzschlussstrom', () => {
    expect(urteil(mitKette(2), klein([1, 3])).every((m) => m.stufe === 'ok')).toBe(true);
    expect(urteil(mitKette(6), klein([1, 3]))[0]).toMatchObject({ stufe: 'pruefen', text: expect.stringContaining('selektiv nur bis 3') });
    expect(urteil(mitKette(), klein([1, 3]))[0].text).toContain('zeigt erst der höchste Kurzschlussstrom');
    expect(urteil(mitKette(), klein([1, 'T'])).every((m) => m.stufe === 'ok')).toBe(true);
    expect(urteil(mitKette(2), klein([1, 0]))[0].text).toContain('nicht selektiv');
    expect(urteil(mitKette(2), klein([1, null]))[0].text).toContain('keinen Wert');
    expect(urteil(mitKette(2), LEER)[0].text).toContain('fehlt die Tabelle');
  });
  it('ohne Auswahl bleibt es still', () => {
    const S = mitKette(2);
    delete S.produkte;
    expect(urteil(S, klein([1, 3]))).toEqual([]);
  });
  it('trägt Artikelnummern ein, aber nicht aus Beispieldaten, und hält die Auswahl aus dem Kundenlink', () => {
    const S = beispielProjekt(), K = { ...BEISPIEL };
    S.produkte = { ls: L };
    const { m } = pruefen(S);
    expect(mitArtikeln(m, S, K)).toBe(m);
    delete K.beispiel;
    const namen = mitArtikeln(m, S, K).positionen.filter((x) => x.key.startsWith('ls-')).map((x) => x.name);
    expect(namen.some((n) => n.includes('Beispiel Elektro L1B16'))).toBe(true);
    expect(projektLesen(JSON.parse(JSON.stringify(S))).produkte).toEqual({ ls: L });
    expect(JSON.stringify(freigabeErstellen(S, R).kunde)).not.toContain('Automat L');
  });
});

describe('Richtwerte', () => {
  it('gehen nur als Platzhalter und sperren Prüfprotokolle', () => {
    const r = regelnPruefen({ ...regelDatei, richtwerte: true });
    expect(regelSperre(r)).toContain('Richtwerte ohne Freigabe');
    expect(() => regelnPruefen({ ...regelDatei, platzhalter: false, richtwerte: true })).toThrow('richtwerte');
  });
});
