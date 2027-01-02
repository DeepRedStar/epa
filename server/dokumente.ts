/**
 * Abgeschlossene Dokumente und die Prüfsummenkette je Firma. Jeder Eintrag enthält die Prüfsumme des vorigen;
 * Ändern und Löschen verhindert zusätzlich die Datenbank selbst (Schritt 7 in `datenbank.ts`).
 */
import { DOKUMENT_STIL, zeitText } from '../src/rechnen/dokument';
import { PROTOKOLLE } from '../src/modell/protokoll';
import type { ProtokollArt } from '../src/modell/typen';
import type { Abfrage, Zeile } from './datenbank';
import { pruefsumme } from './geheimnis';
import { zipBauen, type ZipDatei } from '../src/rechnen/zip';

export type KettenArt = 'abgeschlossen' | 'berichtigt' | 'ausgegeben' | 'archiv' | 'geloescht';
const START = '0'.repeat(64);
export const eintragSumme = (e: { nr: number; zeit: string; wer: string; art: string; dokument: string; inhalt: string; vorher: string }) =>
  pruefsumme(JSON.stringify([e.nr, e.zeit, e.wer, e.art, e.dokument, e.inhalt, e.vorher]));

/** Hängt einen Eintrag an; läuft immer in einer Transaktion */
export async function anhaengen(a: Abfrage, firma: string, wer: string, art: KettenArt, dokument: string, inhalt: string, zeit = new Date().toISOString()) {
  await a.q('SELECT 1 FROM firma WHERE id = $1 FOR UPDATE', [firma]);
  const v = (await a.q('SELECT nr, summe FROM kette WHERE firma_id = $1 ORDER BY nr DESC LIMIT 1', [firma]))[0], e = { nr: (v?.nr ?? 0) + 1, zeit, wer, art, dokument, inhalt, vorher: v?.summe ?? START }, summe = eintragSumme(e);
  await a.q('INSERT INTO kette (firma_id, nr, zeit, wer, art, dokument_id, inhalt, vorher, summe) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [firma, e.nr, zeit, wer, art, dokument, inhalt, e.vorher, summe]);
  return { nr: e.nr, summe };
}

/** Rechnet die ganze Kette nach und vergleicht jedes Dokument und Foto mit seiner Prüfsumme */
export async function kettePruefen(a: Abfrage, firma: string): Promise<{ eintraege: number; dokumente: number; fehler: string[]; stand: string }> {
  const fehler: string[] = [], kette = await a.q('SELECT nr, zeit, wer, art, dokument_id AS dokument, inhalt, vorher, summe FROM kette WHERE firma_id = $1 ORDER BY nr', [firma]);
  let vorher = START, dokumente = 0;
  const erwartet = new Map<string, string>(), geloescht = new Set<string>();
  kette.forEach((e, i) => {
    if (e.nr !== i + 1) fehler.push(`Eintrag ${i + 1} fehlt.`);
    if (e.vorher !== vorher || eintragSumme(e as Parameters<typeof eintragSumme>[0]) !== e.summe) fehler.push(`Eintrag ${e.nr} wurde verändert.`);
    vorher = e.summe;
    if (e.art === 'abgeschlossen' || e.art === 'berichtigt') erwartet.set(e.dokument, e.inhalt);
    if (e.art === 'geloescht') geloescht.add(e.dokument);
  });
  const da = new Map((await a.q('SELECT id, nr FROM dokument WHERE firma_id = $1', [firma])).map((d) => [d.id as string, d.nr as number]));
  for (const id of da.keys()) if (!erwartet.has(id)) fehler.push(`Dokument Nr. ${da.get(id)} steht nicht in der Kette.`);
  for (const [id, summe] of erwartet) {
    if (!da.has(id)) { fehler.push('Ein Dokument aus der Kette fehlt.'); continue; }
    const d = (await a.q('SELECT nr, inhalt FROM dokument WHERE id = $1', [id]))[0];
    if (d.inhalt == null) { if (!geloescht.has(id)) fehler.push(`Dokument Nr. ${d.nr} hat keinen Inhalt mehr.`); continue; }
    dokumente++;
    if (pruefsumme(d.inhalt) !== summe) { fehler.push(`Dokument Nr. ${d.nr} wurde verändert.`); continue; }
    const soll = new Map((JSON.parse(d.inhalt).fotos as { id: string; summe: string }[]).map((f) => [f.id, f.summe]));
    for (const f of await a.q('SELECT id, daten FROM dokument_foto WHERE dokument_id = $1', [id])) { if (soll.get(f.id) !== pruefsumme(f.daten)) fehler.push(`Ein Foto in Dokument Nr. ${d.nr} wurde verändert.`); soll.delete(f.id); }
    if (soll.size) fehler.push(`In Dokument Nr. ${d.nr} fehlt ein Foto.`);
  }
  return { eintraege: kette.length, dokumente, fehler, stand: vorher };
}

const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const LIESMICH = `Archiv aus dem Elektroplaner

dokumente/*.html   zum Lesen und Drucken in jedem Browser
dokumente/*.json   vollständiger Inhalt mit Plan, Messwerten, Regeldatei und Programmversion
fotos/             Fotos, auf die die Dokumente verweisen
zeitstempel/*.tsr  Antworten des Zeitstempeldienstes, falls eingerichtet
kette.csv          Prüfsummenkette der Firma

Prüfen ohne die App
1. sha256sum dokumente/001.json ergibt den Wert in der Spalte "inhalt" von kette.csv.
2. Die Spalte "summe" ist SHA-256 über diese Liste als JSON ohne Leerzeichen:
   [nr, zeit, wer, art, dokument, inhalt, vorher]
3. "vorher" ist die "summe" der Zeile davor, in der ersten Zeile 64 Nullen.
4. Fotos: Der Wert in der JSON-Datei unter "fotos" ist SHA-256 über den Text "data:image/jpeg;base64," mit dem Bild als Base64.
5. Zeitstempel: openssl ts -verify -digest <summe> -in <Datei> -CAfile <Zertifikat des Dienstes>

Maßgeblich sind die JSON-Dateien. Einträge zu Dokumenten anderer Projekte stehen nur mit ihrer Prüfsumme in der Kette.
`;

/** Alle Dateien eines Archivs. Ohne `projekt` das der ganzen Firma. */
export async function* archivDateien(a: Abfrage, firma: string, projekt: string | null): AsyncGenerator<ZipDatei> {
  const eigene = new Set<string>();
  yield { name: 'LIESMICH.txt', inhalt: Buffer.from(LIESMICH) };
  for (const { id } of await a.q('SELECT id FROM dokument WHERE firma_id = $1 AND ($2::uuid IS NULL OR projekt_id = $2) ORDER BY nr', [firma, projekt])) {
    eigene.add(id);
    const d = (await a.q('SELECT nr, art, inhalt, summe, erstellt FROM dokument WHERE id = $1', [id]))[0], n = String(d.nr).padStart(3, '0');
    if (d.inhalt == null) continue;
    const i = JSON.parse(d.inhalt);
    const titel = `${PROTOKOLLE[d.art as ProtokollArt].name} Nr. ${d.nr}`;
    const html = `<!doctype html><html lang="de"><meta charset="utf-8"><title>${titel}</title><style>${DOKUMENT_STIL}</style><h1>${titel}</h1><p><b>${esc(i.firma)}</b></p>${i.blatt.replace(/<img data-foto="([\w-]+)"/g, `<img src="../fotos/${n}-$1.jpg"`)}<footer>Abgeschlossen am ${zeitText(i.zeit)} von ${esc(i.wer)}. Prüfsumme ${d.summe}</footer></html>`;
    yield { name: `dokumente/${n}.html`, inhalt: Buffer.from(html) };
    yield { name: `dokumente/${n}.json`, inhalt: Buffer.from(d.inhalt) };
    for (const f of await a.q('SELECT id, daten FROM dokument_foto WHERE dokument_id = $1', [id])) yield { name: `fotos/${n}-${f.id}.jpg`, inhalt: Buffer.from(f.daten.split(',')[1], 'base64') };
  }
  for (const s of await a.q('SELECT s.nr, s.antwort FROM zeitstempel s JOIN kette k ON k.firma_id = s.firma_id AND k.nr = s.nr JOIN dokument d ON d.id = k.dokument_id WHERE s.firma_id = $1 AND ($2::uuid IS NULL OR d.projekt_id = $2)', [firma, projekt])) yield { name: `zeitstempel/kette-${s.nr}.tsr`, inhalt: Buffer.from(s.antwort, 'base64') };
  const csv = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;
  // Namen aus anderen Projekten gehören nicht in das Archiv
  const zeilen = (await a.q('SELECT nr, zeit, wer, art, dokument_id, inhalt, vorher, summe FROM kette WHERE firma_id = $1 ORDER BY nr', [firma])).map((e: Zeile) => (eigene.has(e.dokument_id) ? [e.nr, e.zeit, e.wer, e.art, e.dokument_id, e.inhalt, e.vorher, e.summe] : [e.nr, '', '', '', '', '', e.vorher, e.summe]).map(csv).join(','));
  yield { name: 'kette.csv', inhalt: Buffer.from(['nr,zeit,wer,art,dokument,inhalt,vorher,summe', ...zeilen].join('\r\n') + '\r\n') };
}
export async function archivBauen(a: Abfrage, firma: string, projekt: string): Promise<Buffer> {
  const dateien: ZipDatei[] = [];
  for await (const d of archivDateien(a, firma, projekt)) dateien.push(d);
  return Buffer.from(zipBauen(dateien).buffer);
}
