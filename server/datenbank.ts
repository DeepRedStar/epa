/** Zugriff auf PostgreSQL und Aufbau des Schemas. */
import pg from 'pg';

export type Zeile = Record<string, any>;
export interface Abfrage { q(sql: string, werte?: unknown[]): Promise<Zeile[]> }
export interface Datenbank extends Abfrage {
  /** Alles oder nichts */
  tx<T>(f: (a: Abfrage) => Promise<T>): Promise<T>;
  ende(): Promise<void>;
}

/** Der Kalendertag in Deutschland, unabhängig von der Uhr der Datenbank */
export const HEUTE = "(now() AT TIME ZONE 'Europe/Berlin')::date";

/** Jeder Eintrag läuft genau einmal. Nie ändern, nur neue anhängen. */
const SCHRITTE: (string | string[])[] = [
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
  // 7: Abgeschlossene Dokumente mit Prüfsummenkette. Die Auslöser gelten auch für die App selbst.
  [
    `ALTER TABLE nutzer ADD COLUMN pruefer boolean NOT NULL DEFAULT false, ADD COLUMN qualifikation text NOT NULL DEFAULT ''`,
    `ALTER TABLE firma ADD COLUMN fristen jsonb NOT NULL DEFAULT '{}'`,
    `ALTER TABLE projekt ADD COLUMN archiviert boolean NOT NULL DEFAULT false`,
    `CREATE TABLE messgeraet (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      firma_id uuid NOT NULL REFERENCES firma(id) ON DELETE CASCADE,
      nr text NOT NULL,
      daten jsonb NOT NULL,
      UNIQUE (firma_id, nr)
    )`,
    `CREATE TABLE dokument (
      id uuid PRIMARY KEY,
      firma_id uuid NOT NULL REFERENCES firma(id),
      projekt_id uuid NOT NULL REFERENCES projekt(id),
      nr integer NOT NULL,
      art text NOT NULL,
      datum date NOT NULL,
      erstellt text NOT NULL,
      ersteller text NOT NULL,
      ersetzt uuid UNIQUE REFERENCES dokument(id),
      naechste date,
      aufbewahren_bis date,
      inhalt text,
      summe text NOT NULL,
      UNIQUE (firma_id, nr)
    )`,
    `CREATE INDEX dokument_projekt ON dokument(projekt_id)`,
    `CREATE TABLE dokument_foto (
      dokument_id uuid NOT NULL REFERENCES dokument(id),
      id text NOT NULL,
      daten text NOT NULL,
      PRIMARY KEY (dokument_id, id)
    )`,
    `CREATE TABLE kette (
      firma_id uuid NOT NULL REFERENCES firma(id),
      nr integer NOT NULL,
      zeit text NOT NULL,
      wer text NOT NULL,
      art text NOT NULL,
      dokument_id uuid NOT NULL REFERENCES dokument(id),
      inhalt text NOT NULL,
      vorher text NOT NULL,
      summe text NOT NULL UNIQUE,
      PRIMARY KEY (firma_id, nr)
    )`,
    `CREATE TABLE zeitstempel (
      firma_id uuid NOT NULL,
      nr integer NOT NULL,
      antwort text NOT NULL,
      PRIMARY KEY (firma_id, nr),
      FOREIGN KEY (firma_id, nr) REFERENCES kette(firma_id, nr)
    )`,
    `CREATE FUNCTION unveraenderlich() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Abgeschlossene Dokumente lassen sich nicht ändern oder löschen.'; END $$`,
    // Einzige Ausnahme: Nach Ablauf der Aufbewahrung darf der Inhalt weg, der Eintrag bleibt
    `CREATE FUNCTION dokument_leeren() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF OLD.inhalt IS NOT NULL AND NEW.inhalt IS NULL AND OLD.aufbewahren_bis < current_date AND to_jsonb(NEW) - 'inhalt' = to_jsonb(OLD) - 'inhalt' THEN RETURN NEW; END IF;
      RAISE EXCEPTION 'Abgeschlossene Dokumente lassen sich nicht ändern oder löschen.';
    END $$`,
    `CREATE FUNCTION foto_leeren() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF (SELECT inhalt IS NULL FROM dokument WHERE id = OLD.dokument_id) THEN RETURN OLD; END IF;
      RAISE EXCEPTION 'Abgeschlossene Dokumente lassen sich nicht ändern oder löschen.';
    END $$`,
    `CREATE TRIGGER fest BEFORE UPDATE OR DELETE ON kette FOR EACH ROW EXECUTE FUNCTION unveraenderlich()`,
    `CREATE TRIGGER fest_ganz BEFORE TRUNCATE ON kette FOR EACH STATEMENT EXECUTE FUNCTION unveraenderlich()`,
    `CREATE TRIGGER fest BEFORE UPDATE OR DELETE ON zeitstempel FOR EACH ROW EXECUTE FUNCTION unveraenderlich()`,
    `CREATE TRIGGER fest_ganz BEFORE TRUNCATE ON zeitstempel FOR EACH STATEMENT EXECUTE FUNCTION unveraenderlich()`,
    `CREATE TRIGGER fest BEFORE UPDATE ON dokument FOR EACH ROW EXECUTE FUNCTION dokument_leeren()`,
    `CREATE TRIGGER fest_weg BEFORE DELETE ON dokument FOR EACH ROW EXECUTE FUNCTION unveraenderlich()`,
    `CREATE TRIGGER fest_ganz BEFORE TRUNCATE ON dokument FOR EACH STATEMENT EXECUTE FUNCTION unveraenderlich()`,
    `CREATE TRIGGER fest BEFORE UPDATE ON dokument_foto FOR EACH ROW EXECUTE FUNCTION unveraenderlich()`,
    `CREATE TRIGGER fest_weg BEFORE DELETE ON dokument_foto FOR EACH ROW EXECUTE FUNCTION foto_leeren()`,
    `CREATE TRIGGER fest_ganz BEFORE TRUNCATE ON dokument_foto FOR EACH STATEMENT EXECUTE FUNCTION unveraenderlich()`,
  ],
  // 8: Zustimmung des Kunden zu einer Version, höchstens eine je Version
  `ALTER TABLE version ADD COLUMN anfrage text;
   CREATE TABLE zustimmung (
     projekt_id uuid NOT NULL,
     nr integer NOT NULL,
     ja boolean NOT NULL,
     name text NOT NULL,
     bemerkung text NOT NULL,
     zeit timestamptz NOT NULL DEFAULT now(),
     PRIMARY KEY (projekt_id, nr),
     FOREIGN KEY (projekt_id, nr) REFERENCES version(projekt_id, nr) ON DELETE CASCADE
   );`,
  // 9: Eigene Grenzwerte je Firma. Freigegebene Fassungen bleiben, wie sie sind; ohne Daten heißt: zurückgezogen, es gilt die Regeldatei.
  [
    `CREATE TABLE regelentwurf (
      firma_id uuid PRIMARY KEY REFERENCES firma(id),
      daten jsonb NOT NULL,
      geprueft jsonb NOT NULL,
      version integer NOT NULL DEFAULT 1,
      geaendert timestamptz NOT NULL DEFAULT now(),
      wer text NOT NULL
    )`,
    `CREATE TABLE regelfassung (
      firma_id uuid NOT NULL REFERENCES firma(id),
      nr integer NOT NULL,
      daten jsonb,
      wer text NOT NULL,
      zeit timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (firma_id, nr)
    )`,
    `CREATE FUNCTION fassung_fest() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Freigegebene Grenzwerte lassen sich nicht ändern oder löschen.'; END $$`,
    `CREATE TRIGGER fest BEFORE UPDATE OR DELETE ON regelfassung FOR EACH ROW EXECUTE FUNCTION fassung_fest()`,
    `CREATE TRIGGER fest_ganz BEFORE TRUNCATE ON regelfassung FOR EACH STATEMENT EXECUTE FUNCTION fassung_fest()`,
  ],
  // 10: Nutzungszeitraum und Speicher je Firma, zweiter Faktor, Firma löschen. Die Auslöser aus 7 und 9 lassen Löschen nur zu, wenn die Wartezeit der Firma vorbei ist.
  [
    `ALTER TABLE firma ADD COLUMN frist_bis date, ADD COLUMN probe boolean NOT NULL DEFAULT false, ADD COLUMN speicher_mb integer,
      ADD COLUMN loeschen_am date, ADD COLUMN loeschen_von text CHECK (loeschen_von IN ('firma', 'betreiber')), ADD COLUMN mitgenommen timestamptz`,
    `ALTER TABLE nutzer ADD COLUMN zf_geheim text, ADD COLUMN zf_neu text, ADD COLUMN zf_zaehler integer NOT NULL DEFAULT 0`,
    `CREATE TABLE zweitfaktor_code (
      nutzer_id uuid NOT NULL REFERENCES nutzer(id) ON DELETE CASCADE,
      hash text NOT NULL,
      PRIMARY KEY (nutzer_id, hash)
    )`,
    `CREATE TABLE betrieb (k text PRIMARY KEY, wert jsonb NOT NULL)`,
    `CREATE TABLE loeschung (
      firma_id uuid PRIMARY KEY,
      zeit timestamptz NOT NULL DEFAULT now(),
      dokumente integer NOT NULL,
      kette_stand text
    )`,
    `CREATE FUNCTION firma_faellig(f uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS (SELECT 1 FROM firma WHERE id = f AND loeschen_am <= ${HEUTE}) $$`,
    `CREATE OR REPLACE FUNCTION unveraenderlich() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF TG_OP = 'DELETE' THEN IF firma_faellig((to_jsonb(OLD) ->> 'firma_id')::uuid) THEN RETURN OLD; END IF; END IF;
      RAISE EXCEPTION 'Abgeschlossene Dokumente lassen sich nicht ändern oder löschen.';
    END $$`,
    `CREATE OR REPLACE FUNCTION foto_leeren() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF (SELECT inhalt IS NULL OR firma_faellig(firma_id) FROM dokument WHERE id = OLD.dokument_id) THEN RETURN OLD; END IF;
      RAISE EXCEPTION 'Abgeschlossene Dokumente lassen sich nicht ändern oder löschen.';
    END $$`,
    `CREATE OR REPLACE FUNCTION fassung_fest() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF TG_OP = 'DELETE' THEN IF firma_faellig(OLD.firma_id) THEN RETURN OLD; END IF; END IF;
      RAISE EXCEPTION 'Freigegebene Grenzwerte lassen sich nicht ändern oder löschen.';
    END $$`,
  ],
];

/** Stand, den diese Version der App versteht */
export const SCHEMA_STAND = SCHRITTE.length;

export const schemaAktualisieren = (db: Datenbank) => db.tx(async (a) => {
  // Nur ein Server darf gleichzeitig umbauen
  await a.q('SELECT pg_advisory_xact_lock(471100)');
  await schemaBis(a);
});
/** Führt fehlende Schritte aus, höchstens bis `ziel`. Beim Zurückspielen entsteht so zuerst der Stand der Sicherung. */
export async function schemaBis(a: Abfrage, ziel = SCHRITTE.length) {
  await a.q('CREATE TABLE IF NOT EXISTS schema_stand (nr integer PRIMARY KEY)');
  const stand = (await a.q('SELECT coalesce(max(nr), 0) AS nr FROM schema_stand'))[0].nr as number;
  if (stand > SCHRITTE.length) throw Error('Die Datenbank stammt von einer neueren Version der App.');
  for (let i = stand; i < ziel; i++) {
    const s = SCHRITTE[i];
    for (const x of typeof s === 'string' ? s.split(';').filter((y) => y.trim()) : s) await a.q(x);
    await a.q('INSERT INTO schema_stand VALUES ($1)', [i + 1]);
  }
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
