/** Zugriff auf PostgreSQL und Aufbau des Schemas. */
import pg from 'pg';

export type Zeile = Record<string, any>;
export interface Abfrage { q(sql: string, werte?: unknown[]): Promise<Zeile[]> }
export interface Datenbank extends Abfrage {
  /** Alles oder nichts */
  tx<T>(f: (a: Abfrage) => Promise<T>): Promise<T>;
  ende(): Promise<void>;
}

/** Jeder Eintrag läuft genau einmal. Nie ändern, nur neue anhängen. */
const SCHRITTE = [
  `CREATE TABLE firma (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     name text NOT NULL,
     erstellt timestamptz NOT NULL DEFAULT now()
   );
   CREATE TABLE nutzer (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     firma_id uuid NOT NULL REFERENCES firma(id) ON DELETE CASCADE,
     email text NOT NULL UNIQUE CHECK (email = lower(email)),
     name text NOT NULL,
     rolle text NOT NULL CHECK (rolle IN ('admin', 'meister', 'mitarbeiter')),
     betreiber boolean NOT NULL DEFAULT false,
     aktiv boolean NOT NULL DEFAULT true,
     passwort text NOT NULL,
     erstellt timestamptz NOT NULL DEFAULT now()
   );
   CREATE INDEX nutzer_firma ON nutzer(firma_id);
   CREATE TABLE sitzung (
     token_hash text PRIMARY KEY,
     nutzer_id uuid NOT NULL REFERENCES nutzer(id) ON DELETE CASCADE,
     laeuft_ab timestamptz NOT NULL
   );
   CREATE INDEX sitzung_nutzer ON sitzung(nutzer_id);
   CREATE TABLE einladung (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     token_hash text NOT NULL UNIQUE,
     art text NOT NULL CHECK (art IN ('mitarbeit', 'firma', 'passwort')),
     firma_id uuid REFERENCES firma(id) ON DELETE CASCADE,
     rolle text CHECK (rolle IN ('admin', 'meister', 'mitarbeiter')),
     nutzer_id uuid REFERENCES nutzer(id) ON DELETE CASCADE,
     erstellt_von uuid NOT NULL REFERENCES nutzer(id) ON DELETE CASCADE,
     laeuft_ab timestamptz NOT NULL,
     CHECK (art <> 'mitarbeit' OR (firma_id IS NOT NULL AND rolle IS NOT NULL)),
     CHECK (art <> 'passwort' OR nutzer_id IS NOT NULL)
   );
   CREATE TABLE projekt (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     firma_id uuid NOT NULL REFERENCES firma(id) ON DELETE CASCADE,
     besitzer_id uuid NOT NULL REFERENCES nutzer(id),
     name text NOT NULL,
     schritt text NOT NULL,
     daten jsonb NOT NULL,
     version integer NOT NULL DEFAULT 1,
     geaendert timestamptz NOT NULL DEFAULT now()
   );
   CREATE INDEX projekt_firma ON projekt(firma_id);
   CREATE TABLE vorlage (
     projekt_id uuid NOT NULL REFERENCES projekt(id) ON DELETE CASCADE,
     id text NOT NULL,
     daten jsonb NOT NULL,
     PRIMARY KEY (projekt_id, id)
   );`,
  // 2: Teilen und Bearbeitungssperre. Ohne Eintrag ist ein Projekt privat.
  `ALTER TABLE projekt ADD COLUMN firma_recht text CHECK (firma_recht IN ('lesen', 'bearbeiten'));
   CREATE TABLE freigabe (
     projekt_id uuid NOT NULL REFERENCES projekt(id) ON DELETE CASCADE,
     nutzer_id uuid NOT NULL REFERENCES nutzer(id) ON DELETE CASCADE,
     recht text NOT NULL CHECK (recht IN ('lesen', 'bearbeiten')),
     PRIMARY KEY (projekt_id, nutzer_id)
   );
   CREATE INDEX freigabe_nutzer ON freigabe(nutzer_id);
   CREATE TABLE sperre (
     projekt_id uuid PRIMARY KEY REFERENCES projekt(id) ON DELETE CASCADE,
     nutzer_id uuid NOT NULL REFERENCES nutzer(id) ON DELETE CASCADE,
     fenster text NOT NULL,
     aktiv timestamptz NOT NULL,
     gesehen timestamptz NOT NULL
   );`,
  // 3: Freigegebene Versionen und Kundenlink. Versionen werden nur angelegt, nie geändert.
  `ALTER TABLE firma ADD COLUMN telefon text NOT NULL DEFAULT '';
   ALTER TABLE firma ADD COLUMN email text NOT NULL DEFAULT '';
   CREATE TABLE version (
     projekt_id uuid NOT NULL REFERENCES projekt(id) ON DELETE CASCADE,
     nr integer NOT NULL,
     erstellt timestamptz NOT NULL DEFAULT now(),
     ersteller text NOT NULL,
     notiz text NOT NULL,
     hinweise jsonb NOT NULL,
     schritt text NOT NULL,
     daten jsonb NOT NULL,
     kunde jsonb NOT NULL,
     PRIMARY KEY (projekt_id, nr)
   );
   CREATE TABLE kundenlink (
     projekt_id uuid PRIMARY KEY REFERENCES projekt(id) ON DELETE CASCADE,
     token text NOT NULL UNIQUE,
     erstellt timestamptz NOT NULL DEFAULT now()
   );`,
  // 4: Offene Registrierung. Einladungen ohne Absender kommen per E-Mail; "email" ist dann die bestätigte Adresse.
  `ALTER TABLE einladung ALTER COLUMN erstellt_von DROP NOT NULL;
   ALTER TABLE einladung ADD COLUMN email text;
   ALTER TABLE firma ADD COLUMN gesperrt boolean NOT NULL DEFAULT false;`,
  // 5: Eigene Vorlagen für Großverbraucher, gemeinsam für die ganze Firma
  `CREATE TABLE geraetevorlage (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     firma_id uuid NOT NULL REFERENCES firma(id) ON DELETE CASCADE,
     name text NOT NULL,
     daten jsonb NOT NULL,
     UNIQUE (firma_id, name)
   );`,
  // 6: Größe der Pläne und Fotos, damit sich der Platz je Firma begrenzen lässt
  `ALTER TABLE vorlage ADD COLUMN groesse integer NOT NULL DEFAULT 0;
   UPDATE vorlage SET groesse = octet_length(daten::text);`,
];

