import { describe, expect, test } from 'vitest';
import regelDatei from '../public/regeln/regeln.json' with { type: 'json' };
import { neuVerlegen, offeneAnschliessen } from '../src/modell/anschliessen';
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { projektLesen } from '../src/modell/pruefen';
import { beispielProjekt } from '../src/modell/projekt';
import { mitgliedUmschalten, ohneNetz, schalterArt } from '../src/modell/schaltung';
import { bauartSetzen } from '../src/modell/smarthome';
import type { Antrieb, Projekt, Schaltgruppe, WandGeraet } from '../src/modell/typen';
import { freigabeErstellen } from '../src/rechnen/freigabe';
import { materialErmitteln } from '../src/rechnen/material';
import { projektPruefen } from '../src/rechnen/pruefung';
import { regelnPruefen } from '../src/rechnen/regeln';
import { umstellen, variantenVergleichen } from '../src/rechnen/varianten';

const r = regelnPruefen(regelDatei);
const rechnen = (S: Projekt) => { const wege = wegeBerechnen(S), p = projektPruefen(S, wege, stromkreiseBilden(S), r); return { p, wege, m: materialErmitteln(S, wege, p, r) }; };
const setzen = (S: Projekt, d: Partial<WandGeraet>) => { const x = { id: ++S.n, w: 3, s: 2, d: 1, h: 1, ...d } as WandGeraet; S.devs.push(x); return x; };
/** Ein Schalter und ein Antrieb am Fenster */
const fenster = (S: Projekt, s: number, antrieb: Antrieb = { art: 'rollladen' }) => {
  const schalter = setzen(S, { t: 'switch', s }), motor = setzen(S, { t: 'big', s: s + 0.3, h: 2.2, p: 200, ph: 1, antrieb });
  const g: Schaltgruppe = { id: ++S.n, art: 'aus', stellen: [], lasten: [] };
  S.gruppen.push(g);
  for (const d of [schalter, motor]) mitgliedUmschalten(S, g, d);
  return { g, schalter, motor };
};
const texte = (S: Projekt, g: Schaltgruppe) => rechnen(S).p.schaltungen.find((x) => x.gruppe === g)!.meldungen.map((m) => `${m.stufe}: ${m.text}`).join(' | ');

describe('Rollladen', () => {
  test('wird beim Zuordnen verriegelt, Leiter Auf und Ab nur ab dem Schalter', () => {
    const S = beispielProjekt(), { g, schalter, motor } = fenster(S, 1);
    expect(g.art).toBe('jalousie');
    expect(schalterArt(S, schalter.id)).toEqual({ art: 'jalousie' });
    offeneAnschliessen(S);
    const { p } = rechnen(S), zu = (id: number) => p.adern.get(S.cables.find((c) => c.b === id)!.id)!.leiter;
    expect(zu(schalter.id)).toEqual(['L', 'N', 'PE']);
    expect(zu(motor.id)).toEqual(['auf b', 'ab b', 'N', 'PE']);
  });
  test('Schalter mehrerer Fenster teilen sich einen Stromkreis', () => {
    const S = beispielProjekt(), vorher = stromkreiseBilden(S).liste.length;
    offeneAnschliessen(S);
    const ohne = stromkreiseBilden(S).liste.length;
    expect(ohne).toBeGreaterThan(vorher);
    const l = [fenster(S, 1), fenster(S, 3), fenster(S, 5)];
    offeneAnschliessen(S);
    const k = stromkreiseBilden(S);
    expect(k.liste.length).toBe(ohne + 1);
    expect(new Set(l.map((x) => k.vonGeraet.get(x.motor.id))).size).toBe(1);
    expect(rechnen(S).p.schaltungen.every((x) => x.stufe === 'ok')).toBe(true);
  });
  test('Prüfungen: zweite Bedienstelle, mehrere Antriebe, Wind, Rettungsweg', () => {
    const S = beispielProjekt(), { g, motor } = fenster(S, 1, { art: 'markise', rettung: true });
    expect(texte(S, g)).toMatch(/pruefen: .*Wind.*pruefen: .*Rettungsweg/);
    motor.antrieb!.hand = true;
    g.waechter = true;
    expect(texte(S, g)).not.toMatch(/Wind|pruefen: .*Rettungsweg/);
    g.stellen.push(24);
    expect(texte(S, g)).toMatch(/unzulaessig: Mehrere Bedienstellen/);
    g.steuerung = 'bus';
    expect(texte(S, g)).not.toMatch(/Mehrere Bedienstellen/);
    const zweiter = fenster(S, 3).motor.id;
    g.lasten.push(zweiter);
    expect(texte(S, g)).toMatch(/Trennrelais/);
    g.art = 'aus';
    expect(texte(S, g)).toMatch(/unzulaessig: Antriebe brauchen/);
  });
});

