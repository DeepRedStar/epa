import { expect, it } from 'vitest';
import { projektLesen, vorlagenDateiLesen } from '../src/modell/pruefen';
import { offeneAnschliessen } from '../src/modell/anschliessen';
import { beispielProjekt, leeresProjekt } from '../src/modell/projekt';

const BOESE = '"><img src=x onerror=alert(1)>';
it('lässt gültige Projekte unverändert', () => {
  const S = beispielProjekt();
  offeneAnschliessen(S);
  Object.assign(S, { kunde: 'Muster', adresse: 'Straße 1', preise: { steckdose: 4.35 }, reihen: 2 });
  S.steig.push({ id: 99, x: 1, y: 2 });
  Object.assign(S.geschosse[0], { bg: { id: 'f1', k: 'img', w: 10, h: 10, s: 0.1, on: true, off: [], ok: true } });
  S.opens[0].z = [0, 2.2];
  S.labels[0].p = [[0, 0], [4, 0], [0, 3]];
  S.belegung = { fis: [{ id: 101, In: 40, kreise: [40] }], leiter: { 40: 2 } };
  S.cables[0].kreis = { A: 4, verlegeart: 'B2', gleich: 0.5 };
  expect(projektLesen(structuredClone(S))).toEqual(S);
  expect(projektLesen(leeresProjekt())).toEqual(leeresProjekt());
});
it('entfernt unbekannte Felder', () => {
  expect(projektLesen({ ...leeresProjekt(), extra: BOESE })).not.toHaveProperty('extra');
});
it.each<[string, (S: any) => void]>([
  ['Text statt Koordinate', (S) => (S.walls[0].a = [BOESE, 0])],
  ['Text als ID', (S) => (S.labels[0].id = BOESE)],
  ['Text als Raummaß', (S) => (S.labels[0].r[0] = BOESE)],
  ['Text im Raumumriss', (S) => (S.labels[0].p = [[0, 0], [1, 0], [BOESE, 1]])],
  ['Öffnung mit vertauschten Höhen', (S) => (S.opens[0].z = [2, 1])],
  ['unbekannte Geräteart', (S) => (S.devs[0].t = BOESE)],
  ['Text als Außenleiter', (S) => (S.belegung = { fis: [], leiter: { 40: BOESE } })],
  ['Gerät ohne Wand', (S) => (S.devs[0].w = 999)],
  ['Leitung ohne Gerät', (S) => (S.cables[0].b = 999)],
  ['doppelte ID', (S) => (S.walls[1].id = 1)],
  ['Wand ohne Länge', (S) => (S.walls[0].b = [...S.walls[0].a])],
  ['Vorlagen-ID mit Pfad', (S) => (S.geschosse[0].bg = { id: '../x', k: 'img', w: 1, h: 1, s: 1, on: true, off: [] })],
  ['Wand in unbekanntem Geschoss', (S) => (S.walls[0].g = 7)],
  ['Leuchte in unbekanntem Geschoss', (S) => (S.devs[5].g = 7)],
  ['kein Geschoss', (S) => (S.geschosse = [])],
  ['Text als Steigpunkt', (S) => (S.steig = [{ id: 99, x: BOESE, y: 0 }])],
  ['fehlende Liste', (S) => delete S.walls],
])('weist ab: %s', (_, kaputt) => {
  const S = beispielProjekt();
  kaputt(S);
  expect(() => projektLesen(S)).toThrow('Ungültige Projektdaten');
});
it('prüft Vorlagen', () => {
  expect(vorlagenDateiLesen({ layers: { Wand: [[0, 0, 1, 1]] } })).toEqual({ layers: { Wand: [[0, 0, 1, 1]] } });
  expect(() => vorlagenDateiLesen({ src: 'javascript:alert(1)' })).toThrow();
  expect(() => vorlagenDateiLesen({ layers: { Wand: [[BOESE, 0, 1, 1]] } })).toThrow();
});
