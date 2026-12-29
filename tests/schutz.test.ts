import { describe, expect, test } from 'vitest';
import regelDatei from '../public/regeln/regeln.json' with { type: 'json' };
import { offeneAnschliessen } from '../src/modell/anschliessen';
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { projektLesen } from '../src/modell/pruefen';
import { aufraeumen, beispielProjekt, loeschen } from '../src/modell/projekt';
import type { Projekt, Schutz } from '../src/modell/typen';
import { ausstattungPruefen, barrierenPruefen } from '../src/rechnen/ausstattung';
import { freigabeErstellen } from '../src/rechnen/freigabe';
import { materialErmitteln } from '../src/rechnen/material';
import { projektPruefen } from '../src/rechnen/pruefung';
import { regelnPruefen } from '../src/rechnen/regeln';
import { PATEILE } from '../src/rechnen/schutz';

const r = regelnPruefen(regelDatei);
const rechnen = (S: Projekt, regeln = r) => { const wege = wegeBerechnen(S), p = projektPruefen(S, wege, stromkreiseBilden(S), regeln); return { p, m: materialErmitteln(S, wege, p, regeln) }; };
const pa = (wert: 'ja' | 'nein' = 'nein') => Object.fromEntries(Object.keys(PATEILE).map((k) => [k, wert]));
const fertig = (mehr: Partial<Schutz> = {}): Schutz => ({ erder: 'fundament', pa: pa(), spd: 'typ2', risiko: 'ohne', risikoGrund: 'bewertet', ...mehr });
const mit = (s: Partial<Schutz>) => { const S = beispielProjekt(); S.schutz = fertig(s); return S; };
const text = (S: Projekt) => rechnen(S).p.schutz!.meldungen.map((m) => `${m.stufe}: ${m.text}`).join(' | ');

describe('Erdung und Schutzgeräte', () => {
  test('ohne Angaben keine Prüfung, leer erfasst ist alles offen', () => {
    const S = beispielProjekt();
    expect(rechnen(S).p.schutz).toBeUndefined();
    S.schutz = {};
    expect(rechnen(S).p.schutz!.meldungen.every((m) => m.stufe === 'pruefen')).toBe(true);
    expect(rechnen(mit({})).p.schutz!.stufe).toBe('ok');
  });
  test('Blitzschutz verlangt Typ 1, Verzicht eine Begründung', () => {
    expect(text(mit({ pa: { ...pa(), blitz: 'ja' } }))).toMatch(/unzulaessig: Mit äußerem Blitzschutz/);
    expect(rechnen(mit({ pa: { ...pa(), blitz: 'ja' }, spd: 'typ1' })).p.schutz!.stufe).toBe('ok');
    expect(text(mit({ spd: 'ohne' }))).toMatch(/pruefen: Kein Überspannungsschutz/);
    expect(rechnen(mit({ spd: 'ohne', spdGrund: 'Bestand' })).p.schutz!.stufe).toBe('ok');
  });
  test('Bad braucht eine Aussage zum zusätzlichen Potentialausgleich', () => {
    const S = mit({}), k = S.labels[1];
    k.art = 'bad';
    expect(text(S)).toContain('nicht geklärt: Küche');
    k.pa = 'ja';
    expect(rechnen(S).p.schutz!.stufe).toBe('ok');
    expect(JSON.stringify(freigabeErstellen(S, r).kunde)).not.toContain('"pa"');
  });
  test('Brandschutzschalter in Schlafräumen, mit Platz und Material', () => {
    const S = mit({ risiko: 'afdd' });
    offeneAnschliessen(S);
    const ohne = rechnen(S), kreis = ohne.p.kreise.find((k) => k.kreis.abschnitte.some((a) => a.nach === 28))!;
    expect(text(S)).toContain(`Stromkreis ${kreis.kreis.nr + 1}.`);
    S.cables.find((c) => c.id === kreis.kreis.wurzel)!.kreis = { afdd: true };
    const mitAfdd = rechnen(S);
    expect(mitAfdd.p.schutz!.stufe).toBe('ok');
    expect(mitAfdd.p.verteiler[0].te).toBe(ohne.p.verteiler[0].te + r.schutz!.teAfdd);
    expect(mitAfdd.m.positionen.find((x) => x.key === 'afdd')?.menge).toBe(1);
  });
  test('weiter entfernter Unterverteiler', () => {
    const S = mit({}), id = ++S.n;
    S.devs.push({ id, t: 'sub', w: 2, s: 3.5, d: 1, h: 1.4, name: 'UV' });
    S.cables.push({ id: ++S.n, a: 20, b: id });
    const eng = { ...r, schutz: { ...r.schutz!, spdAbstand: 1 } }, p = () => rechnen(S, eng);
    expect(p().p.schutz!.meldungen.map((m) => m.text).join()).toContain('UV liegt');
    S.schutz!.spdUv = [id];
    expect(p().p.schutz!.stufe).toBe('ok');
    expect(p().m.positionen.find((x) => x.key === 'spd-typ2')?.menge).toBe(2);
    expect(projektLesen(JSON.parse(JSON.stringify(S)))).toEqual(S);
    loeschen(S, id); aufraeumen(S);
    expect(S.schutz!.spdUv).toBeUndefined();
  });
});

describe('Ausstattung', () => {
  test('vergleicht je Raum mit der gewählten Stufe', () => {
    const S = beispielProjekt();
    expect(ausstattungPruefen(S, r)).toEqual([]);
    S.ausstattung = 1;
    const [wohnen, , schlafen] = ausstattungPruefen(S, r), soll = r.ausstattung!.raeume.schlafen!.socket![0];
    expect(wohnen.zeilen.find((x) => x.art === 'socket')!.ist).toBe(3);
    expect(schlafen.zeilen.find((x) => x.art === 'socket')).toEqual({ art: 'socket', soll, ist: 1 });
    expect(schlafen.fehlt).toBeGreaterThan(0);
    expect(projektLesen(JSON.parse(JSON.stringify({ ...S, barrierefrei: true })))).toEqual({ ...S, barrierefrei: true });
  });
  test('Barrierefreiheit: Höhe und Abstand zur Ecke', () => {
    const S = beispielProjekt(), b = r.ausstattung!.barrierefrei;
    expect(barrierenPruefen(S, r)).toEqual([]);
    S.barrierefrei = true;
    const l = barrierenPruefen(S, r);
    expect(l.filter((x) => x.id === 21)).toEqual([expect.objectContaining({ hoehe: b.von })]);
    const d = S.devs.find((x) => x.id === 21)!;
    if (d.t === 'lamp') throw Error();
    // Schalter 24 sitzt gegenüber der Trennwand, nicht daneben
    expect(l.some((x) => x.id === 24 && x.text.includes('Raumecke'))).toBe(false);
    d.h = b.von; d.s = 0.3;
    expect(barrierenPruefen(S, r).filter((x) => x.id === 21).map((x) => x.text)).toEqual([expect.stringContaining('Raumecke')]);
    d.s = 1;
    expect(barrierenPruefen(S, r).some((x) => x.id === 21)).toBe(false);
  });
});
