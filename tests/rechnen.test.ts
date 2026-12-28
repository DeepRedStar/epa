import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { regelnPruefen, type Regeln } from '../src/rechnen/regeln';
import { kreisBerechnen, spannungsfall, strom, type Bedingungen, type Teilstueck, type Verbraucher } from '../src/rechnen/stromkreis';

const datei = () => JSON.parse(readFileSync('public/regeln/regeln.json', 'utf8'));

/** Eigene Testregeln: die Tests hängen so nicht an den austauschbaren Werten. */
const R: Regeln = {
  platzhalter: true, quelle: 'Test', leitfaehigkeit: 50, spannung: { einphasig: 200, dreiphasig: 400 },
  querschnitte: [1, 2, 4], nennstroeme: [10, 20, 30],
  strombelastbarkeit: {
    A2: { name: 'a', zweiAdern: [8, 16, 24], dreiAdern: [7, 14, 21] },
    B2: { name: 'b', zweiAdern: [9, 18, 27], dreiAdern: [8, 16, 24] },
    C: { name: 'c', zweiAdern: [10, 20, 40], dreiAdern: [9, 18, 36] },
  },
  temperatur: [[30, 1], [40, 0.5]], haeufung: [[1, 1], [3, 0.5]], haeufungAbLaenge: 1,
  spannungsfall: { grenzeProzent: 4, warnungAbAnteil: 0.75 },
  mindestNennstrom: { mitSteckdose: 20, sonst: 10 }, annahmeLeistung: { socket: 200, lamp: 100, big: 1000 },
  verteiler: {
    fiPflicht: { socket: true, lamp: false, big: true }, fiNennstroeme: [25, 40], fiMindestNennstrom: 25, maxKreiseJeFi: 3,
    mindestAnzahlFi: 2, maxUnterschiedAussenleiter: 10, teJeReihe: 12, reserveProzent: 20,
  },
};
const B: Bedingungen = { verlegeart: 'C', temp: 30, haeufung: 1, gleich: 1 };
const big = (p?: number, mehr: Partial<Verbraucher> = {}): Verbraucher => ({ name: 'Ofen', art: 'big', p, ...mehr });
const eins = (last: Verbraucher, l: number | null = 10): Teilstueck[] => [{ id: 1, vor: null, l, last }];
const texte = (e: { meldungen: { text: string }[] }) => e.meldungen.map((m) => m.text).join('\n');

describe('Formeln', () => {
  it('Strom ein- und dreiphasig, mit Leistungsfaktor', () => {
    expect(strom(big(2000), R)).toBeCloseTo(10);
    expect(strom(big(2000, { cos: 0.8 }), R)).toBeCloseTo(12.5);
    expect(strom(big(11000, { ph: 3 }), R)).toBeCloseTo(15.877, 3);
  });
  it('Spannungsfall einphasig nach ΔU = 2·I·l·cosφ/(κ·A)', () => {
    // 2 · 10 A · 10 m / (50 · 1 mm²) = 4 V von 200 V = 2 %
    expect(spannungsfall(big(2000), 10, R)).toBeCloseTo(2);
  });
  it('Spannungsfall dreiphasig nach ΔU = √3·I·l·cosφ/(κ·A)', () => {
    // I = 4000/(√3·400); √3·I = 10 A; 10 · 40 / 50 = 8 V von 400 V = 2 %
    expect(spannungsfall(big(4000, { ph: 3 }), 40, R)).toBeCloseTo(2);
  });
});

describe('Automatische Wahl', () => {
  it('nimmt die kleinste passende Sicherung und den kleinsten Querschnitt', () => {
    expect(kreisBerechnen(eins(big(2000)), B, R)).toMatchObject({ In: 10, A: 1, Iz: 10, stufe: 'ok' });
  });
  it('vergrößert den Querschnitt wegen des Spannungsfalls', () => {
    const e = kreisBerechnen(eins(big(2000), 30), B, R);
    expect(e).toMatchObject({ In: 10, A: 2 });
    expect(e.duMax).toBeCloseTo(3);
  });
  it('vergrößert den Querschnitt wegen Häufung und Temperatur', () => {
    expect(kreisBerechnen(eins(big(2000)), { ...B, haeufung: 2 }, R).A).toBe(2);
    expect(kreisBerechnen(eins(big(2000)), { ...B, haeufung: 3, temp: 35 }, R)).toMatchObject({ A: 4, Iz: 10 });
  });
  it('hält den Mindestnennstrom für Steckdosen ein', () => {
    expect(kreisBerechnen(eins({ name: 'S', art: 'socket' }), B, R)).toMatchObject({ In: 20, A: 2, Ib: 1 });
  });
  it('wählt zu einem festen Querschnitt eine passende kleinere Sicherung', () => {
    expect(kreisBerechnen(eins({ name: 'S', art: 'socket' }), { ...B, A: 1 }, R)).toMatchObject({ In: 10, stufe: 'ok' });
  });
  it('meldet unzulässig, wenn nichts passt', () => {
    expect(kreisBerechnen(eins(big(9000)), B, R).stufe).toBe('unzulaessig');
    expect(kreisBerechnen(eins(big(2000), 900), B, R).stufe).toBe('unzulaessig');
  });
});

