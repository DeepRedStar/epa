import { expect, test } from 'vitest';
import { csvLesen, messwerteLesen, messzahl } from '../src/rechnen/messwerte';
import type { Kreiszeile } from '../src/rechnen/protokoll';

const kreise = [11, 12].map((wurzel, i) => ({ wurzel, nr: i + 1 }) as Kreiszeile);
const lesen = (t: string) => { const r = messwerteLesen(t, kreise); return { ...r, werte: Object.fromEntries(r.werte) }; };

test('CSV mit Anführungszeichen, Umbrüchen und verschiedenen Trennzeichen', () => {
  expect(csvLesen('\uFEFFa;"b;""x""\ny"\r\n1;2\r\n\r\n')).toEqual([['a', 'b;"x"\ny'], ['1', '2']]);
  expect(csvLesen('a\tb\n1,5\t2')).toEqual([['a', 'b'], ['1,5', '2']]);
});
test('Zahlen in deutscher und englischer Schreibweise', () => {
  expect(['0,35', '>500 MΩ', '1.234,5', '1,234.5', '12.5', 'OL', '-3', ''].map(messzahl)).toEqual([0.35, 500, 1234.5, 1234.5, 12.5, null, null, null]);
});
test('ordnet Spalten zu und rechnet Einheiten um', () => {
  const r = lesen('Gerät;Tester 1\nStromkreis;R PE [mΩ];Riso (GΩ);Zs Ω;Ik kA;FI Auslösezeit ms;FI Auslösestrom mA;ΔU %\nKreis 1;350;1,2;0,45;0,51;18;21;1,1\n2;200;>0,5;;;;;\n');
  expect(r.werte).toEqual({ 11: { schutzleiter: 0.35, isolation: 1200, schleife: 0.45, kurzschluss: 510, fiZeit: 18, fiStrom: 21, spannungsfall: 1.1 }, 12: { schutzleiter: 0.2, isolation: 500 } });
  expect(r.hinweise).toEqual([]);
});
test('Soll- und Nennwerte sind keine Messwerte', () => {
  const r = lesen('Kreis,Nennstrom A,FI Bemessungsfehlerstrom IΔn mA,Riso Grenzwert MΩ,Riso MΩ\n1,16,30,1,220\n');
  expect(r.werte).toEqual({ 11: { isolation: 220 } });
});
test('mehrere Messungen je Stromkreis: der ungünstigste Wert zählt', () => {
  expect(lesen('Kreis;Riso MΩ;Zs Ω\n1;200;0,3\n1;150;0,5\n').werte).toEqual({ 11: { isolation: 150, schleife: 0.5 } });
});
test('nennt, was nicht passt, und nimmt fehlende Einheiten nicht still an', () => {
  const r = lesen('Kreis;Riso;Zs Ω\n1;200;OL\n9;200;1\n');
  expect(r.hinweise.join(' ')).toMatch(/„OL“ ist keine Zahl.*„9“ passt zu keinem.*angenommen ist MΩ/);
  expect(() => lesen('a;b\n1;2')).toThrow('Überschriften');
  expect(() => lesen('Kreis;Riso MΩ\n9;2')).toThrow('Kein Messwert');
});
