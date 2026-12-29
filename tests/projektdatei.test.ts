import { describe, expect, test } from 'vitest';
import { offeneAnschliessen } from '../src/modell/anschliessen';
import { beispielProjekt } from '../src/modell/projekt';
import { dateienVon, projektdateiLesen, projektdateiSchreiben } from '../src/modell/projektdatei';
import { browserName } from '../src/ui/browsername';

const bild = { src: 'data:image/jpeg;base64,AAAA' }, plan = { layers: { Wand: [[0, 0, 1, 1]] as [number, number, number, number][] } };
const projekt = () => {
  const S = beispielProjekt();
  offeneAnschliessen(S);
  S.kunde = 'Familie Muster';
  S.geschosse[0].bg = { id: 'plan', k: 'dxf', w: 10, h: 10, s: 1, on: true, off: [] };
  S.befunde = [{ id: ++S.n, stufe: 'ok', text: 'Kasten', fotos: ['foto', 'weg'] }];
  S.anmeldungen = { wallbox: { stand: 'offen', fotos: ['brief', 'foto'] } };
  return S;
};
const lesen = (t: string, v = '0.36.0') => projektdateiLesen(t, v, (i) => `neu-${i}`);

describe('Projektdatei', () => {
  test('kommt mit Plänen und Fotos zurück, unter neuen Kennungen', () => {
    const S = projekt();
    const r = lesen(projektdateiSchreiben(S, 'cables', { plan, foto: bild, brief: bild, fremd: bild }, '0.36.0', '2026-12-29T10:00:00Z'));
    expect(dateienVon(S)).toEqual(['plan', 'foto', 'weg', 'brief', 'foto']);
    expect(dateienVon(r.S)).toEqual(['neu-0', 'neu-1', 'neu-2', 'neu-3', 'neu-1']);
    expect(r).toMatchObject({ schritt: 'cables', fehlend: 1, dateien: { 'neu-0': plan, 'neu-1': bild, 'neu-3': bild } });
    expect(Object.keys(r.dateien)).toHaveLength(3);
    // Sonst ist nichts anders
    const ohne = (x: string) => x.replace(/"(neu-\d|plan|foto|weg|brief)"/g, '""');
    expect(JSON.parse(ohne(JSON.stringify(r.S)))).toEqual(JSON.parse(ohne(JSON.stringify(S))));
  });
  test('lehnt Fremdes, Beschädigtes und Neueres verständlich ab', () => {
    const gut = projektdateiSchreiben(beispielProjekt(), 'rooms', {}, '0.36.0', '');
    expect(() => lesen(gut.slice(0, -20))).toThrow('beschädigt');
    for (const t of ['{}', 'null', '[]', '{"platzhalter":true}']) expect(() => lesen(t), t).toThrow('keine Projektdatei');
    expect(() => lesen(gut, '0.35.9')).toThrow('Version 0.36.0');
    expect(lesen(gut, '0.40.0').S.name).toBe(beispielProjekt().name);
    expect(lesen(gut, '1.0.0').fehlend).toBe(0);
    expect(() => lesen(gut.replace('"walls":[', '"walls":[5,'))).toThrow('Ungültige Projektdaten');
  });
  test('nimmt keine Bilder an, die der Browser ausführen könnte', () => {
    expect(() => lesen(projektdateiSchreiben(projekt(), 'rooms', { foto: { src: 'data:image/svg+xml;base64,AAAA' } }, '0.36.0', ''))).toThrow('Bild');
  });
});
test('Rückmeldung nennt nur Browser, Hauptversion und System', () => {
  expect(browserName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.1.2 Safari/537.36 Edg/140.0.3.4')).toBe('Edge 140, Windows');
  expect(browserName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1')).toBe('Safari 18, iPhone');
  expect(browserName('Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36')).toBe('Chrome 141, Android');
  expect(browserName('')).toBe('anderer Browser, anderes System');
});