describe('Bewertung von Vorgaben', () => {
  it('Sicherung kleiner als der Betriebsstrom', () => {
    const e = kreisBerechnen(eins(big(3000)), { ...B, In: 10 }, R);
    expect(e.stufe).toBe('unzulaessig');
    expect(texte(e)).toContain('größer als die Sicherung');
  });
  it('Sicherung größer als die Belastbarkeit', () => {
    const e = kreisBerechnen(eins(big(1000)), { ...B, In: 20, A: 1 }, R);
    expect(e.stufe).toBe('unzulaessig');
    expect(texte(e)).toContain('verträgt nur 10,0 A');
  });
  it('Grenzfall Ib = In = Iz ist zulässig', () => {
    expect(kreisBerechnen(eins(big(2000)), { ...B, In: 10, A: 1 }, R).stufe).toBe('ok');
  });
  it('Spannungsfall nahe an der Grenze und darüber', () => {
    expect(kreisBerechnen(eins(big(2000), 18), { ...B, A: 1 }, R).stufe).toBe('pruefen');
    expect(kreisBerechnen(eins(big(2000), 20), { ...B, A: 1 }, R).stufe).toBe('pruefen');
    expect(kreisBerechnen(eins(big(2000), 21), { ...B, A: 1 }, R).stufe).toBe('unzulaessig');
  });
  it('Werte außerhalb der Tabellen gelten nie als in Ordnung', () => {
    expect(kreisBerechnen(eins(big(100)), { ...B, temp: 60 }, R).stufe).toBe('unzulaessig');
    expect(kreisBerechnen(eins(big(100)), { ...B, haeufung: 9 }, R).stufe).toBe('unzulaessig');
    expect(kreisBerechnen(eins(big(100)), { ...B, A: 3 }, R).stufe).toBe('unzulaessig');
  });
  it('fehlende Leistung, fehlender Weg, kein Verbraucher und gemischte Phasen', () => {
    expect(texte(kreisBerechnen(eins(big()), B, R))).toContain('gerechnet mit 1000 W');
    const ohneWeg = kreisBerechnen(eins(big(100), null), B, R);
    expect(ohneWeg.stufe).toBe('pruefen');
    expect(ohneWeg.teile[0].du).toBeNull();
    expect(kreisBerechnen(eins({ name: 'S', art: 'switch' }), B, R).stufe).toBe('pruefen');
    const mix = [...eins(big(100, { ph: 3 })), { id: 2, vor: 0, l: 1, last: big(100) }];
    expect(texte(kreisBerechnen(mix, B, R))).toContain('gemischt');
  });
});

describe('Verzweigter Stromkreis', () => {
  // Verteiler ─10 m─ Gerät 1 (1000 W) ─10 m─ Gerät 2 (1000 W), dazu Abzweig ohne Last
  const teile: Teilstueck[] = [
    { id: 1, vor: null, l: 10, last: big(1000) },
    { id: 2, vor: 0, l: 10, last: big(1000) },
    { id: 3, vor: 0, l: 10, last: { name: 'Schalter', art: 'switch' } },
  ];
  it('die Zuleitung trägt alles, was dahinter hängt', () => {
    const e = kreisBerechnen(teile, B, R);
    expect(e.teile.map((t) => t.strom)).toEqual([10, 5, 0]);
    expect(e.Ib).toBeCloseTo(10);
  });
  it('der Spannungsfall summiert sich bis zum Ende', () => {
    const e = kreisBerechnen(teile, { ...B, A: 1 }, R);
    [2, 3, 2].forEach((du, i) => expect(e.teile[i].du).toBeCloseTo(du));
    expect(e.duMax).toBeCloseTo(3);
  });
  it('ein Fehler am Ende gilt nicht für die Zuleitung', () => {
    const lang = teile.map((t) => (t.id === 2 ? { ...t, l: 30 } : t)), e = kreisBerechnen(lang, { ...B, A: 1 }, R);
    expect(e.teile.map((t) => t.stufe)).toEqual(['ok', 'unzulaessig', 'ok']);
    expect(e.stufe).toBe('unzulaessig');
  });
  it('Gleichzeitigkeit verringert Strom und Spannungsfall', () => {
    const e = kreisBerechnen(teile, { ...B, A: 1, gleich: 0.5 }, R);
    expect(e.Ib).toBeCloseTo(5);
    expect(e.duMax).toBeCloseTo(1.5);
  });
});

describe('Regeldatei', () => {
  it('die mitgelieferte Datei ist gültig und als Platzhalter gekennzeichnet', () => {
    expect(regelnPruefen(datei()).platzhalter).toBe(true);
  });
  it.each([
    ['ohne Kennzeichnung', (r: any) => delete r.platzhalter, 'platzhalter'],
    ['mit fehlendem Wert', (r: any) => r.strombelastbarkeit.C.zweiAdern.pop(), 'je Querschnitt'],
    ['mit falscher Reihenfolge', (r: any) => r.querschnitte.reverse(), 'aufsteigend'],
    ['ohne Verlegeart', (r: any) => delete r.strombelastbarkeit.A2, 'A2'],
    ['mit Text statt Zahl', (r: any) => (r.spannungsfall.grenzeProzent = '3'), 'Zahl'],
  ])('weist eine Datei %s zurück', (_, kaputt, text) => {
    const r = datei();
    kaputt(r);
    expect(() => regelnPruefen(r)).toThrow(text);
  });
});
