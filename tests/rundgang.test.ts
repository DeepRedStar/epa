import { expect, test } from 'vitest';
import { projektLesen } from '../src/modell/pruefen';
import { beispielProjekt } from '../src/modell/projekt';
import { rundgang } from '../src/modell/rundgang';

test('Rundgang führt über Anschluss, vorhandene Verteiler und alle Räume', () => {
  const S = beispielProjekt(), v = S.devs.find((d) => d.t === 'board')!;
  expect(rundgang(S).map((p) => p.id)).toEqual(['hak', 'zaehler', 'erdung', ...S.labels.map((l) => 'r' + l.id)]);
  v.status = 'bestand';
  S.rundgang = ['hak', 'v' + v.id, 'r99999'];
  const l = rundgang(projektLesen(JSON.parse(JSON.stringify(S))));
  expect(l.filter((p) => p.fertig).map((p) => p.id)).toEqual(['hak', 'v' + v.id]);
});
test('Fotos am Befund werden streng gelesen', () => {
  const S = beispielProjekt();
  S.n = 901;
  S.befunde = [{ id: 900, stufe: 'ok', text: 'Foto', fotos: ['b1-x'] }];
  expect(projektLesen(JSON.parse(JSON.stringify(S))).befunde![0].fotos).toEqual(['b1-x']);
  S.befunde[0].fotos = ['../x'];
  expect(() => projektLesen(JSON.parse(JSON.stringify(S)))).toThrow();
});
