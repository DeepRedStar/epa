/** Schnittstelle unter /api: Anmeldung, Firma, Einladungen und Projekte. */
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { DatenFehler, projektLesen, vorlagenDateiLesen, vorlagenId } from '../src/modell/pruefen';
import type { Abfrage, Datenbank, Zeile } from './datenbank';
import { Bremse, gleich, neuerSchluessel, passwortHash, passwortStimmt, pruefsumme } from './geheimnis';

const KEKS = 'elektroplaner_sitzung', SITZUNG_TAGE = 30, EINLADUNG_TAGE = 7;
const ROLLEN = ['admin', 'meister', 'mitarbeiter'], SCHRITTE = ['import', 'rooms', 'openings', 'devices', 'cables', 'verteiler', 'check', 'unterlagen'];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Fehler, dessen Text der Nutzer sehen darf */
class ApiFehler extends Error {
  constructor(readonly status: 400 | 401 | 403 | 404 | 409 | 429, text: string) { super(text); }
}
const nein = (status: ApiFehler['status'], text: string): never => { throw new ApiFehler(status, text); };

type Umgebung = { Variables: { ich: Zeile } };
type K = Context<Umgebung>;

export interface ApiOptionen {
  version: string;
  /** Schützt die Ersteinrichtung vor Fremden; steht im Protokoll des Servers */
  einrichtungscode: string;
  adresse: (c: Context) => string;
}

