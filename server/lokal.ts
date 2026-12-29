/** Eingebettete Datenbank in einem Ordner, für das Windows-Programm und die Tests. Docker nutzt PostgreSQL. */
import { PGlite } from '@electric-sql/pglite';
import { gunzipSync } from 'node:zlib';
import type { Datenbank, Zeile } from './datenbank';

export const ausPglite = (pg: PGlite): Datenbank => ({
  q: async (sql, w) => (await pg.query(sql, w)).rows as Zeile[],
  tx: (f) => pg.transaction((t) => f({ q: async (sql, w) => (await t.query(sql, w)).rows as Zeile[] })) as never,
  ende: () => pg.close(),
});
export interface LokaleDatenbank extends Datenbank {
  /** Vollständiger Stand als gepackte Datei */
  sichern(): Promise<Uint8Array>;
}
/** Öffnet oder legt an; `sicherung` füllt einen neuen Ordner */
export async function verbindenLokal(ordner: string, sicherung?: Uint8Array): Promise<LokaleDatenbank> {
  // Selbst entpacken: An einem abgeschnittenen Archiv scheitert PGlite außerhalb jeder Fehlerbehandlung
  const tar = sicherung && new Uint8Array(gunzipSync(sicherung));
  const pg = await PGlite.create({ dataDir: ordner, ...(tar ? { loadDataDir: new Blob([tar], { type: 'application/x-tar' }) } : {}) });
  return { ...ausPglite(pg), sichern: async () => new Uint8Array(await (await pg.dumpDataDir('gzip')).arrayBuffer()) };
}