export async function schemaAktualisieren(db: Datenbank) {
  await db.tx(async (a) => {
    // Nur ein Server darf gleichzeitig umbauen
    await a.q('SELECT pg_advisory_xact_lock(471100)');
    await a.q('CREATE TABLE IF NOT EXISTS schema_stand (nr integer PRIMARY KEY)');
    const stand = (await a.q('SELECT coalesce(max(nr), 0) AS nr FROM schema_stand'))[0].nr as number;
    if (stand > SCHRITTE.length) throw Error('Die Datenbank stammt von einer neueren Version der App.');
    for (let i = stand; i < SCHRITTE.length; i++) {
      for (const s of SCHRITTE[i].split(';').filter((x) => x.trim())) await a.q(s);
      await a.q('INSERT INTO schema_stand VALUES ($1)', [i + 1]);
    }
  });
}

export async function verbinden(url: string): Promise<Datenbank> {
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  pool.on('error', (e) => console.error('Datenbank:', e.message));
  // Beim gemeinsamen Start braucht die Datenbank oft etwas länger
  for (let i = 0; ; i++) {
    try { await pool.query('SELECT 1'); break; } catch (e) {
      if (i >= 30) throw e;
      await new Promise((ok) => setTimeout(ok, 1000));
    }
  }
  return {
    q: async (sql, werte) => (await pool.query(sql, werte)).rows,
    async tx(f) {
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        const r = await f({ q: async (sql, werte) => (await c.query(sql, werte)).rows });
        await c.query('COMMIT');
        return r;
      } catch (e) {
        await c.query('ROLLBACK').catch(() => {});
        throw e;
      } finally { c.release(); }
    },
    ende: () => pool.end(),
  };
}
