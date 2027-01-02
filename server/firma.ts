/** Eine Firma als Ganzes: belegter Platz, alle Daten mitnehmen, endgültig löschen. */
import { dateienVon, ENDUNG, projektdateiSchreiben } from '../src/modell/projektdatei';
import type { Projekt } from '../src/modell/typen';
import type { ZipDatei } from '../src/rechnen/zip';
import { HEUTE, type Abfrage, type Datenbank } from './datenbank';
import { archivDateien } from './dokumente';

/** Tage zwischen Auftrag und endgültigem Löschen. Bis dahin lässt es sich zurücknehmen. */
export const LOESCHFRIST_TAGE = 30;
/** Nach Ablauf des Zeitraums und vor dem Löschen bleibt alles lesbar, aber nichts ist mehr zu ändern. `f` ist die Firma. */
export const NUR_LESEN = `(coalesce(f.frist_bis < ${HEUTE}, false) OR f.loeschen_am IS NOT NULL)`;
/** Pläne, Fotos und abgeschlossene Dokumente in Byte. `f` ist die Firma. */
export const BELEGT = `((SELECT coalesce(sum(v.groesse), 0) FROM vorlage v JOIN projekt p ON p.id = v.projekt_id WHERE p.firma_id = f.id)
  + (SELECT coalesce(sum(octet_length(d.inhalt)), 0) FROM dokument d WHERE d.firma_id = f.id)
  + (SELECT coalesce(sum(octet_length(t.daten)), 0) FROM dokument_foto t JOIN dokument d ON d.id = t.dokument_id WHERE d.firma_id = f.id))::float8`;

const LIESMICH = `Alle Daten Ihrer Firma aus dem Elektroplaner

firma.json        Kontakt, Nutzer ohne Passwörter, Messgeräte, eigene Vorlagen und Grenzwerte
projekte/         je Projekt eine Projektdatei mit Plänen und Fotos
versionen/        freigegebene Versionen mit der Antwort des Kunden
abgeschlossen/    abgeschlossene Dokumente mit Prüfsummenkette, Erklärung in der LIESMICH.txt dort

Die Projektdateien öffnet jeder Elektroplaner unter "Projektdatei öffnen", auch die kostenlose Fassung ohne Konto.
Abgeschlossene Dokumente lassen sich in jedem Browser lesen und drucken. Bewahren Sie diese Datei gut auf:
Wer sie hat, sieht alle Angaben zu Ihren Kunden.
`;
const json = (v: unknown) => Buffer.from(JSON.stringify(v, null, 1));
const dateiname = (s: string) => s.normalize('NFC').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '').slice(0, 60) || 'Projekt';

export async function* firmaDateien(a: Abfrage, firma: string, version: string): AsyncGenerator<ZipDatei> {
  const alle = (sql: string) => a.q(sql, [firma]), zeit = new Date().toISOString();
  yield { name: 'LIESMICH.txt', inhalt: Buffer.from(LIESMICH) };
  yield { name: 'firma.json', inhalt: json({
    format: 'elektroplaner-firma', version, erstellt: zeit, firma: (await alle('SELECT name, telefon, email, fristen, erstellt FROM firma WHERE id = $1'))[0],
    nutzer: await alle('SELECT id, name, email, rolle, aktiv, pruefer, qualifikation, erstellt FROM nutzer WHERE firma_id = $1 ORDER BY erstellt'),
    messgeraete: (await alle('SELECT daten FROM messgeraet WHERE firma_id = $1 ORDER BY nr')).map((x) => x.daten),
    geraetevorlagen: (await alle('SELECT daten FROM geraetevorlage WHERE firma_id = $1 ORDER BY name')).map((x) => x.daten),
    grenzwerte: { entwurf: (await alle('SELECT daten, geprueft, geaendert, wer FROM regelentwurf WHERE firma_id = $1'))[0] ?? null, fassungen: await alle('SELECT nr, daten, wer, zeit FROM regelfassung WHERE firma_id = $1 ORDER BY nr') },
  }) };
  let n = 0;
  for (const { id } of await alle('SELECT id FROM projekt WHERE firma_id = $1 ORDER BY geaendert')) {
    const p = (await a.q('SELECT p.name, p.schritt, p.daten, p.archiviert, n.name AS besitzer FROM projekt p JOIN nutzer n ON n.id = p.besitzer_id WHERE p.id = $1', [id]))[0];
    if (!p) continue; // inzwischen gelöscht
    const S = p.daten as Projekt, name = `${String(++n).padStart(3, '0')} ${dateiname(p.name)}`, dateien: Parameters<typeof projektdateiSchreiben>[2] = {};
    for (const d of new Set(dateienVon(S))) {
      const v = (await a.q('SELECT daten FROM vorlage WHERE projekt_id = $1 AND id = $2', [id, d]))[0];
      if (v) dateien[d] = v.daten;
    }
    yield { name: `projekte/${name}${ENDUNG}`, inhalt: Buffer.from(projektdateiSchreiben(S, p.schritt, dateien, version, zeit)) };
    for (const { nr } of await a.q('SELECT nr FROM version WHERE projekt_id = $1 ORDER BY nr', [id])) {
      const v = (await a.q('SELECT nr, erstellt, ersteller, notiz, hinweise, anfrage, daten, kunde FROM version WHERE projekt_id = $1 AND nr = $2', [id, nr]))[0];
      const antwort = (await a.q('SELECT ja, name, bemerkung, zeit FROM zustimmung WHERE projekt_id = $1 AND nr = $2', [id, nr]))[0] ?? null;
      if (v) yield { name: `versionen/${name}/${String(nr).padStart(3, '0')}.json`, inhalt: json({ ...v, antwort }) };
    }
  }
  if ((await alle('SELECT 1 FROM dokument WHERE firma_id = $1 LIMIT 1')).length) for await (const d of archivDateien(a, firma, null)) yield { ...d, name: 'abgeschlossen/' + d.name };
}

/** Löscht Firmen, deren Wartezeit vorbei ist. Übrig bleibt nur ein Eintrag ohne Namen, der das Löschen belegt. */
export async function faelligeLoeschen(db: Datenbank) {
  const faellig = await db.q(`SELECT f.id FROM firma f WHERE f.loeschen_am <= ${HEUTE} AND NOT EXISTS (SELECT 1 FROM nutzer n WHERE n.firma_id = f.id AND n.betreiber)`);
  for (const { id } of faellig) {
    await db.tx(async (a) => {
      if (!(await a.q(`SELECT 1 FROM firma WHERE id = $1 AND loeschen_am <= ${HEUTE} FOR UPDATE`, [id])).length) return;
      const k = (await a.q('SELECT summe FROM kette WHERE firma_id = $1 ORDER BY nr DESC LIMIT 1', [id]))[0], n = (await a.q('SELECT count(*)::int AS n FROM dokument WHERE firma_id = $1', [id]))[0].n;
      await a.q('DELETE FROM dokument_foto WHERE dokument_id IN (SELECT id FROM dokument WHERE firma_id = $1)', [id]);
      for (const t of ['zeitstempel', 'kette', 'dokument', 'regelfassung', 'regelentwurf', 'projekt']) await a.q(`DELETE FROM ${t} WHERE firma_id = $1`, [id]);
      await a.q('DELETE FROM firma WHERE id = $1', [id]);
      await a.q('INSERT INTO loeschung (firma_id, dokumente, kette_stand) VALUES ($1, $2, $3) ON CONFLICT (firma_id) DO UPDATE SET zeit = now()', [id, n, k?.summe ?? null]);
    });
  }
  return faellig.length;
}
