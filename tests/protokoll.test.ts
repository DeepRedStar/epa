import { createHash } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import regelDatei from '../public/regeln/regeln.json' with { type: 'json' };
import { offeneAnschliessen } from '../src/modell/anschliessen';
import { projektLesen } from '../src/modell/pruefen';
import { beispielProjekt } from '../src/modell/projekt';
import { sha256 } from '../src/modell/summe';
import { dokumentHtml } from '../src/rechnen/dokument';
import { allesRechnen, kreiszeilen, messungPruefen, protokollPruefen, umfangVorschlag } from '../src/rechnen/protokoll';
import { fertigesProtokoll } from './protokollhilfe';
import { regelnPruefen } from '../src/rechnen/regeln';

const r = regelnPruefen(regelDatei);
const projekt = () => { const S = beispielProjekt(); offeneAnschliessen(S); return S; };

test('SHA-256 wie im Lehrbuch und wie Node', () => {
  for (const s of ['', 'abc', 'Prüfsumme Ω', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'y'.repeat(5000)]) expect(sha256(s)).toBe(createHash('sha256').update(s).digest('hex'));
});

describe('Prüfprotokoll', () => {
  test('ist vollständig, wenn alles ausgefüllt und unterschrieben ist', () => {
    const S = projekt(), x = fertigesProtokoll(S);
    expect(protokollPruefen(S, x, allesRechnen(S, r), r).fehlt).toEqual([]);
    const kopie = projektLesen(JSON.parse(JSON.stringify(S)));
    expect(protokollPruefen(kopie, kopie.protokolle![0], allesRechnen(kopie, r), r).fehlt).toEqual([]);
  });
  test('jede Änderung am Inhalt macht die Unterschrift ungültig', () => {
    const S = projekt(), x = fertigesProtokoll(S), p = allesRechnen(S, r);
    x.angaben.urteil = 'eingeschraenkt';
    x.maengel = [{ text: 'Abdeckung fehlt' }];
    expect(protokollPruefen(S, x, p, r).fehlt).toEqual(['Neue Unterschrift, der Inhalt wurde geändert: Prüfende Elektrofachkraft']);
    const T = projekt(), y = fertigesProtokoll(T);
    T.devs[0].name = 'anders';
    expect(protokollPruefen(T, y, p, r).ungueltig).toEqual(['pruefer']);
  });
  test('leere Messfelder und Abweichungen brauchen eine Bemerkung', () => {
    const S = projekt(), x = fertigesProtokoll(S), p = allesRechnen(S, r), k = kreiszeilen(S, p, r)[0], m = x.messung![k.wurzel];
    delete m.werte.isolation;
    expect(protokollPruefen(S, x, p, r).fehlt[0]).toBe(`Stromkreis ${k.nr}: Isolationswiderstand, oder eine Begründung`);
    m.werte.isolation = 1;
    expect(protokollPruefen(S, x, p, r).fehlt[0]).toBe(`Stromkreis ${k.nr}: Bemerkung zur Abweichung`);
    m.grund = 'Heizband angeschlossen, wird getauscht';
    expect(protokollPruefen(S, x, p, r).fehlt).toHaveLength(1);
  });
  test('eine zu hohe Schleifenimpedanz ist mit FI nur zu prüfen, ohne FI unzulässig', () => {
    const S = projekt(), k = kreiszeilen(S, allesRechnen(S, r), r).find((x) => x.fi)!;
    const m = { werte: { schleife: k.zsMax! + 1 } };
    expect(messungPruefen(k, m, r)[0].stufe).toBe('pruefen');
    expect(messungPruefen({ ...k, fi: '' }, m, r)[0].stufe).toBe('unzulaessig');
  });
  test('ausgelassene Stromkreise müssen benannt sein', () => {
    const S = projekt(), x = fertigesProtokoll(S);
    x.kreise = x.kreise!.slice(1);
    expect(protokollPruefen(S, x, allesRechnen(S, r), r).fehlt).toContain('Was nicht geprüft wurde');
  });
  test('schlägt bei Umbauten nur berührte Stromkreise vor', () => {
    const S = projekt();
    S.art = 'erweiterung';
    for (const t of [...S.devs, ...S.cables]) t.status = 'bestand';
    expect(umfangVorschlag(S, allesRechnen(S, r))).toEqual([]);
    const c = S.cables[0];
    delete c.status;
    expect(umfangVorschlag(S, allesRechnen(S, r))).toHaveLength(1);
  });
});
test('Das Dokument maskiert alle Eingaben', () => {
  const S = projekt(), x = fertigesProtokoll(S), p = allesRechnen(S, r);
  x.angaben.auftraggeber = '<img src=x onerror=alert(1)>';
  x.maengel = [{ text: '<script>' }];
  x.messgeraete![0].name = '"><b>';
  const h = dokumentHtml(S, x, p, r);
  expect(h).not.toMatch(/<img src|<script|"><b>/);
  expect(h).toContain('noch nicht unterschrieben');
});
test('Fremde Protokolldaten werden streng gelesen', () => {
  for (const kaputt of [{ art: 'x' }, { datum: 'heute' }, { punkte: { 'a b': { e: 'ok' } } }, { messung: { 1: { werte: { foo: 1 } } } }, { unterschriften: [{ k: 'a', name: '', zeit: 'x', striche: [], summe: '' }] }]) {
    const S = projekt();
    Object.assign(fertigesProtokoll(S), kaputt);
    expect(() => projektLesen(JSON.parse(JSON.stringify(S)))).toThrow();
  }
});
