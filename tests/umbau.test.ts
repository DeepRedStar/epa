import { describe, expect, test } from 'vitest';
import regelDatei from '../public/regeln/regeln.json' with { type: 'json' };
import { aufnahmeMarkieren, bestandProjekt, blickSicht, entfernen, ergebnisProjekt, mitBestand, offenePunkte } from '../src/modell/bestand';
import { protokollAnlegen } from '../src/modell/protokoll';
import { projektLesen } from '../src/modell/pruefen';
import { beispielProjekt } from '../src/modell/projekt';
import { freigabeErstellen } from '../src/rechnen/freigabe';
import { allesRechnen, protokollPruefen, pruefpunkte, umfangVorschlag } from '../src/rechnen/protokoll';
import { regelnPruefen, regelSperre, regelText } from '../src/rechnen/regeln';

const r = regelnPruefen(regelDatei), kopie = <T>(x: T): T => JSON.parse(JSON.stringify(x));

describe('Wände im Umbau', () => {
  test('Abbruch fehlt im Ergebnis samt allem, was daran sitzt', () => {
    const S = beispielProjekt(), w = S.devs.flatMap((d) => (d.t === 'switch' ? [d.w] : []))[0];
    S.art = 'aenderung';
    expect(entfernen(S, w)).toBe(true);
    expect(S.walls.find((v) => v.id === w)!.bau).toBe('abbruch');
    const E = ergebnisProjekt(S);
    expect(E.walls.some((v) => v.id === w)).toBe(false);
    expect(E.opens.some((o) => o.w === w) || E.devs.some((d) => d.t !== 'lamp' && d.w === w)).toBe(false);
    expect(S.devs.some((d) => d.t === 'switch')).toBe(true);
    expect(offenePunkte(S).join()).toContain('abgebrochen');
    expect(() => allesRechnen(S, r)).not.toThrow();
    expect(projektLesen(kopie(S))).toEqual(S);
    expect(entfernen(S, w)).toBe(false);
    expect(S.walls.some((v) => v.id === w)).toBe(false);
  });
  test('neue Wände zählen nicht zum Bestand', () => {
    const S = beispielProjekt(); S.art = 'erweiterung';
    const n = S.n;
    S.walls.push({ ...kopie(S.walls[0]), id: ++S.n });
    aufnahmeMarkieren(S, n);
    expect(S.walls.at(-1)!.bau).toBe('neu');
    expect(S.walls[0].bau).toBeUndefined();
    expect(bestandProjekt(S).walls).toHaveLength(S.walls.length - 1);
    for (const b of ['bestand', 'rueckbau'] as const) expect(blickSicht(S, b).walls).toHaveLength(S.walls.length - 1);
    expect(ergebnisProjekt(S).walls).toHaveLength(S.walls.length);
    expect(JSON.stringify(freigabeErstellen(S, r).kunde)).not.toContain('"bau"');
  });
  test('ohne Umbau bleibt alles beim Alten', () => {
    const S = beispielProjekt(), w = S.walls[0].id;
    expect(mitBestand(S)).toBe(false);
    aufnahmeMarkieren(S, 0);
    expect(S.walls.some((v) => v.bau)).toBe(false);
    expect(entfernen(S, w)).toBe(false);
  });
});

describe('Regeldatei mit Freigabe', () => {
  const echt = { ...kopie(regelDatei), platzhalter: false };
  test('ohne Stand und Freigabe kein Prüfprotokoll', () => {
    expect(regelSperre(r)).toContain('Platzhalter');
    expect(regelSperre(regelnPruefen(echt))).toContain('Freigabe');
    const frei = regelnPruefen({ ...echt, stand: '2026-12-01', freigabe: { name: 'Pia Prüfer', datum: '2026-12-02' } });
    expect(regelSperre(frei)).toBeNull();
    expect(regelText(frei)).toContain('Freigegeben von Pia Prüfer am 02.12.2026.');
  });
  test('falsche Angaben fallen auf', () => {
    expect(() => regelnPruefen({ ...echt, stand: '1.12.2026' })).toThrow('stand');
    expect(() => regelnPruefen({ ...echt, freigabe: { name: ' ', datum: '2026-12-02' } })).toThrow('freigabe.name');
  });
});

describe('Neue Protokollarten', () => {
  test('wiederkehrende Prüfung umfasst alle Stromkreise, auch im Bestand', () => {
    const S = beispielProjekt(); S.art = 'bestand';
    for (const x of [...S.devs, ...S.cables]) x.status = 'bestand';
    const p = allesRechnen(S, r);
    expect(umfangVorschlag(S, p)).toEqual([]);
    expect(umfangVorschlag(S, p, 'wiederholung')).toHaveLength(p.kreise.length);
    const x = protokollAnlegen(S, 'wiederholung', umfangVorschlag(S, p, 'wiederholung'), '2026-12-29');
    expect(protokollPruefen(S, x, p, r).fehlt.join()).toContain('Schutzleiter');
    expect(pruefpunkte(S, p, 'wiederholung').some((q) => q.k === 'w-maengel')).toBe(true);
    expect(projektLesen(kopie(S))).toEqual(S);
  });
  test('mit einem Mangel darf die Arbeit nicht beginnen', () => {
    const S = beispielProjekt(), p = allesRechnen(S, r), x = protokollAnlegen(S, 'arbeit', [], '2026-12-29');
    Object.assign(x.angaben, { auftraggeber: 'A', ort: 'B', arbeiten: 'Dose setzen', verantwortlich: 'C', urteil: 'frei' });
    const l = pruefpunkte(S, p, 'arbeit');
    expect(l.filter((q) => q.bereich === 'Fünf Sicherheitsregeln')).toHaveLength(5);
    for (const q of l) x.punkte[q.k] = { e: 'ok' };
    expect(protokollPruefen(S, x, p, r).fehlt).toEqual(['Unterschrift: Verantwortliche Elektrofachkraft']);
    x.punkte['a-spannung'] = { e: 'mangel', text: 'Prüfer defekt' };
    expect(protokollPruefen(S, x, p, r).fehlt.join()).toContain('darf die Arbeit nicht beginnen');
    x.angaben.urteil = 'gesperrt';
    expect(protokollPruefen(S, x, p, r).fehlt).toHaveLength(1);
  });
});