describe('Bus und Funk', () => {
  test('Taster ohne Stromkreis, geschaltet wird im Verteiler', () => {
    const S = beispielProjekt();
    S.gruppen[0].steuerung = 'bus';
    expect(ohneNetz(S, S.devs.find((d) => d.id === 24)!)).toBe(true);
    neuVerlegen(S);
    const k = stromkreiseBilden(S), { p, m } = rechnen(S);
    expect(k.vonGeraet.has(24)).toBe(false);
    expect(p.adern.get(S.cables.find((c) => c.b === 25)!.id)!.leiter).toEqual(['geschaltet a', 'N', 'PE']);
    expect(p.verteiler[0].relais.map((x) => x.key)).toEqual(['busversorgung', 'aktor']);
    expect(m.hinweise).toEqual([]);
    expect(['schalter-bustaster', 'aktor', 'busversorgung'].map((x) => m.positionen.find((y) => y.key === x)?.menge)).toEqual([1, 1, 1]);
    S.gruppen[0].steuerung = 'funk';
    expect(rechnen(S).p.verteiler[0].relais.map((x) => x.key)).toEqual(['funkaktor']);
  });
  test('alte Leitung zum Schalter wird gemeldet', () => {
    const S = beispielProjekt();
    S.gruppen[0].steuerung = 'bus';
    expect(texte(S, S.gruppen[0])).toContain('hängt noch an einem Stromkreis');
    expect(rechnen(S).p.adern.get(42)!.leiter).toEqual(['geschaltet a', 'N', 'PE']);
  });
  test('Vergleich lässt das Projekt unverändert und zählt beide Varianten', () => {
    const S = beispielProjekt(), alt = JSON.stringify(S), [a, b] = variantenVergleichen(S, r);
    expect(JSON.stringify(S)).toBe(alt);
    expect([a.aktoren, b.aktoren, a.schalter, b.schalter]).toEqual([0, 1, 1, 1]);
    expect(b.te).toBeGreaterThan(a.te);
    expect(b.leitung).not.toBe(a.leitung);
  });
});