export function apiErstellen(db: Datenbank, o: ApiOptionen) {
  const app = new Hono<Umgebung>(), jeKonto = new Bremse(10), jeAdresse = new Bremse(100);

  app.onError((e, c) => {
    if (e instanceof ApiFehler) return c.json({ fehler: e.message }, e.status);
    if (e instanceof DatenFehler) return c.json({ fehler: e.message }, 400);
    console.error(e);
    return c.json({ fehler: 'Auf dem Server ist ein Fehler aufgetreten.' }, 500);
  });
  app.notFound((c) => c.json({ fehler: 'Nicht gefunden.' }, 404));

  app.use(async (c, weiter) => {
    c.header('Cache-Control', 'no-store');
    // Anfragen fremder Seiten abweisen: Browser schicken bei Änderungen immer Origin mit
    const herkunft = c.req.header('origin');
    if (!['GET', 'HEAD'].includes(c.req.method) && herkunft) {
      let host = '';
      try { host = new URL(herkunft).host; } catch { /* bleibt leer */ }
      if (host !== c.req.header('host')) nein(403, 'Anfrage von einer fremden Seite abgelehnt.');
    }
    await weiter();
  });
  const zuGross = (c: Context) => c.json({ fehler: 'Die Daten sind zu groß.' }, 413);
  const klein = bodyLimit({ maxSize: 4 * 1024 * 1024, onError: zuGross }), gross = bodyLimit({ maxSize: 32 * 1024 * 1024, onError: zuGross });
  app.use((c, weiter) => (/\/vorlagen\//.test(c.req.path) ? gross(c, weiter) : klein(c, weiter)));

  /* Hilfen */

  const koerper = async (c: Context): Promise<Zeile> => {
    if (!c.req.header('content-type')?.startsWith('application/json')) nein(400, 'JSON erwartet.');
    const x = await c.req.json().catch(() => null);
    return x && typeof x === 'object' && !Array.isArray(x) ? x : nein(400, 'Ungültige Anfrage.');
  };
  const text = (v: unknown, name: string, max = 100) => {
    const s = typeof v === 'string' ? v.trim() : '';
    return s && s.length <= max ? s : nein(400, `${name} fehlt oder ist zu lang.`);
  };
  const email = (v: unknown) => {
    const s = text(v, 'E-Mail-Adresse', 200).toLowerCase();
    return /^[^\s@<>"]+@[^\s@<>"]+$/.test(s) ? s : nein(400, 'Diese E-Mail-Adresse ist ungültig.');
  };
  const passwort = (v: unknown) => (typeof v === 'string' && v.length >= 10 && v.length <= 200 ? v : nein(400, 'Das Passwort braucht mindestens 10 Zeichen.'));
  const rolle = (v: unknown) => (ROLLEN.includes(v as string) ? (v as string) : nein(400, 'Unbekannte Rolle.'));
  const kennung = (c: K) => { const id = c.req.param('id') ?? ''; return UUID.test(id) ? id : nein(404, 'Nicht gefunden.'); };
  const keks = (c: Context) => ({ httpOnly: true, sameSite: 'Lax' as const, path: '/', secure: c.req.header('x-forwarded-proto') === 'https' || c.req.url.startsWith('https:') });

  const sitzungStarten = async (c: Context, a: Abfrage, nutzerId: string) => {
    const t = neuerSchluessel();
    await a.q('DELETE FROM sitzung WHERE laeuft_ab < now()');
    await a.q("INSERT INTO sitzung VALUES ($1, $2, now() + $3 * interval '1 day')", [pruefsumme(t), nutzerId, SITZUNG_TAGE]);
    setCookie(c, KEKS, t, { ...keks(c), maxAge: SITZUNG_TAGE * 86400 });
  };
  const angemeldet = async (c: Context) => {
    const t = getCookie(c, KEKS);
    if (!t) return undefined;
    return (await db.q(`SELECT n.id, n.name, n.email, n.rolle, n.betreiber, n.firma_id, f.name AS firma FROM sitzung s
      JOIN nutzer n ON n.id = s.nutzer_id JOIN firma f ON f.id = n.firma_id WHERE s.token_hash = $1 AND s.laeuft_ab > now() AND n.aktiv`, [pruefsumme(t)]))[0];
  };
  const nachAussen = (n: Zeile | undefined) => n && { id: n.id, name: n.name, email: n.email, rolle: n.rolle, betreiber: n.betreiber, firma: n.firma };
  const neuerNutzer = async (a: Abfrage, n: { firma: string; email: string; name: string; rolle: string; hash: string; betreiber?: boolean }) => {
    const r = await a.q('INSERT INTO nutzer (firma_id, email, name, rolle, passwort, betreiber) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (email) DO NOTHING RETURNING id',
      [n.firma, n.email, n.name, n.rolle, n.hash, !!n.betreiber]);
    return (r[0]?.id as string) ?? nein(409, 'Zu dieser E-Mail-Adresse gibt es bereits ein Konto.');
  };
  const leer = async (a: Abfrage) => !(await a.q('SELECT 1 FROM nutzer LIMIT 1')).length;

  /* Ohne Anmeldung */

  app.get('/status', async (c) => c.json({ server: true, version: o.version, einrichten: await leer(db), nutzer: nachAussen(await angemeldet(c)) ?? null }));

  app.post('/einrichten', async (c) => {
    const b = await koerper(c), ip = o.adresse(c);
    if (jeAdresse.gesperrt(ip)) nein(429, 'Zu viele Versuche. Bitte in 15 Minuten noch einmal.');
    if (!gleich(String(b.code ?? '').trim(), o.einrichtungscode)) { jeAdresse.fehlversuch(ip); nein(403, 'Der Einrichtungscode stimmt nicht.'); }
    const firma = text(b.firma, 'Firma'), name = text(b.name, 'Name'), mail = email(b.email), hash = await passwortHash(passwort(b.passwort));
    await db.tx(async (a) => {
      await a.q('SELECT pg_advisory_xact_lock(471101)');
      if (!(await leer(a))) nein(409, 'Der Server ist bereits eingerichtet.');
      const f = (await a.q('INSERT INTO firma (name) VALUES ($1) RETURNING id', [firma]))[0].id;
      await sitzungStarten(c, a, await neuerNutzer(a, { firma: f, email: mail, name, rolle: 'admin', hash, betreiber: true }));
    });
    return c.json({ ok: true });
  });

  app.post('/anmelden', async (c) => {
    const b = await koerper(c), ip = o.adresse(c), mail = String(b.email ?? '').trim().toLowerCase().slice(0, 200);
    if (jeKonto.gesperrt(mail) || jeAdresse.gesperrt(ip)) nein(429, 'Zu viele Versuche. Bitte in 15 Minuten noch einmal.');
    const n = (await db.q('SELECT id, passwort, aktiv FROM nutzer WHERE email = $1', [mail]))[0];
    if (!(await passwortStimmt(String(b.passwort ?? '').slice(0, 200), n?.passwort)) || !n?.aktiv) {
      jeKonto.fehlversuch(mail);
      jeAdresse.fehlversuch(ip);
      return nein(401, 'E-Mail-Adresse oder Passwort stimmt nicht.');
    }
    jeKonto.frei(mail);
    await sitzungStarten(c, db, n.id);
    return c.json({ ok: true });
  });

  app.post('/abmelden', async (c) => {
    const t = getCookie(c, KEKS);
    if (t) await db.q('DELETE FROM sitzung WHERE token_hash = $1', [pruefsumme(t)]);
    deleteCookie(c, KEKS, keks(c));
    return c.json({ ok: true });
  });

  /** Gültige Einladung; mit `sperren` bleibt sie bis zum Ende der Transaktion reserviert */
  const einladung = async (a: Abfrage, token: unknown, sperren = false) =>
    (await a.q(`SELECT e.*, f.name AS firma, n.email FROM einladung e LEFT JOIN firma f ON f.id = e.firma_id LEFT JOIN nutzer n ON n.id = e.nutzer_id
      WHERE e.token_hash = $1 AND e.laeuft_ab > now()${sperren ? ' FOR UPDATE OF e' : ''}`, [pruefsumme(String(token ?? ''))]))[0]
    ?? nein(404, 'Dieser Link ist abgelaufen oder wurde schon benutzt.');

  app.post('/einladung/pruefen', async (c) => {
    const e = await einladung(db, (await koerper(c)).token);
    return c.json({ art: e.art, firma: e.firma, rolle: e.rolle, email: e.email });
  });
  app.post('/einladung/annehmen', async (c) => {
    const b = await koerper(c), hash = await passwortHash(passwort(b.passwort));
    await db.tx(async (a) => {
      const e = await einladung(a, b.token, true);
      let id: string;
      if (e.art === 'passwort') {
        id = e.nutzer_id;
        await a.q('UPDATE nutzer SET passwort = $2 WHERE id = $1', [id, hash]);
        await a.q('DELETE FROM sitzung WHERE nutzer_id = $1', [id]);
        await a.q("DELETE FROM einladung WHERE nutzer_id = $1 AND art = 'passwort'", [id]);
      } else {
        const name = text(b.name, 'Name'), mail = email(b.email);
        const firma = e.art === 'firma' ? (await a.q('INSERT INTO firma (name) VALUES ($1) RETURNING id', [text(b.firma, 'Firma')]))[0].id : e.firma_id;
        id = await neuerNutzer(a, { firma, email: mail, name, rolle: e.art === 'firma' ? 'admin' : e.rolle, hash });
        await a.q('DELETE FROM einladung WHERE id = $1', [e.id]);
      }
      await sitzungStarten(c, a, id);
    });
    return c.json({ ok: true });
  });

  /* Ab hier nur mit Anmeldung */

  app.use(async (c, weiter) => {
    c.set('ich', (await angemeldet(c)) ?? nein(401, 'Bitte neu anmelden.'));
    await weiter();
  });
  const nurAdmin = (c: K) => { if (c.var.ich.rolle !== 'admin') nein(403, 'Das dürfen nur Admins.'); return c.var.ich; };

  app.post('/ich/passwort', async (c) => {
    const b = await koerper(c), ich = c.var.ich, schluessel = 'pw:' + ich.id;
    if (jeKonto.gesperrt(schluessel)) nein(429, 'Zu viele Versuche. Bitte in 15 Minuten noch einmal.');
    const alt = (await db.q('SELECT passwort FROM nutzer WHERE id = $1', [ich.id]))[0].passwort;
    if (!(await passwortStimmt(String(b.alt ?? '').slice(0, 200), alt))) { jeKonto.fehlversuch(schluessel); nein(403, 'Das bisherige Passwort stimmt nicht.'); }
    const hash = await passwortHash(passwort(b.neu));
    await db.tx(async (a) => {
      await a.q('UPDATE nutzer SET passwort = $2 WHERE id = $1', [ich.id, hash]);
      await a.q('DELETE FROM sitzung WHERE nutzer_id = $1', [ich.id]);
      await sitzungStarten(c, a, ich.id);
    });
    return c.json({ ok: true });
  });

  /* Firma */

  app.get('/firma', async (c) => {
    const ich = nurAdmin(c);
    return c.json({
      nutzer: await db.q('SELECT id, name, email, rolle, aktiv FROM nutzer WHERE firma_id = $1 ORDER BY aktiv DESC, lower(name)', [ich.firma_id]),
      einladungen: await db.q(`SELECT id, art, rolle, laeuft_ab FROM einladung WHERE laeuft_ab > now() AND ((art = 'mitarbeit' AND firma_id = $1) OR (art = 'firma' AND erstellt_von = $2)) ORDER BY laeuft_ab`, [ich.firma_id, ich.id]),
    });
  });
  const einladen = async (von: Zeile, e: { art: string; rolle?: string; nutzer?: string }) => {
    const token = neuerSchluessel();
    await db.q('DELETE FROM einladung WHERE laeuft_ab < now()');
    await db.q("INSERT INTO einladung (token_hash, art, firma_id, rolle, nutzer_id, erstellt_von, laeuft_ab) VALUES ($1,$2,$3,$4,$5,$6, now() + $7 * interval '1 day')",
      [pruefsumme(token), e.art, e.art === 'firma' ? null : von.firma_id, e.rolle ?? null, e.nutzer ?? null, von.id, EINLADUNG_TAGE]);
    return { token, tage: EINLADUNG_TAGE };
  };
  app.post('/einladungen', async (c) => {
    const ich = nurAdmin(c), b = await koerper(c);
    if (b.art === 'firma') {
      if (!ich.betreiber) nein(403, 'Neue Firmen lädt nur der Betreiber des Servers ein.');
      return c.json(await einladen(ich, { art: 'firma' }));
    }
    return c.json(await einladen(ich, { art: 'mitarbeit', rolle: rolle(b.rolle) }));
  });
  app.delete('/einladungen/:id', async (c) => {
    const ich = nurAdmin(c);
    await db.q("DELETE FROM einladung WHERE id = $1 AND ((art = 'mitarbeit' AND firma_id = $2) OR (art = 'firma' AND erstellt_von = $3))", [kennung(c), ich.firma_id, ich.id]);
    return c.json({ ok: true });
  });
  app.patch('/nutzer/:id', async (c) => {
    const ich = nurAdmin(c), id = kennung(c), b = await koerper(c);
    await db.tx(async (a) => {
      // Firma sperren, damit nicht zwei Admins gleichzeitig den jeweils letzten entfernen
      await a.q('SELECT 1 FROM firma WHERE id = $1 FOR UPDATE', [ich.firma_id]);
      const n = (await a.q('SELECT rolle, aktiv FROM nutzer WHERE id = $1 AND firma_id = $2', [id, ich.firma_id]))[0] ?? nein(404, 'Nicht gefunden.');
      const neu = { rolle: b.rolle === undefined ? n.rolle : rolle(b.rolle), aktiv: b.aktiv === undefined ? n.aktiv : b.aktiv === true };
      await a.q('UPDATE nutzer SET rolle = $2, aktiv = $3 WHERE id = $1', [id, neu.rolle, neu.aktiv]);
      if (!(await a.q("SELECT 1 FROM nutzer WHERE firma_id = $1 AND rolle = 'admin' AND aktiv LIMIT 1", [ich.firma_id])).length) nein(409, 'Die Firma braucht mindestens einen aktiven Admin.');
      if (!neu.aktiv) {
        await a.q('DELETE FROM sitzung WHERE nutzer_id = $1', [id]);
        await a.q('DELETE FROM einladung WHERE nutzer_id = $1 OR erstellt_von = $1', [id]);
      }
    });
    return c.json({ ok: true });
  });
  app.post('/nutzer/:id/passwortlink', async (c) => {
    const ich = nurAdmin(c), id = kennung(c);
    if (!(await db.q('SELECT 1 FROM nutzer WHERE id = $1 AND firma_id = $2 AND aktiv', [id, ich.firma_id])).length) nein(404, 'Nicht gefunden.');
    return c.json(await einladen(ich, { art: 'passwort', nutzer: id }));
  });

  /* Projekte: eigene, für Admins alle der Firma */

  const DARF = "p.firma_id = $1 AND (p.besitzer_id = $2 OR $3 = 'admin')";
  const wer = (c: K) => [c.var.ich.firma_id, c.var.ich.id, c.var.ich.rolle];
  const schritt = (v: unknown) => (SCHRITTE.includes(v as string) ? (v as string) : 'rooms');

  app.get('/projekte', async (c) => c.json(await db.q(`SELECT p.id, p.name, p.geaendert, n.name AS besitzer, p.besitzer_id = $2 AS eigenes,
    p.daten->'walls' AS walls, jsonb_array_length(p.daten->'labels') AS raeume
    FROM projekt p JOIN nutzer n ON n.id = p.besitzer_id WHERE ${DARF} ORDER BY p.geaendert DESC`, wer(c))));
  app.get('/projekte/:id', async (c) => {
    const p = (await db.q(`SELECT p.id, p.daten, p.schritt, p.version FROM projekt p WHERE ${DARF} AND p.id = $4`, [...wer(c), kennung(c)]))[0];
    return c.json(p ?? nein(404, 'Dieses Projekt gibt es nicht mehr.'));
  });
  app.post('/projekte', async (c) => {
    const b = await koerper(c), S = projektLesen(b.daten);
    return c.json((await db.q('INSERT INTO projekt (firma_id, besitzer_id, name, schritt, daten) VALUES ($1,$2,$3,$4,$5) RETURNING id, version',
      [c.var.ich.firma_id, c.var.ich.id, S.name, schritt(b.schritt), JSON.stringify(S)]))[0]);
  });
  app.put('/projekte/:id', async (c) => {
    const b = await koerper(c), id = kennung(c), S = projektLesen(b.daten);
    const r = await db.q(`UPDATE projekt p SET name = $4, schritt = $5, daten = $6, version = version + 1, geaendert = now() WHERE ${DARF} AND p.id = $7 AND p.version = $8 RETURNING version`,
      [...wer(c), S.name, schritt(b.schritt), JSON.stringify(S), id, Number.isInteger(b.version) ? b.version : -1]);
    if (r[0]) return c.json(r[0]);
    const da = (await db.q(`SELECT 1 FROM projekt p WHERE ${DARF} AND p.id = $4`, [...wer(c), id])).length;
    return nein(da ? 409 : 404, da ? 'Das Projekt wurde inzwischen an anderer Stelle geändert.' : 'Dieses Projekt gibt es nicht mehr.');
  });
  app.delete('/projekte/:id', async (c) => {
    const r = await db.q(`DELETE FROM projekt p WHERE ${DARF} AND p.id = $4 RETURNING 1`, [...wer(c), kennung(c)]);
    return r.length ? c.json({ ok: true }) : nein(404, 'Dieses Projekt gibt es nicht mehr.');
  });
  app.get('/projekte/:id/vorlagen/:vorlage', async (c) => {
    const v = (await db.q(`SELECT v.daten FROM vorlage v JOIN projekt p ON p.id = v.projekt_id WHERE ${DARF} AND p.id = $4 AND v.id = $5`, [...wer(c), kennung(c), vorlagenId(c.req.param('vorlage'))]))[0];
    return c.json(v?.daten ?? nein(404, 'Die Vorlage gibt es nicht mehr.'));
  });
  app.put('/projekte/:id/vorlagen/:vorlage', async (c) => {
    const id = kennung(c), daten = vorlagenDateiLesen(await koerper(c));
    if (!(await db.q(`SELECT 1 FROM projekt p WHERE ${DARF} AND p.id = $4`, [...wer(c), id])).length) nein(404, 'Dieses Projekt gibt es nicht mehr.');
    await db.q('INSERT INTO vorlage VALUES ($1,$2,$3) ON CONFLICT (projekt_id, id) DO UPDATE SET daten = excluded.daten', [id, vorlagenId(c.req.param('vorlage')), JSON.stringify(daten)]);
    return c.json({ ok: true });
  });
  return app;
}
