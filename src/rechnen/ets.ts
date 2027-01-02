/** Gruppenadressen als XML-Datei, wie die ETS sie ein- und ausliest (ga-export/01). Reine Funktion ohne Oberfläche. */
import { adressText, KNX_GRUPPEN, type Gruppenadresse } from '../modell/knx';
import { kuerzen, xml } from './uebergabe';

export function etsXml(adressen: Gruppenadresse[]): string {
  if (!adressen.length) throw new Error('Keine Gruppenadressen für die Ausgabe.');
  const wert = (t: string) => xml(kuerzen(t, 200)), nur = (l: number[]) => [...new Set(l)].sort((a, b) => a - b);
  // Bereiche zählen mit der Adresse als Zahl: 5 Bit Hauptgruppe, 3 Bit Mittelgruppe, 8 Bit Untergruppe
  const bereich = (name: string, start: number, n: number, inhalt: string, ein: string) => `${ein}<GroupRange Name="${wert(name)}" RangeStart="${start}" RangeEnd="${start + n - 1}">\n${inhalt}${ein}</GroupRange>\n`;
  return '<?xml version="1.0" encoding="utf-8" standalone="yes"?>\n<GroupAddress-Export xmlns="http://knx.org/xml/ga-export/01">\n'
    + nur(adressen.map((a) => a.haupt)).map((h) => {
      const l = adressen.filter((a) => a.haupt === h);
      return bereich(KNX_GRUPPEN[h].name, h * 2048, 2048, nur(l.map((a) => a.mittel)).map((m) => bereich(KNX_GRUPPEN[h].mittel[m], h * 2048 + m * 256, 256,
        l.filter((a) => a.mittel === m).map((a) => `      <GroupAddress Name="${wert(a.name)}" Address="${adressText(a)}" Description="${wert(a.text)}" DPTs="DPST-${a.dpt[0]}-${a.dpt[1]}" />\n`).join(''), '    ')).join(''), '  ');
    }).join('') + '</GroupAddress-Export>\n';
}