describe('Smart-Home-Systeme', () => {
  const schluessel = (S: Projekt) => rechnen(S).m.positionen.map((x) => x.key);
  test('eigene Positionen je System, Zentrale nur wo nötig', () => {
    const S = beispielProjekt(), g = S.gruppen[0];
    Object.assign(g, { steuerung: 'funk', system: 'shelly' });
    neuVerlegen(S);
    expect(schluessel(S)).toEqual(expect.arrayContaining(['funkaktor-shelly', 'schalter-funktaster-shelly']));
    expect(schluessel(S).some((x) => x.startsWith('zentrale'))).toBe(false);
    Object.assign(g, { steuerung: 'bus', system: 'loxone' });
    expect(schluessel(S)).toEqual(expect.arrayContaining(['aktor-loxone', 'busversorgung-loxone', 'zentrale-loxone-miniserver']));
    g.system = 'hmip';
    expect(rechnen(S).p.verteiler[0].relais[0].name).toContain('Wired Access Point');
    g.system = 'shelly';
    expect(texte(S, g)).toMatch(/unzulaessig: Shelly gibt es nicht/);
  });
  test('Aktor in der Dose: Neutralleiter am Schalter, tiefe Dose, nichts im Verteiler', () => {
    const S = beispielProjekt(), g = S.gruppen[0];
    bauartSetzen(g, 'dose', S);
    g.system = 'shelly';
    neuVerlegen(S);
    const { p, m } = rechnen(S), zu = (id: number) => p.adern.get(S.cables.find((c) => c.b === id)!.id)!.leiter;
    expect(zu(24)).toEqual(['L', 'N', 'PE']);
    expect(zu(25)).toEqual(['geschaltet a', 'N', 'PE']);
    expect(p.verteiler[0].relais).toEqual([]);
    expect(m.positionen.find((x) => x.key === 'dosenaktor-schalten-shelly')?.menge).toBe(1);
    expect(m.positionen.find((x) => x.key === 'geraetedose-tief')?.menge).toBeGreaterThan(0);
    expect(texte(S, g)).not.toMatch(/unzulaessig|pruefen/);
  });
  test('zweiter Taster führt zur ersten Dose, zurück wird daraus eine Wechselschaltung', () => {
    const S = beispielProjekt(), g = S.gruppen[0], t = setzen(S, { t: 'switch', w: 3, s: 1.5 });
    bauartSetzen(g, 'dose', S);
    mitgliedUmschalten(S, g, t);
    expect(g.art).toBe('stromstoss');
    neuVerlegen(S);
    const alle = [...rechnen(S).p.adern.values()].map((a) => a.leiter), mitTaster = alle.filter((l) => l.includes('Taster a'));
    expect(mitTaster.length).toBeGreaterThan(0);
    // Vom Verteiler kommt nur die Zuleitung, weder Taster- noch geschalteter Leiter
    const vomVerteiler = S.cables.filter((c) => c.a === S.devs.find((d) => d.t === 'board')!.id && [24, 25, t.id].includes(c.b));
    expect(vomVerteiler.map((c) => rechnen(S).p.adern.get(c.id)!.leiter)).toEqual([['L', 'N', 'PE']]);
    expect(rechnen(S).p.verteiler[0].relais).toEqual([]);
    expect(texte(S, g)).not.toMatch(/unzulaessig/);
    umstellen([g]);
    expect(g).not.toHaveProperty('dose');
    expect(g.art).toBe('wechsel');
  });
  test('System bleibt nur bei passender Bauart, Mischung wird gemeldet, Lesen ist streng', () => {
    const S = beispielProjekt(), g = S.gruppen[0];
    bauartSetzen(g, 'funk', S);
    g.system = 'shelly';
    bauartSetzen(g, 'dose', S);
    expect(g.system).toBe('shelly');
    const { g: h } = fenster(S, 1);
    bauartSetzen(h, 'funk', S);
    expect(h.system).toBe('shelly');
    expect(projektLesen(JSON.parse(JSON.stringify(S)))).toEqual(S);
    bauartSetzen(h, 'bus', S);
    expect(h).not.toHaveProperty('system');
    h.system = 'knx';
    expect(rechnen(S).p.ohneSchaltung.map((x) => x.text).join()).toContain('Mehrere Systeme: Shelly, KNX');
    expect(() => projektLesen({ ...S, gruppen: [{ ...g, system: 'x' }] })).toThrow();
    // Eine Bauart allein zählt, ohne sie gibt es kein System
    expect(projektLesen({ ...S, gruppen: [{ ...g, steuerung: 'bus' }] }).gruppen[0]).not.toHaveProperty('dose');
  });
});

test('Lesen und Freigabe', () => {
  const S = beispielProjekt(), { g } = fenster(S, 1, { art: 'jalousie', rettung: true, hand: true });
  Object.assign(g, { zentral: true, waechter: true, steuerung: 'funk' });
  expect(projektLesen(JSON.parse(JSON.stringify(S)))).toEqual(S);
  expect(() => projektLesen({ ...S, gruppen: [{ ...g, steuerung: 'x' }] })).toThrow();
  expect(projektLesen(JSON.parse(JSON.stringify(freigabeErstellen(S, r).kunde.projekt))).gruppen).toHaveLength(2);
});
