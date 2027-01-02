/** Schnittstelle unter /api: Anmeldung, Firma, Einladungen und Projekte. */
import { ABSCHNITTE, bestaetigtBleibt, istDabei, regelLuecken, regelnBereinigen, type Regeldaten } from '../src/rechnen/regelfelder';
import { staendeVergleichen } from '../src/rechnen/nachtrag';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { istPruefung, PROTOKOLLE } from '../src/modell/protokoll';
import { DatenFehler, geraeteVorlageLesen, projektLesen, vorlagenDateiLesen, vorlagenId } from '../src/modell/pruefen';
import { freigabeErstellen } from '../src/rechnen/freigabe';
import { regelSperre, regelnPruefen, type Regeln } from '../src/rechnen/regeln';
import { HEUTE, type Abfrage, type Datenbank, type Zeile } from './datenbank';
import { BELEGT, firmaDateien, LOESCHFRIST_TAGE, NUR_LESEN } from './firma';
import { codeStimmt, einrichtungsAdresse, ersatzcodesAnlegen, neuesGeheimnis, passenderZaehler, codeLesen, zweitfaktorAus } from './zweitfaktor';
import { ZIP_GRENZE, zipStrom } from '../src/rechnen/zip';
import type { Senden } from './post';
import type { SicherungsStand } from './sicherung';
import { allesRechnen, kanonisch, protokollPruefen } from '../src/rechnen/protokoll';
import { dokumentHtml } from '../src/rechnen/dokument';
import type { Projekt } from '../src/modell/typen';
import { randomUUID } from 'node:crypto';
import { anhaengen, archivBauen, kettePruefen } from './dokumente';
import { zeitstempelHolen } from './zeitstempel';
import { Bremse, gleich, neuerSchluessel, passwortHash, passwortStimmt, pruefsumme } from './geheimnis';

const KEKS = 'elektroplaner_sitzung', SITZUNG_TAGE = 30, EINLADUNG_TAGE = 7;
const ROLLEN = ['admin', 'meister', 'mitarbeiter'], SCHRITTE = ['import', 'rooms', 'openings', 'devices', 'cables', 'verteiler', 'check', 'unterlagen', 'protokolle'];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Fehler, dessen Text der Nutzer sehen darf */
class ApiFehler extends Error {
  constructor(readonly status: 400 | 401 | 402 | 403 | 404 | 409 | 413 | 423 | 429, text: string) { super(text); }
}
const nein = (status: ApiFehler['status'], text: string): never => { throw new ApiFehler(status, text); };

type Umgebung = { Variables: { ich: Zeile } };
type K = Context<Umgebung>;

export interface ApiOptionen {
  version: string;
  /** Schützt die Ersteinrichtung vor Fremden; steht im Protokoll des Servers */
  einrichtungscode: string;
  adresse: (c: Context) => string;
  /** Liest die Regeldatei; sie darf im Betrieb ausgetauscht werden */
  regeln: () => Regeln;
  /** Nur mit eingerichtetem E-Mail-Versand. `url` ist die feste Adresse der App: Der Host einer Anfrage ließe sich fälschen. */
  post?: { senden: Senden; url: string; registrierung: boolean };
  /** Höchstmenge an Plänen und Fotos je Firma in Megabyte; ohne Angabe unbegrenzt */
  speicherMb?: number;
  /** So viele Tage ist eine neue Firma frei, danach kann sie nur noch lesen. Ohne Angabe unbegrenzt. */
  probeTage?: number;
  /** Automatische Sicherung, falls eingerichtet */
  sicherung?: { stand(): Promise<SicherungsStand>; jetzt(): Promise<unknown> };
  /** Adresse eines Zeitstempeldienstes nach RFC 3161; bekommt nur Prüfsummen */
  zeitstempel?: string;
  /** Windows-Programm: ein Computer, kein Server für andere */
  lokal?: boolean;
  /** Impressum und Datenschutz des Betreibers */
  rechtliches?: { impressum?: string; datenschutz?: string };
}

export function apiErstellen(db: Datenbank, o: ApiOptionen) {
  const app = new Hono<Umgebung>(), jeKonto = new Bremse(10), jeAdresse = new Bremse(100);
  const STUNDE = 3_600_000, postJeKonto = new Bremse(3, STUNDE), postJeAdresse = new Bremse(10, STUNDE), postGesamt = new Bremse(200, STUNDE);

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
    return /^[^\s@<>"(),:;[\]\\]+@[^\s@<>"(),:;[\]\\]+$/.test(s) ? s : nein(400, 'Diese E-Mail-Adresse ist ungültig.');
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
  /** Meister prüfen ohne eigenen Eintrag. Fehlt ihre Qualifikation, steht im Dokument „Meister“. */
  const PRUEFER = "(n.pruefer OR n.rolle = 'meister') AS pruefer, CASE WHEN n.rolle = 'meister' AND n.qualifikation = '' THEN 'Meister' ELSE n.qualifikation END AS qualifikation";
  const angemeldet = async (c: Context) => {
    const t = getCookie(c, KEKS);
    if (!t) return undefined;
    return (await db.q(`SELECT n.id, n.name, n.email, n.rolle, n.betreiber, ${PRUEFER}, n.firma_id, f.name AS firma,
      n.zf_geheim IS NOT NULL AS zweitfaktor, f.frist_bis::text AS bis, f.probe, f.loeschen_am::text AS loeschen_am, ${NUR_LESEN} AS nur_lesen FROM sitzung s
      JOIN nutzer n ON n.id = s.nutzer_id JOIN firma f ON f.id = n.firma_id WHERE s.token_hash = $1 AND s.laeuft_ab > now() AND n.aktiv AND NOT f.gesperrt`, [pruefsumme(t)]))[0];
  };
  const nachAussen = (n: Zeile | undefined) => n && { id: n.id, name: n.name, email: n.email, rolle: n.rolle, betreiber: n.betreiber, firma: n.firma, pruefer: n.pruefer, qualifikation: n.qualifikation, zweitfaktor: n.zweitfaktor,
    ...(n.bis || n.loeschen_am ? { frist: { bis: n.bis, probe: n.probe, loeschenAm: n.loeschen_am, nurLesen: n.nur_lesen } } : {}) };
  const neuerNutzer = async (a: Abfrage, n: { firma: string; email: string; name: string; rolle: string; hash: string; betreiber?: boolean }) => {
    const r = await a.q('INSERT INTO nutzer (firma_id, email, name, rolle, passwort, betreiber) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (email) DO NOTHING RETURNING id',
      [n.firma, n.email, n.name, n.rolle, n.hash, !!n.betreiber]);
    return (r[0]?.id as string) ?? nein(409, 'Zu dieser E-Mail-Adresse gibt es bereits ein Konto.');
  };
  const leer = async (a: Abfrage) => !(await a.q('SELECT 1 FROM nutzer LIMIT 1')).length;

  const neueFirma = async (a: Abfrage, name: string) =>
    (await a.q(`INSERT INTO firma (name, frist_bis, probe) VALUES ($1, ${HEUTE} + $2::int, $2::int IS NOT NULL) RETURNING id`, [name, o.probeTage ?? null]))[0].id as string;

  /* Ohne Anmeldung */

  /** Für Überwachungsdienste: 200 heißt alles in Ordnung, 503 heißt nachsehen. Verrät nichts über Nutzer oder Daten. */
  app.get('/gesund', async (c) => {
    const datenbank = await Promise.race([db.q('SELECT 1').then(() => true, () => false), new Promise<false>((ok) => setTimeout(ok, 5000, false).unref())]);
    const sicherung = !o.sicherung ? 'aus' : datenbank ? (await o.sicherung.stand()).lage : 'unbekannt', ok = datenbank && sicherung !== 'fehlt';
    return c.json({ ok, datenbank, sicherung }, ok ? 200 : 503);
  });

  app.get('/status', async (c) => c.json({ server: true, version: o.version, einrichten: await leer(db), registrierung: !!o.post?.registrierung, post: !!o.post, lokal: !!o.lokal, rechtliches: o.rechtliches ?? {}, nutzer: nachAussen(await angemeldet(c)) ?? null }));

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

  const CODE_FALSCH = 'Der Code stimmt nicht oder wurde schon benutzt. Bitte den nächsten aus der App eingeben.';
  app.post('/anmelden', async (c) => {
    const b = await koerper(c), ip = o.adresse(c), mail = String(b.email ?? '').trim().toLowerCase().slice(0, 200);
    if (jeKonto.gesperrt(mail) || jeAdresse.gesperrt(ip)) nein(429, 'Zu viele Versuche. Bitte in 15 Minuten noch einmal.');
    const n = (await db.q('SELECT n.id, n.passwort, n.zf_geheim, n.aktiv AND NOT f.gesperrt AS aktiv FROM nutzer n JOIN firma f ON f.id = n.firma_id WHERE n.email = $1', [mail]))[0];
    if (!(await passwortStimmt(String(b.passwort ?? '').slice(0, 200), n?.passwort)) || !n?.aktiv) {
      jeKonto.fehlversuch(mail);
      jeAdresse.fehlversuch(ip);
      return nein(401, 'E-Mail-Adresse oder Passwort stimmt nicht.');
    }
    if (n.zf_geheim) {
      if (!codeLesen(b.code)) return c.json({ zweitfaktor: true });
      if (!(await codeStimmt(db, n.id, n.zf_geheim, b.code))) { jeKonto.fehlversuch(mail); jeAdresse.fehlversuch(ip); return nein(401, CODE_FALSCH); }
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
    (await a.q(`SELECT e.*, f.name AS firma, coalesce(n.email, e.email) AS konto, n.zf_geheim FROM einladung e LEFT JOIN firma f ON f.id = e.firma_id LEFT JOIN nutzer n ON n.id = e.nutzer_id
      WHERE e.token_hash = $1 AND e.laeuft_ab > now()${sperren ? ' FOR UPDATE OF e' : ''}`, [pruefsumme(String(token ?? ''))]))[0]
    ?? nein(404, 'Dieser Link ist abgelaufen oder wurde schon benutzt.');

  app.post('/einladung/pruefen', async (c) => {
    const e = await einladung(db, (await koerper(c)).token);
    return c.json({ art: e.art, firma: e.firma, rolle: e.rolle, email: e.konto, zweitfaktor: !!e.zf_geheim });
  });
  app.post('/einladung/annehmen', async (c) => {
    const b = await koerper(c), hash = await passwortHash(passwort(b.passwort)), ip = o.adresse(c);
    if (jeAdresse.gesperrt(ip)) nein(429, 'Zu viele Versuche. Bitte in 15 Minuten noch einmal.');
    await db.tx(async (a) => {
      const e = await einladung(a, b.token, true);
      let id: string;
      if (e.art === 'passwort') {
        id = e.nutzer_id;
        // Der Link aus einer E-Mail allein darf den zweiten Faktor nicht umgehen
        if (e.zf_geheim) {
          if (jeKonto.gesperrt('zf:' + id)) nein(429, 'Zu viele Versuche. Bitte in 15 Minuten noch einmal.');
          if (!(await codeStimmt(a, id, e.zf_geheim, b.code))) { jeKonto.fehlversuch('zf:' + id); jeAdresse.fehlversuch(ip); nein(403, CODE_FALSCH); }
        }
        await a.q('UPDATE nutzer SET passwort = $2 WHERE id = $1', [id, hash]);
        await a.q('DELETE FROM sitzung WHERE nutzer_id = $1', [id]);
        await a.q("DELETE FROM einladung WHERE nutzer_id = $1 AND art = 'passwort'", [id]);
      } else {
        const name = text(b.name, 'Name'), mail = e.email ?? email(b.email);
        const firma = e.art === 'firma' ? await neueFirma(a, text(b.firma, 'Firma')) : e.firma_id;
        id = await neuerNutzer(a, { firma, email: mail, name, rolle: e.art === 'firma' ? 'admin' : e.rolle, hash });
        await a.q('DELETE FROM einladung WHERE id = $1', [e.id]);
      }
      await sitzungStarten(c, a, id);
    });
    return c.json({ ok: true });
  });

  /* Selbst registrieren und Passwort vergessen */

  /** Die Antwort ist immer gleich und kommt sofort, damit niemand herausfindet, zu welchen Adressen es ein Konto gibt. */
  const perPost = async (c: Context, f: (post: NonNullable<ApiOptionen['post']>, mail: string) => Promise<void>) => {
    const post = o.post ?? nein(404, 'Dieser Server verschickt keine E-Mails.'), mail = email((await koerper(c)).email), ip = o.adresse(c);
    if (postJeKonto.gesperrt(mail) || postJeAdresse.gesperrt(ip) || postGesamt.gesperrt('')) nein(429, 'Zu viele Anfragen. Bitte versuchen Sie es in einer Stunde noch einmal.');
    postJeKonto.fehlversuch(mail);
    postJeAdresse.fehlversuch(ip);
    postGesamt.fehlversuch('');
    void f(post, mail).catch((e: Error) => console.error('E-Mail nicht verschickt:', e.message));
    return c.json({ ok: true });
  };
  const postLink = async (e: { art: 'firma' | 'passwort'; email?: string; nutzer?: string }, url: string, stunden: number) => {
    const token = neuerSchluessel();
    await db.q('DELETE FROM einladung WHERE laeuft_ab < now()');
    await db.q("INSERT INTO einladung (token_hash, art, email, nutzer_id, laeuft_ab) VALUES ($1, $2, $3, $4, now() + $5 * interval '1 hour')", [pruefsumme(token), e.art, e.email ?? null, e.nutzer ?? null, stunden]);
    return `${url}/#einladung=${token}`;
  };
  const konto = async (mail: string) => (await db.q('SELECT n.id, n.aktiv AND NOT f.gesperrt AS aktiv FROM nutzer n JOIN firma f ON f.id = n.firma_id WHERE n.email = $1', [mail]))[0];
  const IGNORIEREN = 'Wenn Sie das nicht angefordert haben, können Sie diese E-Mail ignorieren.';

  app.post('/registrieren', (c) => {
    if (!o.post?.registrierung) nein(403, 'Auf diesem Server gibt es Konten nur auf Einladung.');
    return perPost(c, async ({ senden, url }, mail) => {
      if (await konto(mail)) {
        await senden(mail, 'Sie haben schon ein Konto', `Guten Tag,\n\nfür diese E-Mail-Adresse gibt es beim Elektroplaner bereits ein Konto. Hier melden Sie sich an:\n\n${url}/\n\nFalls Sie Ihr Passwort nicht mehr wissen, wählen Sie dort „Passwort vergessen“.\n\n${IGNORIEREN}\n`);
      } else {
        await senden(mail, 'Bitte bestätigen Sie Ihre E-Mail-Adresse', `Guten Tag,\n\nmit diesem Link bestätigen Sie Ihre E-Mail-Adresse und legen Ihr Konto beim Elektroplaner an:\n\n${await postLink({ art: 'firma', email: mail }, url, 24)}\n\nDer Link gilt 24 Stunden und nur einmal. ${IGNORIEREN}\n`);
      }
    });
  });
  app.post('/passwort-vergessen', (c) => perPost(c, async ({ senden, url }, mail) => {
    const n = await konto(mail);
    if (n?.aktiv) await senden(mail, 'Neues Passwort festlegen', `Guten Tag,\n\nmit diesem Link legen Sie ein neues Passwort für den Elektroplaner fest:\n\n${await postLink({ art: 'passwort', nutzer: n.id }, url, 1)}\n\nDer Link gilt eine Stunde und nur einmal. ${IGNORIEREN}\n`);
  }));

  const UNGUELTIG = 'Dieser Link ist nicht mehr gültig. Bitte fragen Sie Ihren Elektrobetrieb.';
  /** Antwort des Kunden und Unterschiede zur letzten Version mit Zustimmung, sonst zur vorigen */
  const nachtrag = async (projekt: string, v: Record<string, any>) => {
    if (v.anfrage == null) return {};
    const alt = (await db.q('SELECT v.nr, v.kunde FROM version v LEFT JOIN zustimmung z USING (projekt_id, nr) WHERE v.projekt_id = $1 AND v.nr < $2 ORDER BY coalesce(z.ja, false) DESC, v.nr DESC LIMIT 1', [projekt, v.nr]))[0];
    return {
      antwort: (await db.q('SELECT ja, name, bemerkung, zeit FROM zustimmung WHERE projekt_id = $1 AND nr = $2', [projekt, v.nr]))[0] ?? null,
      seit: alt?.nr ?? null, aenderungen: alt ? staendeVergleichen(alt.kunde, v.stand) : [],
    };
  };

  /** Kundenansicht: immer die zuletzt freigegebene Version, nur der dafür gespeicherte Stand */
  app.post('/kunde', async (c) => {
    const token = String((await koerper(c)).token ?? '').slice(0, 100);
    const { projekt_id, ...v } = (await db.q(`SELECT v.projekt_id, v.nr, v.erstellt, v.anfrage, v.kunde AS stand, f.name AS firma, f.telefon, f.email FROM kundenlink l
      JOIN projekt p ON p.id = l.projekt_id JOIN firma f ON f.id = p.firma_id JOIN version v ON v.projekt_id = p.id
      WHERE l.token = $1 AND NOT f.gesperrt ORDER BY v.nr DESC LIMIT 1`, [token]))[0] ?? nein(404, UNGUELTIG);
    return c.json({ rechtliches: o.rechtliches ?? {}, ...v, ...(await nachtrag(projekt_id, v)) });
  });
  /** Der Kunde stimmt der Version zu, die er gerade sieht, oder lehnt sie ab. Das geht je Version einmal. */
  app.post('/kunde/zustimmung', async (c) => {
    const b = await koerper(c), kurz = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : ''), name = kurz(b.name, 100), bemerkung = kurz(b.bemerkung, 1000);
    if (typeof b.ja !== 'boolean') nein(400, 'Bitte zustimmen oder ablehnen.');
    if (name.length < 2) nein(400, 'Bitte geben Sie Ihren Namen an.');
    const antwort = await db.tx(async (a) => {
      // Die Sperre verhindert, dass gleichzeitig eine neue Version freigegeben wird
      const p = (await a.q('SELECT p.id, p.besitzer_id FROM kundenlink l JOIN projekt p ON p.id = l.projekt_id JOIN firma f ON f.id = p.firma_id WHERE l.token = $1 AND NOT f.gesperrt FOR UPDATE OF p', [kurz(b.token, 100)]))[0] ?? nein(404, UNGUELTIG);
      const v = (await a.q('SELECT nr, anfrage FROM version WHERE projekt_id = $1 ORDER BY nr DESC LIMIT 1', [p.id]))[0];
      if (v?.nr !== b.nr) nein(409, 'Es gibt inzwischen eine neuere Version. Bitte laden Sie die Seite neu.');
      if (v.anfrage == null) nein(409, 'Für diese Version ist keine Zustimmung nötig.');
      const r = (await a.q('INSERT INTO zustimmung (projekt_id, nr, ja, name, bemerkung) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING RETURNING ja, name, bemerkung, zeit', [p.id, v.nr, b.ja, name, bemerkung]))[0]
        ?? nein(409, 'Zu dieser Version gibt es schon eine Antwort. Bitte laden Sie die Seite neu.');
      return { r, besitzer: p.besitzer_id };
    });
    // Höchstens eine Nachricht je Version. Name und Bemerkung des Kunden bleiben auf dem Server.
    if (o.post) {
      const { senden, url } = o.post;
      void (async () => {
        const n = (await db.q('SELECT email FROM nutzer WHERE id = $1 AND aktiv', [antwort.besitzer]))[0];
        if (n) await senden(n.email, 'Ein Kunde hat geantwortet', `Guten Tag,\n\nzu Version ${b.nr} eines Ihrer Projekte gibt es eine Antwort: ${b.ja ? 'zugestimmt' : 'abgelehnt'}. Einzelheiten stehen im Projekt unter „Versionen“:\n\n${url}/\n`);
      })().catch((e: Error) => console.error('E-Mail nicht verschickt:', e.message));
    }
    return c.json(antwort.r);
  });

  /** Prüfseite: Wer ein Dokument in der Hand hat, kann dessen Prüfsumme vergleichen */
  app.post('/beleg', async (c) => {
    const summe = String((await koerper(c)).summe ?? ''), ip = o.adresse(c);
    if (jeAdresse.gesperrt(ip)) nein(429, 'Zu viele Versuche. Bitte in 15 Minuten noch einmal.');
    const d = /^[0-9a-f]{64}$/.test(summe) && (await db.q('SELECT d.nr, d.art, d.erstellt, d.inhalt, d.summe, f.name AS firma, (SELECT e.nr FROM dokument e WHERE e.ersetzt = d.id) AS ersetzt_durch FROM dokument d JOIN firma f ON f.id = d.firma_id WHERE d.summe = $1', [summe]))[0];
    if (!d) { jeAdresse.fehlversuch(ip); return nein(404, 'Zu dieser Prüfsumme gibt es auf diesem Server kein Dokument.'); }
    return c.json({ nr: d.nr, art: d.art, erstellt: d.erstellt, firma: d.firma, ersetzt_durch: d.ersetzt_durch, stand: d.inhalt == null ? 'geloescht' : pruefsumme(d.inhalt) === summe ? 'echt' : 'veraendert' });
  });

  /* Ab hier nur mit Anmeldung */

  /** Was auch ohne laufenden Zeitraum geht: eigenes Konto, Zugänge sperren, Dokumente ausgeben, Kundenlink abschalten, Firma löschen */
  const TROTZDEM = /^(POST \/ich\/.+|PATCH \/nutzer\/[^/]+|POST \/nutzer\/[^/]+\/passwortlink|DELETE \/einladungen\/[^/]+|POST \/projekte\/[^/]+\/sperre|DELETE \/projekte\/[^/]+\/link|POST \/dokumente\/[^/]+\/ausgabe|(POST|DELETE) \/firma\/loeschen)$/;

  app.use(async (c, weiter) => {
    const ich = (await angemeldet(c)) ?? nein(401, 'Bitte neu anmelden.');
    c.set('ich', ich);
    if (ich.nur_lesen && !['GET', 'HEAD'].includes(c.req.method) && !TROTZDEM.test(`${c.req.method} ${c.req.path.replace(/^\/api/, '')}`)) {
      nein(402, ich.loeschen_am ? 'Die Firma wird gelöscht. Ansehen und Mitnehmen geht noch, Ändern nicht mehr.' : 'Der Nutzungszeitraum Ihrer Firma ist abgelaufen. Ansehen und Mitnehmen geht weiter, Ändern erst nach der Verlängerung.');
    }
    await weiter();
  });

  /* Grenzwerte */

  /** Letzte freigegebene Fassung der Firma, sonst die Regeldatei des Servers */
  const fassungVon = async (a: Abfrage, firma: string) => (await a.q('SELECT nr, daten FROM regelfassung WHERE firma_id = $1 ORDER BY nr DESC LIMIT 1', [firma]))[0];
  const regelnVon = async (a: Abfrage, firma: string): Promise<Regeln> => { const f = await fassungVon(a, firma); return f?.daten ? regelnPruefen(f.daten) : o.regeln(); };
  const darfRegeln = (c: K) => { if (c.var.ich.rolle === 'mitarbeiter' && !c.var.ich.pruefer) nein(403, 'Grenzwerte tragen nur Meister, Admins und Prüfer ein.'); return c.var.ich; };
  const nurPruefer = (c: K) => { if (!c.var.ich.pruefer) nein(403, 'Grenzwerte freigeben dürfen nur Meister und Personen, die ein Admin als Prüfer eingetragen hat.'); return c.var.ich; };
  const VERALTET = 'Der Entwurf wurde inzwischen an anderer Stelle geändert. Bitte neu laden.';

  app.get('/regeln', async (c) => { const f = await fassungVon(db, c.var.ich.firma_id); return c.json({ daten: f?.daten ?? null }); });
  app.get('/regeln/entwurf', async (c) => {
    const ich = darfRegeln(c), f = await fassungVon(db, ich.firma_id), e = (await db.q('SELECT daten, geprueft, version, geaendert, wer FROM regelentwurf WHERE firma_id = $1', [ich.firma_id]))[0];
    const start = regelnBereinigen(f?.daten ?? o.regeln());
    // Die Herkunft der Platzhalter soll niemand versehentlich übernehmen
    if (!f?.daten && o.regeln().platzhalter) start.quelle = '';
    return c.json({
      ...(e ?? { daten: start, geprueft: f?.daten ? ABSCHNITTE.filter((a) => istDabei(start, a)).map((a) => a.k) : [], version: 0, geaendert: null, wer: null }),
      pruefer: !!ich.pruefer, gilt: f?.daten ? f.nr : null, datei: o.regeln(),
      fassungen: await db.q('SELECT nr, wer, zeit, daten IS NULL AS zurueckgezogen FROM regelfassung WHERE firma_id = $1 ORDER BY nr DESC', [ich.firma_id]),
    });
  });
  app.get('/regeln/fassungen/:nr', async (c) => {
    const ich = darfRegeln(c), nr = Number(c.req.param('nr'));
    return c.json((Number.isInteger(nr) && nr > 0 && nr < 1e9 && (await db.q('SELECT daten FROM regelfassung WHERE firma_id = $1 AND nr = $2 AND daten IS NOT NULL', [ich.firma_id, nr]))[0]) || nein(404, 'Diese Fassung gibt es nicht.'));
  });
  app.put('/regeln/entwurf', async (c) => {
    const ich = darfRegeln(c), b = await koerper(c), daten = regelnBereinigen(b.daten), will = Array.isArray(b.geprueft) ? b.geprueft.filter((k): k is string => typeof k === 'string') : [];
    return c.json(await db.tx(async (a) => {
      await a.q('SELECT 1 FROM firma WHERE id = $1 FOR UPDATE', [ich.firma_id]);
      const e = (await a.q('SELECT daten, geprueft, version FROM regelentwurf WHERE firma_id = $1', [ich.firma_id]))[0], f = e ? undefined : await fassungVon(a, ich.firma_id);
      if ((e?.version ?? 0) !== b.version) nein(409, VERALTET);
      const alt: Regeldaten | undefined = e?.daten ?? f?.daten;
      // Wer nicht prüfen darf, kann Bestätigungen nur verlieren, nie setzen
      const blieb = alt ? bestaetigtBleibt(alt, daten, e?.geprueft ?? ABSCHNITTE.map((x) => x.k)) : [];
      const geprueft = ABSCHNITTE.map((x) => x.k).filter((k) => will.includes(k) && (ich.pruefer || blieb.includes(k)) && istDabei(daten, ABSCHNITTE.find((x) => x.k === k)!));
      return (await a.q(`INSERT INTO regelentwurf (firma_id, daten, geprueft, wer) VALUES ($1, $2, $3, $4)
        ON CONFLICT (firma_id) DO UPDATE SET daten = excluded.daten, geprueft = excluded.geprueft, wer = excluded.wer, version = regelentwurf.version + 1, geaendert = now() RETURNING version, geprueft`, [ich.firma_id, JSON.stringify(daten), JSON.stringify(geprueft), ich.name]))[0];
    }));
  });
  app.delete('/regeln/entwurf', async (c) => { const ich = darfRegeln(c); await db.q('DELETE FROM regelentwurf WHERE firma_id = $1', [ich.firma_id]); return c.json({ ok: true }); });
  /** Name und Datum setzt der Server, nicht der Browser */
  app.post('/regeln/freigeben', async (c) => {
    const ich = nurPruefer(c), b = await koerper(c);
    return c.json(await db.tx(async (a) => {
      await a.q('SELECT 1 FROM firma WHERE id = $1 FOR UPDATE', [ich.firma_id]);
      const e = (await a.q('SELECT daten, geprueft, version FROM regelentwurf WHERE firma_id = $1', [ich.firma_id]))[0] ?? nein(409, 'Es gibt keinen Entwurf.');
      if (e.version !== b.version) nein(409, VERALTET);
      const fehlt = regelLuecken(e.daten, e.geprueft);
      if (fehlt.length) nein(409, `Noch offen: ${fehlt.slice(0, 5).join('. ')}`);
      const heute = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date()), daten = regelnPruefen({ ...e.daten, platzhalter: false, stand: heute, freigabe: { name: `${ich.name}, ${ich.qualifikation}`, datum: heute } });
      const r = (await a.q('INSERT INTO regelfassung (firma_id, nr, daten, wer) SELECT $1, coalesce(max(nr), 0) + 1, $2, $3 FROM regelfassung WHERE firma_id = $1 RETURNING nr', [ich.firma_id, JSON.stringify(daten), ich.name]))[0];
      await a.q('DELETE FROM regelentwurf WHERE firma_id = $1', [ich.firma_id]);
      return r;
    }));
  });
  app.post('/regeln/zurueckziehen', async (c) => {
    const ich = c.var.ich;
    if (!ich.pruefer && ich.rolle !== 'admin') nein(403, 'Zurückziehen dürfen nur Meister, Prüfer und Admins.');
    return c.json(await db.tx(async (a) => {
      await a.q('SELECT 1 FROM firma WHERE id = $1 FOR UPDATE', [ich.firma_id]);
      if (!(await fassungVon(a, ich.firma_id))?.daten) nein(409, 'Es gilt keine eigene Fassung.');
      return (await a.q('INSERT INTO regelfassung (firma_id, nr, daten, wer) SELECT $1, max(nr) + 1, NULL, $2 FROM regelfassung WHERE firma_id = $1 RETURNING nr', [ich.firma_id, ich.name]))[0];
    }));
  });

  const nurAdmin = (c: K) => { if (c.var.ich.rolle !== 'admin') nein(403, 'Das dürfen nur Admins.'); return c.var.ich; };

  /** Fragt vor heiklen Änderungen noch einmal nach dem Passwort, falls jemand ein offenes Gerät benutzt */
  const nochmal = async (ich: Zeile, v: unknown, meldung = 'Das Passwort stimmt nicht.') => {
    const schluessel = 'pw:' + ich.id;
    if (jeKonto.gesperrt(schluessel)) nein(429, 'Zu viele Versuche. Bitte in 15 Minuten noch einmal.');
    if (!(await passwortStimmt(String(v ?? '').slice(0, 200), (await db.q('SELECT passwort FROM nutzer WHERE id = $1', [ich.id]))[0].passwort))) { jeKonto.fehlversuch(schluessel); nein(403, meldung); }
  };
  app.post('/ich/passwort', async (c) => {
    const b = await koerper(c), ich = c.var.ich;
    await nochmal(ich, b.alt, 'Das bisherige Passwort stimmt nicht.');
    const hash = await passwortHash(passwort(b.neu));
    await db.tx(async (a) => {
      await a.q('UPDATE nutzer SET passwort = $2 WHERE id = $1', [ich.id, hash]);
      await a.q('DELETE FROM sitzung WHERE nutzer_id = $1', [ich.id]);
      await sitzungStarten(c, a, ich.id);
    });
    return c.json({ ok: true });
  });

  /* Zweiter Faktor: erst Geheimnis holen, dann mit einem Code bestätigen */

  app.post('/ich/zweitfaktor', async (c) => {
    const ich = c.var.ich;
    await nochmal(ich, (await koerper(c)).passwort);
    if (ich.zweitfaktor) nein(409, 'Der zweite Faktor ist schon eingeschaltet.');
    const geheimnis = neuesGeheimnis();
    await db.q('UPDATE nutzer SET zf_neu = $2 WHERE id = $1', [ich.id, geheimnis]);
    return c.json({ geheimnis, adresse: einrichtungsAdresse(geheimnis, ich.email) });
  });
  app.post('/ich/zweitfaktor/ein', async (c) => {
    const ich = c.var.ich, code = codeLesen((await koerper(c)).code);
    return c.json(await db.tx(async (a) => {
      const neu = (await a.q('SELECT zf_neu FROM nutzer WHERE id = $1 AND zf_geheim IS NULL FOR UPDATE', [ich.id]))[0]?.zf_neu ?? nein(409, 'Bitte die Einrichtung noch einmal beginnen.'), n = passenderZaehler(neu, code);
      if (n === undefined) nein(400, 'Der Code stimmt nicht. Geht die Uhr Ihres Handys richtig?');
      await a.q('UPDATE nutzer SET zf_geheim = zf_neu, zf_neu = NULL, zf_zaehler = $2 WHERE id = $1', [ich.id, n]);
      await a.q('DELETE FROM sitzung WHERE nutzer_id = $1', [ich.id]);
      await sitzungStarten(c, a, ich.id);
      return { ersatzcodes: await ersatzcodesAnlegen(a, ich.id) };
    }));
  });
  /** Braucht Passwort und Code, damit ein offenes Gerät allein nicht genügt */
  app.post('/ich/zweitfaktor/aus', async (c) => {
    const ich = c.var.ich, b = await koerper(c);
    await nochmal(ich, b.passwort);
    const g = (await db.q('SELECT zf_geheim FROM nutzer WHERE id = $1', [ich.id]))[0].zf_geheim;
    if (g && !(await codeStimmt(db, ich.id, g, b.code))) { jeKonto.fehlversuch('pw:' + ich.id); nein(403, CODE_FALSCH); }
    await db.tx((a) => zweitfaktorAus(a, ich.id));
    return c.json({ ok: true });
  });

  /* Firma */

  app.get('/firma', async (c) => {
    const ich = nurAdmin(c);
    return c.json({
      kontakt: (await db.q('SELECT telefon, email, fristen FROM firma WHERE id = $1', [ich.firma_id]))[0],
      nutzer: await db.q('SELECT id, name, email, rolle, aktiv, pruefer, qualifikation, zf_geheim IS NOT NULL AS zweitfaktor FROM nutzer WHERE firma_id = $1 ORDER BY aktiv DESC, lower(name)', [ich.firma_id]),
      stand: { ...(await firmaStand(ich.firma_id)), betreiber: ich.betreiber },
      einladungen: await db.q(`SELECT id, art, rolle, laeuft_ab FROM einladung WHERE laeuft_ab > now() AND ((art = 'mitarbeit' AND firma_id = $1) OR (art = 'firma' AND erstellt_von = $2)) ORDER BY laeuft_ab`, [ich.firma_id, ich.id]),
    });
  });
  /** Kontakt für die Kundenansicht, beides freiwillig */
  app.put('/firma', async (c) => {
    const ich = nurAdmin(c), b = await koerper(c), leerOder = (v: unknown, f: () => string) => (typeof v === 'string' && !v.trim() ? '' : f());
    await db.q('UPDATE firma SET telefon = $2, email = $3 WHERE id = $1', [ich.firma_id, leerOder(b.telefon, () => text(b.telefon, 'Telefon', 40)), leerOder(b.email, () => email(b.email))]);
    return c.json({ ok: true });
  });

  /** Belegter Platz, Zeitraum und ob sich die Firma schon löschen lässt */
  const firmaStand = async (id: string) => {
    const f = (await db.q(`SELECT f.name, f.frist_bis::text AS bis, f.probe, coalesce(f.speicher_mb, $2) AS "speicherMb", ${BELEGT} AS belegt, f.loeschen_am::text AS "loeschenAm", f.loeschen_von AS "loeschenVon",
      EXISTS (SELECT 1 FROM dokument d WHERE d.firma_id = f.id AND (f.mitgenommen IS NULL OR d.erstellt::timestamptz > f.mitgenommen)) AS "erstMitnehmen" FROM firma f WHERE f.id = $1`, [id, o.speicherMb ?? null]))[0];
    return { ...f, fristTage: LOESCHFRIST_TAGE } as Zeile;
  };
  const packen = new Map<string, number>();
  /** Alle Daten der Firma. Das Archiv entsteht beim Herunterladen, auf dem Server liegt davon nichts. */
  app.get('/firma/daten.zip', async (c) => {
    const ich = nurAdmin(c), jetzt = Date.now();
    for (const [f, t] of packen) if (jetzt - t > 1_800_000) packen.delete(f);
    if (packen.has(ich.firma_id)) nein(429, 'Ihre Daten werden gerade schon zusammengestellt. Bitte warten Sie, bis der Download fertig ist.');
    if (packen.size >= 3) nein(429, 'Gerade laden mehrere Firmen ihre Daten herunter. Bitte in einigen Minuten noch einmal.');
    if ((await firmaStand(ich.firma_id)).belegt > ZIP_GRENZE * 0.9) nein(413, 'Ihre Daten sind zu groß für eine einzelne Datei. Bitte wenden Sie sich an den Betreiber.');
    packen.set(ich.firma_id, jetzt);
    const start = new Date(jetzt).toISOString();
    const teile = (async function* () {
      try {
        const d = (await db.q('SELECT id, summe FROM dokument WHERE firma_id = $1 ORDER BY nr DESC LIMIT 1', [ich.firma_id]))[0];
        if (d) await db.tx((a) => anhaengen(a, ich.firma_id, ich.name, 'archiv', d.id, d.summe));
        yield* zipStrom(firmaDateien(db, ich.firma_id, o.version));
        await db.q('UPDATE firma SET mitgenommen = $2 WHERE id = $1', [ich.firma_id, start]);
      } catch (e) { console.error(e); throw e; } finally { packen.delete(ich.firma_id); }
    })();
    const strom = new ReadableStream<Uint8Array>({
      async pull(s) { const t = await teile.next(); if (t.done) s.close(); else s.enqueue(t.value); },
      async cancel() { packen.delete(ich.firma_id); await teile.return(undefined); },
    });
    return c.body(strom, 200, { 'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="elektroplaner-firma.zip"' });
  });
  /** Startet die Wartezeit. Passwort und Firmenname verhindern ein Versehen. */
  app.post('/firma/loeschen', async (c) => {
    const ich = nurAdmin(c), b = await koerper(c), s = await firmaStand(ich.firma_id);
    await nochmal(ich, b.passwort);
    if (ich.betreiber) nein(409, 'Die Firma des Betreibers lässt sich nicht löschen, der Server wäre sonst ohne Verwaltung.');
    if (String(b.name ?? '').trim() !== s.name) nein(400, 'Der Name der Firma stimmt nicht überein.');
    if (s.erstMitnehmen) nein(409, 'Es gibt abgeschlossene Dokumente, die Sie noch nicht mitgenommen haben. Laden Sie bitte zuerst alle Daten herunter.');
    await loeschenSetzen(ich.firma_id, 'firma');
    return c.json({ ok: true });
  });
  app.delete('/firma/loeschen', async (c) => {
    const ich = nurAdmin(c), r = await db.q("UPDATE firma SET loeschen_am = NULL, loeschen_von = NULL WHERE id = $1 AND loeschen_von = 'firma' RETURNING 1", [ich.firma_id]);
    return r.length ? c.json({ ok: true }) : nein(409, 'Das Löschen hat der Betreiber veranlasst. Bitte wenden Sie sich an ihn.');
  });
  /** Alle Admins der Firma erfahren davon, damit es niemand allein und unbemerkt tut */
  const loeschenSetzen = async (id: string, von: 'firma' | 'betreiber') => {
    const f = (await db.q(`UPDATE firma SET loeschen_am = ${HEUTE} + $2::int, loeschen_von = $3 WHERE id = $1 AND loeschen_am IS NULL RETURNING name, loeschen_am::text AS am`, [id, LOESCHFRIST_TAGE, von]))[0] ?? nein(409, 'Das Löschen ist schon beauftragt.');
    if (!o.post) return;
    const { senden, url } = o.post, am = f.am.split('-').reverse().join('.');
    for (const n of await db.q("SELECT email FROM nutzer WHERE firma_id = $1 AND rolle = 'admin' AND aktiv", [id])) {
      void senden(n.email, 'Ihre Firma wird gelöscht', `Guten Tag,\n\nalle Daten der Firma „${f.name}“ im Elektroplaner werden am ${am} endgültig gelöscht, auch abgeschlossene Dokumente. Veranlasst hat das ${von === 'firma' ? 'ein Admin Ihrer Firma. Bis dahin lässt es sich unter „Nutzer verwalten“ zurücknehmen.' : 'der Betreiber des Servers.'}\n\nBitte laden Sie vorher alle Daten herunter, die Sie aufbewahren müssen:\n\n${url}/\n`).catch((e: Error) => console.error('E-Mail nicht verschickt:', e.message));
    }
  };
  /** Aufbewahrung in Jahren je Dokumentart. Gilt für Dokumente, die danach abgeschlossen werden. */
  app.put('/firma/fristen', async (c) => {
    const ich = nurAdmin(c), b = await koerper(c), fristen: Record<string, number> = {};
    for (const k of Object.keys(PROTOKOLLE)) {
      if (b[k] == null || b[k] === '') continue;
      const n = Number(b[k]);
      fristen[k] = Number.isInteger(n) && n >= 1 && n <= 100 ? n : nein(400, 'Fristen sind ganze Jahre von 1 bis 100.');
    }
    await db.q('UPDATE firma SET fristen = $2 WHERE id = $1', [ich.firma_id, JSON.stringify(fristen)]);
    return c.json({ ok: true });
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
      const n = (await a.q('SELECT rolle, aktiv, pruefer, qualifikation FROM nutzer WHERE id = $1 AND firma_id = $2', [id, ich.firma_id]))[0] ?? nein(404, 'Nicht gefunden.');
      const neu = { rolle: b.rolle === undefined ? n.rolle : rolle(b.rolle), aktiv: b.aktiv === undefined ? n.aktiv : b.aktiv === true, pruefer: b.pruefer === undefined ? n.pruefer : b.pruefer === true, quali: typeof b.qualifikation === 'string' ? b.qualifikation.trim().slice(0, 120) : n.qualifikation };
      if (b.zweitfaktorAus === true) {
        if (id === ich.id) nein(409, 'Den eigenen zweiten Faktor schalten Sie unter „Konto“ aus.');
        await zweitfaktorAus(a, id);
      }
      if (neu.pruefer && !neu.quali) nein(400, 'Bitte die Qualifikation der prüfenden Person eintragen.');
      await a.q('UPDATE nutzer SET rolle = $2, aktiv = $3, pruefer = $4, qualifikation = $5 WHERE id = $1', [id, neu.rolle, neu.aktiv, neu.pruefer, neu.quali]);
      if (!(await a.q("SELECT 1 FROM nutzer WHERE firma_id = $1 AND rolle = 'admin' AND aktiv LIMIT 1", [ich.firma_id])).length) nein(409, 'Die Firma braucht mindestens einen aktiven Admin.');
      if (!neu.aktiv) {
        await a.q('DELETE FROM sitzung WHERE nutzer_id = $1', [id]);
        await a.q('DELETE FROM einladung WHERE nutzer_id = $1 OR erstellt_von = $1', [id]);
        await a.q('DELETE FROM sperre WHERE nutzer_id = $1', [id]);
      }
    });
    return c.json({ ok: true });
  });
  app.post('/nutzer/:id/passwortlink', async (c) => {
    const ich = nurAdmin(c), id = kennung(c);
    if (!(await db.q('SELECT 1 FROM nutzer WHERE id = $1 AND firma_id = $2 AND aktiv', [id, ich.firma_id])).length) nein(404, 'Nicht gefunden.');
    return c.json(await einladen(ich, { art: 'passwort', nutzer: id }));
  });

  /* Betreiber: Überblick über alle Firmen, ohne Einblick in deren Projekte */

  const nurBetreiber = (c: K) => { if (!c.var.ich.betreiber) nein(403, 'Das darf nur der Betreiber des Servers.'); return c.var.ich; };
  app.get('/firmen', async (c) => {
    const ich = nurBetreiber(c);
    return c.json(await db.q(`SELECT f.id, f.name, f.erstellt, f.gesperrt, f.id = $1 AS eigene, f.frist_bis::text AS bis, f.probe, f.speicher_mb AS "speicherMb", ${BELEGT} AS belegt, f.loeschen_am::text AS "loeschenAm", f.loeschen_von AS "loeschenVon", ${NUR_LESEN} AS "nurLesen",
      (SELECT count(*)::int FROM nutzer n WHERE n.firma_id = f.id) AS nutzer, (SELECT count(*)::int FROM projekt p WHERE p.firma_id = f.id) AS projekte,
      (SELECT n.email FROM nutzer n WHERE n.firma_id = f.id AND n.rolle = 'admin' AND n.aktiv ORDER BY n.erstellt LIMIT 1) AS kontakt
      FROM firma f ORDER BY f.erstellt DESC`, [ich.firma_id]));
  });
  app.patch('/firmen/:id', async (c) => {
    const ich = nurBetreiber(c), id = kennung(c), b = await koerper(c);
    if (id === ich.firma_id) nein(409, 'Die eigene Firma lässt sich nicht sperren oder befristen.');
    const f = (await db.q('SELECT gesperrt, frist_bis::text AS bis, probe, speicher_mb FROM firma WHERE id = $1', [id]))[0] ?? nein(404, 'Nicht gefunden.');
    const tag = (v: unknown) => (v == null || v === '' ? null : typeof v === 'string' && /^20\d\d-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v) ? v : nein(400, 'Dieses Datum ist ungültig.'));
    const mb = (v: unknown) => (v == null || v === '' ? null : Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 1e6 ? Number(v) : nein(400, 'Der Speicher ist eine ganze Zahl ab 1 in MB.'));
    const bis = b.bis === undefined ? f.bis : tag(b.bis);
    await db.q('UPDATE firma SET gesperrt = $2, frist_bis = $3, probe = $4, speicher_mb = $5 WHERE id = $1',
      [id, b.gesperrt === undefined ? f.gesperrt : b.gesperrt === true, bis, !!bis && (b.probe === undefined ? f.probe : b.probe === true), b.speicherMb === undefined ? f.speicher_mb : mb(b.speicherMb)]);
    return c.json({ ok: true });
  });
  /** Auch hier gilt die Wartezeit. Solange die Firma nicht gesperrt ist, kann sie ihre Daten noch mitnehmen. */
  app.post('/firmen/:id/loeschen', async (c) => {
    const ich = nurBetreiber(c), id = kennung(c), b = await koerper(c);
    await nochmal(ich, b.passwort);
    const f = (await db.q('SELECT name, EXISTS (SELECT 1 FROM nutzer n WHERE n.firma_id = firma.id AND n.betreiber) AS eigene FROM firma WHERE id = $1', [id]))[0] ?? nein(404, 'Nicht gefunden.');
    if (f.eigene) nein(409, 'Die Firma des Betreibers lässt sich nicht löschen.');
    if (String(b.name ?? '').trim() !== f.name) nein(400, 'Der Name der Firma stimmt nicht überein.');
    await loeschenSetzen(id, 'betreiber');
    return c.json({ ok: true });
  });
  app.delete('/firmen/:id/loeschen', async (c) => {
    nurBetreiber(c);
    await db.q('UPDATE firma SET loeschen_am = NULL, loeschen_von = NULL WHERE id = $1', [kennung(c)]);
    return c.json({ ok: true });
  });
  /** Zustand des Servers in Zahlen */
  app.get('/betrieb', async (c) => {
    nurBetreiber(c);
    const d = (await db.q(`SELECT pg_database_size(current_database())::float8 AS groesse, (SELECT count(*)::int FROM firma) AS firmen, (SELECT count(*)::int FROM nutzer WHERE aktiv) AS nutzer,
      (SELECT count(DISTINCT nutzer_id)::int FROM sitzung WHERE laeuft_ab > now()) AS angemeldet, (SELECT count(*)::int FROM loeschung) AS geloescht`))[0];
    return c.json({ version: o.version, probeTage: o.probeTage ?? null, speicherMb: o.speicherMb ?? null, ...d, sicherung: o.sicherung ? await o.sicherung.stand() : null });
  });
  app.post('/betrieb/sicherung', async (c) => {
    nurBetreiber(c);
    const s = o.sicherung ?? nein(409, 'Die automatische Sicherung ist nicht eingerichtet.');
    void s.jetzt();
    return c.json({ ok: true });
  });

  /* Eigene Gerätevorlagen: Alle in der Firma nutzen sie, Meister und Admins pflegen sie. */

  const nurMeister = (c: K) => { if (c.var.ich.rolle === 'mitarbeiter') nein(403, 'Vorlagen der Firma ändern nur Meister und Admins.'); return c.var.ich; };
  app.get('/geraetevorlagen', async (c) => c.json((await db.q('SELECT id, daten FROM geraetevorlage WHERE firma_id = $1 ORDER BY lower(name)', [c.var.ich.firma_id])).map((v) => ({ ...v.daten, id: v.id }))));
  /** Gleicher Name ersetzt die vorhandene Vorlage */
  app.post('/geraetevorlagen', async (c) => {
    const ich = nurMeister(c), v = geraeteVorlageLesen(await koerper(c));
    return c.json(await db.tx(async (a) => {
      await a.q('SELECT 1 FROM firma WHERE id = $1 FOR UPDATE', [ich.firma_id]);
      if ((await a.q('SELECT count(*)::int AS n FROM geraetevorlage WHERE firma_id = $1 AND name <> $2', [ich.firma_id, v.name]))[0].n >= 500) nein(409, 'Mehr als 500 eigene Vorlagen sind nicht möglich.');
      return (await a.q('INSERT INTO geraetevorlage (firma_id, name, daten) VALUES ($1, $2, $3) ON CONFLICT (firma_id, name) DO UPDATE SET daten = excluded.daten RETURNING id', [ich.firma_id, v.name, JSON.stringify(v)]))[0];
    }));
  });
  app.delete('/geraetevorlagen/:id', async (c) => {
    const ich = nurMeister(c);
    if (!(await db.q('DELETE FROM geraetevorlage WHERE id = $1 AND firma_id = $2 RETURNING 1', [kennung(c), ich.firma_id])).length) nein(404, 'Diese Vorlage gibt es nicht mehr.');
    return c.json({ ok: true });
  });

  /* Projekte. $1 bis $3 sind immer Firma, Nutzer und Rolle aus der Sitzung. */

  const geteilt = (recht: string) => `EXISTS (SELECT 1 FROM freigabe g WHERE g.projekt_id = p.id AND g.nutzer_id = $2${recht})`;
  /** Teilen und Löschen: Besitzer und Admins */
  const OFFEN = `(SELECT NOT ${NUR_LESEN} FROM firma f WHERE f.id = p.firma_id)`;
  const VERWALTEN = `(p.firma_id = $1 AND (p.besitzer_id = $2 OR $3 = 'admin') AND ${OFFEN})`;
  const BEARBEITEN = `(p.firma_id = $1 AND ${OFFEN} AND (p.besitzer_id = $2 OR $3 = 'admin' OR coalesce(p.firma_recht = 'bearbeiten', false) OR ${geteilt(" AND g.recht = 'bearbeiten'")}))`;
  const SEHEN = `(p.firma_id = $1 AND (p.besitzer_id = $2 OR $3 = 'admin' OR p.firma_recht IS NOT NULL OR ${geteilt('')}))`;
  /** Eine Sperre endet nach 10 Minuten ohne Eingabe oder wenn sich das Fenster nicht mehr meldet. Browser melden sich im Hintergrund nur jede Minute. */
  const FREI = "(s.aktiv < now() - interval '10 minutes' OR s.gesehen < now() - interval '150 seconds')";
  const wer = (c: K) => [c.var.ich.firma_id, c.var.ich.id, c.var.ich.rolle];
  const schritt = (v: unknown) => (SCHRITTE.includes(v as string) ? (v as string) : 'rooms');
  const fenster = (v: unknown) => (typeof v === 'string' && /^[0-9a-f]{16,64}$/.test(v) ? v : nein(400, 'Ungültige Anfrage.'));
  const FEHLT = 'Dieses Projekt gibt es nicht mehr, oder es ist nicht mehr für Sie freigegeben.';

  /** Hält das Projekt bis zum Ende der Transaktion fest und liest erst danach die Sperre, sonst wäre sie womöglich veraltet */
  const festhalten = async (a: Abfrage, c: K, id: string) => {
    const p = (await a.q(`SELECT p.version, ${BEARBEITEN} AS bearbeiten, ${VERWALTEN} AS verwalten FROM projekt p WHERE ${SEHEN} AND p.id = $4 FOR UPDATE`, [...wer(c), id]))[0] ?? nein(404, FEHLT);
    const s = (await a.q(`SELECT s.nutzer_id, s.fenster, n.name, ${FREI} AS frei FROM sperre s JOIN nutzer n ON n.id = s.nutzer_id WHERE s.projekt_id = $1`, [id]))[0];
    return { p, s };
  };
  const sperreSetzen = (a: Abfrage, c: K, id: string, f: string, ruhe: number) =>
    a.q(`INSERT INTO sperre VALUES ($1, $2, $3, now() - $4 * interval '1 second', now())
      ON CONFLICT (projekt_id) DO UPDATE SET nutzer_id = excluded.nutzer_id, fenster = excluded.fenster, aktiv = excluded.aktiv, gesehen = excluded.gesehen`, [id, c.var.ich.id, f, ruhe]);

  app.get('/projekte', async (c) => c.json(await db.q(`SELECT p.id, p.name, p.geaendert, p.archiviert, (SELECT min(d.naechste)::text FROM dokument d WHERE d.projekt_id = p.id AND NOT EXISTS (SELECT 1 FROM dokument e WHERE e.projekt_id = p.id AND e.nr > d.nr AND e.naechste IS NOT NULL)) AS naechste, n.name AS besitzer, p.besitzer_id = $2 AS eigenes,
    p.daten->'walls' AS walls, jsonb_array_length(p.daten->'labels') AS raeume, ${VERWALTEN} AS verwalten, ${BEARBEITEN} AS bearbeiten,
    p.firma_recht IS NOT NULL OR EXISTS (SELECT 1 FROM freigabe g WHERE g.projekt_id = p.id) AS geteilt,
    (SELECT b.name FROM sperre s JOIN nutzer b ON b.id = s.nutzer_id WHERE s.projekt_id = p.id AND s.nutzer_id <> $2 AND NOT ${FREI}) AS bearbeiter
    FROM projekt p JOIN nutzer n ON n.id = p.besitzer_id WHERE ${SEHEN} ORDER BY p.geaendert DESC`, wer(c))));
  app.get('/projekte/:id', async (c) => {
    const p = (await db.q(`SELECT p.id, p.daten, p.schritt, p.version, ${BEARBEITEN} AS bearbeiten FROM projekt p WHERE ${SEHEN} AND p.id = $4`, [...wer(c), kennung(c)]))[0];
    return c.json(p ?? nein(404, FEHLT));
  });
  app.post('/projekte', async (c) => {
    const b = await koerper(c), S = projektLesen(b.daten);
    return c.json((await db.q('INSERT INTO projekt (firma_id, besitzer_id, name, schritt, daten) VALUES ($1,$2,$3,$4,$5) RETURNING id, version',
      [c.var.ich.firma_id, c.var.ich.id, S.name, schritt(b.schritt), JSON.stringify(S)]))[0]);
  });
  app.put('/projekte/:id', async (c) => {
    const b = await koerper(c), id = kennung(c), S = projektLesen(b.daten), f = fenster(b.fenster);
    return c.json(await db.tx(async (a) => {
      const { p, s } = await festhalten(a, c, id);
      if (!p.bearbeiten) nein(403, 'Sie dürfen dieses Projekt nur ansehen.');
      if (s && !s.frei && (s.nutzer_id !== c.var.ich.id || s.fenster !== f)) nein(423, `${s.name} hat das Projekt übernommen.`);
      if (p.version !== b.version) nein(409, 'Das Projekt wurde inzwischen an anderer Stelle geändert.');
      await sperreSetzen(a, c, id, f, 0);
      return (await a.q('UPDATE projekt SET name = $2, schritt = $3, daten = $4, version = version + 1, geaendert = now() WHERE id = $1 RETURNING version', [id, S.name, schritt(b.schritt), JSON.stringify(S)]))[0];
    }));
  });
  app.delete('/projekte/:id', async (c) => {
    const id = kennung(c);
    await db.tx(async (a) => {
      if (!(await a.q(`SELECT 1 FROM projekt p WHERE ${VERWALTEN} AND p.id = $4 FOR UPDATE`, [...wer(c), id])).length) nein(404, 'Löschen können nur der Ersteller und Admins.');
      if ((await a.q('SELECT 1 FROM dokument WHERE projekt_id = $1 LIMIT 1', [id])).length) nein(409, 'Dieses Projekt enthält abgeschlossene Dokumente und lässt sich nur archivieren.');
      await a.q('DELETE FROM projekt WHERE id = $1', [id]);
    });
    return c.json({ ok: true });
  });
  /** Archivierte Projekte bleiben vollständig und lassen sich zurückholen */
  app.post('/projekte/:id/archiv', async (c) => {
    const b = await koerper(c), r = await db.q(`UPDATE projekt p SET archiviert = $5 WHERE ${VERWALTEN} AND p.id = $4 RETURNING 1`, [...wer(c), kennung(c), b.archiviert === true]);
    return r.length ? c.json({ ok: true }) : nein(404, 'Archivieren können nur der Ersteller und Admins.');
  });

  /* Abgeschlossene Dokumente */

  app.get('/messgeraete', async (c) => c.json((await db.q('SELECT id, daten FROM messgeraet WHERE firma_id = $1 ORDER BY lower(daten->>\'name\')', [c.var.ich.firma_id])).map((v) => ({ ...v.daten, id: v.id }))));
  /** Gleiche Seriennummer ersetzt, zum Beispiel nach einer Kalibrierung */
  app.post('/messgeraete', async (c) => {
    const b = await koerper(c), nr = text(b.nr, 'Seriennummer', 80), bis = typeof b.bis === 'string' && /^\d{4}-\d\d-\d\d$/.test(b.bis) ? b.bis : nein(400, 'Bitte das Datum der nächsten Kalibrierung eintragen.');
    await db.q('INSERT INTO messgeraet (firma_id, nr, daten) VALUES ($1,$2,$3) ON CONFLICT (firma_id, nr) DO UPDATE SET daten = excluded.daten', [c.var.ich.firma_id, nr, JSON.stringify({ name: text(b.name, 'Hersteller und Typ', 120), nr, bis })]);
    return c.json({ ok: true });
  });
  app.delete('/messgeraete/:id', async (c) => {
    await db.q('DELETE FROM messgeraet WHERE id = $1 AND firma_id = $2', [kennung(c), c.var.ich.firma_id]);
    return c.json({ ok: true });
  });

  app.get('/projekte/:id/dokumente', async (c) => {
    const id = kennung(c);
    if (!(await db.q(`SELECT 1 FROM projekt p WHERE ${SEHEN} AND p.id = $4`, [...wer(c), id])).length) nein(404, FEHLT);
    return c.json(await db.q(`SELECT d.id, d.nr, d.art, d.datum::text, d.erstellt, d.ersteller, d.summe, d.ersetzt, d.naechste::text, d.aufbewahren_bis::text, d.inhalt IS NULL AS leer, (SELECT e.nr FROM dokument e WHERE e.ersetzt = d.id) AS ersetzt_durch,
      d.inhalt IS NOT NULL AND d.aufbewahren_bis < current_date AS abgelaufen, EXISTS (SELECT 1 FROM kette k JOIN zeitstempel s ON s.firma_id = k.firma_id AND s.nr = k.nr WHERE k.dokument_id = d.id) AS gestempelt FROM dokument d WHERE d.projekt_id = $1 ORDER BY d.nr DESC`, [id]));
  });
  /** Dokument, wenn der Nutzer dessen Projekt sehen darf */
  const dokumentSehen = async (a: Abfrage, c: K) => (await a.q(`SELECT d.* FROM dokument d JOIN projekt p ON p.id = d.projekt_id WHERE ${SEHEN} AND d.id = $4`, [...wer(c), kennung(c)]))[0] ?? nein(404, 'Dieses Dokument gibt es nicht.');
  app.get('/dokumente/:id', async (c) => {
    const d = await dokumentSehen(db, c);
    if (d.inhalt == null) nein(404, 'Der Inhalt wurde nach Ablauf der Aufbewahrung gelöscht.');
    if (pruefsumme(d.inhalt) !== d.summe) nein(409, 'Achtung: Dieses Dokument wurde nachträglich verändert.');
    const i = JSON.parse(d.inhalt);
    return c.json({ blatt: i.blatt, protokoll: i.protokoll, zeit: i.zeit, wer: i.wer, firma: i.firma, summe: d.summe, fotos: Object.fromEntries((await db.q('SELECT id, daten FROM dokument_foto WHERE dokument_id = $1', [d.id])).map((f) => [f.id, f.daten])) });
  });
  app.post('/dokumente/:id/ausgabe', async (c) => {
    await db.tx(async (a) => { const d = await dokumentSehen(a, c); await anhaengen(a, d.firma_id, c.var.ich.name, 'ausgegeben', d.id, d.summe); });
    return c.json({ ok: true });
  });
  /** Erst nach Ablauf der Aufbewahrung; die Prüfsumme bleibt, damit die Kette vollständig ist */
  app.post('/dokumente/:id/leeren', async (c) => {
    nurAdmin(c);
    await db.tx(async (a) => {
      const d = await dokumentSehen(a, c);
      if (!(await a.q('SELECT inhalt IS NOT NULL AND aufbewahren_bis < current_date AS ja FROM dokument WHERE id = $1', [d.id]))[0].ja) nein(409, 'Die Aufbewahrungsfrist läuft noch oder ist nicht festgelegt.');
      await a.q('UPDATE dokument SET inhalt = NULL WHERE id = $1', [d.id]);
      await a.q('DELETE FROM dokument_foto WHERE dokument_id = $1', [d.id]);
      await anhaengen(a, d.firma_id, c.var.ich.name, 'geloescht', d.id, d.summe);
    });
    return c.json({ ok: true });
  });
  app.get('/kette', async (c) => { nurMeister(c); return c.json(await kettePruefen(db, c.var.ich.firma_id)); });
  app.get('/projekte/:id/archiv.zip', async (c) => {
    nurMeister(c);
    const id = kennung(c);
    const zip = await db.tx(async (a) => {
      if (!(await a.q(`SELECT 1 FROM projekt p WHERE ${SEHEN} AND p.id = $4`, [...wer(c), id])).length) nein(404, FEHLT);
      const d = (await a.q('SELECT id, summe FROM dokument WHERE projekt_id = $1 ORDER BY nr DESC LIMIT 1', [id]))[0] ?? nein(404, 'Es gibt noch keine abgeschlossenen Dokumente.');
      await anhaengen(a, c.var.ich.firma_id, c.var.ich.name, 'archiv', d.id, d.summe);
      return archivBauen(a, c.var.ich.firma_id, id);
    });
    return c.body(new Uint8Array(zip), 200, { 'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="archiv.zip"' });
  });

  /**
   * Schließt einen Entwurf ab. Der Server rechnet selbst nach und baut das Dokument; aus dem Browser kommt nur, welcher Entwurf es ist.
   * Danach verschwindet der Entwurf aus dem Projekt.
   */
  app.post('/projekte/:id/dokumente', async (c) => {
    const b = await koerper(c), id = kennung(c), ich = c.var.ich, f = fenster(b.fenster);
    const r = await db.tx(async (a) => {
      const regeln = await regelnVon(a, ich.firma_id);
      if (typeof b.regelSumme === 'string' && b.regelSumme !== pruefsumme(JSON.stringify(kanonisch(regeln)))) nein(409, 'Die Grenzwerte haben sich geändert. Bitte die Seite neu laden, das Ergebnis ansehen und noch einmal abschließen.');
      const { p, s } = await festhalten(a, c, id);
      if (!p.bearbeiten) nein(403, 'Sie dürfen dieses Projekt nur ansehen.');
      if (s && !s.frei && (s.nutzer_id !== ich.id || s.fenster !== f)) nein(423, `${s.name} bearbeitet das Projekt gerade.`);
      if (p.version !== b.version) nein(409, 'Das Projekt wurde inzwischen geändert. Bitte ansehen und noch einmal abschließen.');
      const S = projektLesen((await a.q('SELECT daten FROM projekt WHERE id = $1', [id]))[0].daten), x = S.protokolle?.find((y) => y.id === b.protokoll) ?? nein(404, 'Diesen Entwurf gibt es nicht mehr.');
      if (istPruefung(x.art)) {
        if (!ich.pruefer) nein(403, 'Protokolle mit Messwerten schließen nur Meister und Personen ab, die ein Admin als Prüfer eingetragen hat.');
        const sperre = regelSperre(regeln);
        if (sperre) nein(409, sperre);
      } else if (x.art !== 'arbeit' && ich.rolle === 'mitarbeiter' && !ich.pruefer) nein(403, 'Abschließen dürfen Meister, Admins und Prüfer.');
      const pruefung = allesRechnen(S, regeln), zeit = new Date().toISOString(), heute = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date()), stand = protokollPruefen(S, x, pruefung, regeln, heute);
      if (stand.fehlt.length) nein(409, `Es fehlt noch: ${stand.fehlt.slice(0, 5).join('; ')}`);
      await a.q('SELECT 1 FROM firma WHERE id = $1 FOR UPDATE', [ich.firma_id]);
      if (x.korrektur) {
        const alt = (await a.q('SELECT nr, art FROM dokument WHERE id = $1 AND projekt_id = $2', [x.korrektur.id, id]))[0] ?? nein(404, 'Das zu berichtigende Dokument gibt es nicht.');
        if (alt.nr !== x.korrektur.nr || alt.art !== x.art) nein(400, 'Die Berichtigung passt nicht zum Dokument.');
        if ((await a.q('SELECT 1 FROM dokument WHERE ersetzt = $1', [x.korrektur.id])).length) nein(409, 'Dieses Dokument wurde bereits berichtigt. Bitte das neuere berichtigen.');
      }
      const verwiesen = x.art === 'bestand' ? [...new Set((S.befunde ?? []).flatMap((y) => y.fotos ?? []))] : [], fotos: { id: string; daten: string; summe: string }[] = [];
      for (const v of verwiesen) {
        const src = (await a.q("SELECT daten->>'src' AS src FROM vorlage WHERE projekt_id = $1 AND id = $2", [id, v]))[0]?.src ?? nein(409, 'Ein Foto ist noch nicht übertragen. Bitte warten, bis alles gespeichert ist.');
        fotos.push({ id: v, daten: src, summe: pruefsumme(src) });
      }
      const nr = (await a.q('SELECT coalesce(max(nr), 0) + 1 AS nr FROM dokument WHERE firma_id = $1', [ich.firma_id]))[0].nr, firma = (await a.q('SELECT name, fristen FROM firma WHERE id = $1', [ich.firma_id]))[0], jahre = firma.fristen[x.art];
      const { protokolle: _, ...ohne } = S, projekt = ohne as Projekt;
      const inhalt = JSON.stringify({ art: x.art, nr, firma: firma.name, wer: ich.name, zeit, programm: o.version, protokoll: x, blatt: dokumentHtml(S, x, pruefung, regeln, stand), projekt, regeln, fotos: fotos.map(({ id: i, summe }) => ({ id: i, summe })) }), summe = pruefsumme(inhalt), neu = randomUUID();
      await a.q(`INSERT INTO dokument (id, firma_id, projekt_id, nr, art, datum, erstellt, ersteller, ersetzt, naechste, aufbewahren_bis, inhalt, summe)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, ($6::date + $11 * interval '1 year')::date, $12, $13)`, [neu, ich.firma_id, id, nr, x.art, x.datum, zeit, ich.name, x.korrektur?.id ?? null, x.angaben.naechste || null, jahre ?? null, inhalt, summe]);
      for (const y of fotos) await a.q('INSERT INTO dokument_foto VALUES ($1,$2,$3)', [neu, y.id, y.daten]);
      const eintrag = await anhaengen(a, ich.firma_id, ich.name, x.korrektur ? 'berichtigt' : 'abgeschlossen', neu, summe, zeit);
      S.protokolle = S.protokolle!.filter((y) => y !== x);
      if (!S.protokolle.length) delete S.protokolle;
      const v = (await a.q('UPDATE projekt SET daten = $2, version = version + 1, geaendert = now() WHERE id = $1 RETURNING version', [id, JSON.stringify(S)]))[0];
      return { id: neu, nr, version: v.version as number, eintrag };
    });
    if (o.zeitstempel) {
      void zeitstempelHolen(o.zeitstempel, r.eintrag.summe).then((t) => db.q('INSERT INTO zeitstempel VALUES ($1,$2,$3)', [ich.firma_id, r.eintrag.nr, t.toString('base64')])).catch((e: Error) => console.error('Zeitstempel:', e.message));
    }
    return c.json({ id: r.id, nr: r.nr, version: r.version });
  });

  /**
   * Bearbeitungssperre. `art`: schauen (nur Stand abfragen), holen (falls frei), halten (regelmäßig melden),
   * uebernehmen (Meister und Admins jederzeit, sonst falls frei oder im eigenen anderen Fenster), freigeben.
   */
  app.post('/projekte/:id/sperre', async (c) => {
    const b = await koerper(c), id = kennung(c), f = fenster(b.fenster), ich = c.var.ich;
    const ruhe = typeof b.ruhe === 'number' ? Math.max(0, Math.min(86400, b.ruhe)) : 0;
    return c.json(await db.tx(async (a) => {
      const { p, s } = await festhalten(a, c, id), eigen = s?.nutzer_id === ich.id, sofort = p.bearbeiten && ich.rolle !== 'mitarbeiter';
      let meine = eigen && s.fenster === f;
      if (meine && (b.art === 'freigeben' || !p.bearbeiten)) {
        await a.q('DELETE FROM sperre WHERE projekt_id = $1', [id]);
        return { meine: false, frei: true, von: null, eigen: false, sofort, ...p };
      }
      const darf = { holen: !s || meine || s.frei, halten: !s || meine, uebernehmen: !s || s.frei || eigen || sofort }[b.art as string];
      if (darf && p.bearbeiten) {
        await sperreSetzen(a, c, id, f, b.art === 'halten' ? ruhe : 0);
        meine = true;
      }
      return { meine, frei: !meine && (!s || s.frei), von: meine || !s || s.frei ? null : s.name, eigen: !meine && eigen, sofort, ...p };
    }));
  });

  /* Versionen und Kundenlink. Freigeben dürfen Meister und Admins, die das Projekt bearbeiten dürfen. */

  const darfFreigeben = async (a: Abfrage, c: K, id: string) => {
    const r = await festhalten(a, c, id);
    if (!r.p.bearbeiten || c.var.ich.rolle === 'mitarbeiter') nein(403, 'Für Kunden freigeben dürfen nur Meister und Admins.');
    return r.p;
  };
  app.get('/projekte/:id/versionen', async (c) => {
    const id = kennung(c), p = (await db.q(`SELECT ${BEARBEITEN} AS bearbeiten, (SELECT token FROM kundenlink l WHERE l.projekt_id = p.id) AS token FROM projekt p WHERE ${SEHEN} AND p.id = $4`, [...wer(c), id]))[0] ?? nein(404, FEHLT);
    const freigeben = p.bearbeiten && c.var.ich.rolle !== 'mitarbeiter';
    return c.json({
      freigeben, link: !!p.token, token: freigeben ? p.token : null,
      versionen: await db.q(`SELECT v.nr, v.erstellt, v.ersteller, v.notiz, v.hinweise, v.anfrage, CASE WHEN z.nr IS NULL THEN NULL ELSE json_build_object('ja', z.ja, 'name', z.name, 'bemerkung', z.bemerkung, 'zeit', z.zeit) END AS antwort
        FROM version v LEFT JOIN zustimmung z USING (projekt_id, nr) WHERE v.projekt_id = $1 ORDER BY v.nr DESC`, [id]),
    });
  });
  app.get('/projekte/:id/versionen/:nr', async (c) => {
    const nr = +c.req.param('nr');
    const v = Number.isInteger(nr) && nr < 1e9 && (await db.q(`SELECT v.nr, v.erstellt, v.anfrage, v.daten, v.kunde AS stand, f.name AS firma, f.telefon, f.email FROM version v
      JOIN projekt p ON p.id = v.projekt_id JOIN firma f ON f.id = p.firma_id WHERE ${SEHEN} AND p.id = $4 AND v.nr = $5`, [...wer(c), kennung(c), nr]))[0];
    if (!v) return nein(404, 'Diese Version gibt es nicht.');
    return c.json({ ...v, ...(await nachtrag(kennung(c), v)) });
  });
  /** Mit offenen Prüfhinweisen erst nach Bestätigung genau dieser Hinweise */
  app.post('/projekte/:id/versionen', async (c) => {
    const b = await koerper(c), id = kennung(c), notiz = typeof b.notiz === 'string' ? b.notiz.trim().slice(0, 300) : '', anfrage = typeof b.anfrage === 'string' ? b.anfrage.trim().slice(0, 1000) : null;
    return c.json(await db.tx(async (a) => {
      const p = await darfFreigeben(a, c, id);
      if (p.version !== b.version) nein(409, 'Das Projekt wurde inzwischen geändert. Bitte ansehen und noch einmal freigeben.');
      const { daten, schritt: s } = (await a.q('SELECT daten, schritt FROM projekt WHERE id = $1', [id]))[0];
      if (!daten.walls.length) nein(400, 'Das Projekt ist noch leer.');
      const { kunde, hinweise } = freigabeErstellen(daten, await regelnVon(a, c.var.ich.firma_id));
      if (hinweise.length && JSON.stringify(b.bestaetigt) !== JSON.stringify(hinweise)) return { hinweise };
      return (await a.q(`INSERT INTO version (projekt_id, nr, ersteller, notiz, hinweise, schritt, daten, kunde, anfrage)
        SELECT $1, coalesce(max(nr), 0) + 1, $2, $3, $4, $5, $6, $7, $8 FROM version WHERE projekt_id = $1 RETURNING nr`,
        [id, c.var.ich.name, notiz, JSON.stringify(hinweise), s, JSON.stringify(daten), JSON.stringify(kunde), anfrage]))[0];
    }));
  });
  app.post('/projekte/:id/link', async (c) => {
    const id = kennung(c);
    return c.json(await db.tx(async (a) => {
      await darfFreigeben(a, c, id);
      if (!(await a.q('SELECT 1 FROM version WHERE projekt_id = $1 LIMIT 1', [id])).length) nein(409, 'Geben Sie zuerst eine Version frei.');
      await a.q('INSERT INTO kundenlink (projekt_id, token) VALUES ($1, $2) ON CONFLICT DO NOTHING', [id, neuerSchluessel()]);
      return (await a.q('SELECT token FROM kundenlink WHERE projekt_id = $1', [id]))[0];
    }));
  });
  app.delete('/projekte/:id/link', async (c) => {
    const id = kennung(c);
    await db.tx(async (a) => { await darfFreigeben(a, c, id); await a.q('DELETE FROM kundenlink WHERE projekt_id = $1', [id]); });
    return c.json({ ok: true });
  });

  app.get('/projekte/:id/freigaben', async (c) => {
    const id = kennung(c), p = (await db.q(`SELECT p.firma_recht, p.besitzer_id FROM projekt p WHERE ${VERWALTEN} AND p.id = $4`, [...wer(c), id]))[0] ?? nein(404, FEHLT);
    return c.json({
      firma: p.firma_recht,
      personen: await db.q(`SELECT n.id, n.name, n.email, n.rolle, g.recht, n.id = $3 AS besitzer FROM nutzer n LEFT JOIN freigabe g ON g.nutzer_id = n.id AND g.projekt_id = $2
        WHERE n.firma_id = $1 AND n.aktiv ORDER BY lower(n.name)`, [c.var.ich.firma_id, id, p.besitzer_id]),
    });
  });
  app.put('/projekte/:id/freigaben', async (c) => {
    const b = await koerper(c), id = kennung(c), recht = (v: unknown) => (v === 'lesen' || v === 'bearbeiten' ? v : nein(400, 'Unbekanntes Recht.'));
    const firma = b.firma == null ? null : recht(b.firma), personen = Object.entries(b.personen && typeof b.personen === 'object' ? b.personen : {}).map(([n, r]) => [UUID.test(n) ? n : nein(400, 'Unbekannte Person.'), recht(r)]);
    await db.tx(async (a) => {
      const p = (await a.q(`SELECT p.besitzer_id FROM projekt p WHERE ${VERWALTEN} AND p.id = $4 FOR UPDATE`, [...wer(c), id]))[0] ?? nein(404, FEHLT);
      await a.q('UPDATE projekt SET firma_recht = $2 WHERE id = $1', [id, firma]);
      await a.q('DELETE FROM freigabe WHERE projekt_id = $1', [id]);
      for (const [n, r] of personen) {
        if (n === p.besitzer_id) continue;
        const ok = await a.q('INSERT INTO freigabe SELECT $1, n.id, $3 FROM nutzer n WHERE n.id = $2 AND n.firma_id = $4 AND n.aktiv RETURNING 1', [id, n, r, c.var.ich.firma_id]);
        if (!ok.length) nein(400, 'Diese Person gehört nicht zu Ihrer Firma.');
      }
      // Wer nicht mehr bearbeiten darf, blockiert auch niemanden mehr
      await a.q(`DELETE FROM sperre s USING nutzer n, projekt p WHERE s.projekt_id = $1 AND p.id = $1 AND n.id = s.nutzer_id AND n.rolle <> 'admin' AND n.id <> p.besitzer_id
        AND p.firma_recht IS DISTINCT FROM 'bearbeiten' AND NOT EXISTS (SELECT 1 FROM freigabe g WHERE g.projekt_id = p.id AND g.nutzer_id = n.id AND g.recht = 'bearbeiten')`, [id]);
    });
    return c.json({ ok: true });
  });

  app.get('/projekte/:id/vorlagen/:vorlage', async (c) => {
    const v = (await db.q(`SELECT v.daten FROM vorlage v JOIN projekt p ON p.id = v.projekt_id WHERE ${SEHEN} AND p.id = $4 AND v.id = $5`, [...wer(c), kennung(c), vorlagenId(c.req.param('vorlage'))]))[0];
    return c.json(v?.daten ?? nein(404, 'Die Vorlage gibt es nicht mehr.'));
  });
  app.put('/projekte/:id/vorlagen/:vorlage', async (c) => {
    const id = kennung(c), daten = vorlagenDateiLesen(await koerper(c));
    if (!(await db.q(`SELECT 1 FROM projekt p WHERE ${BEARBEITEN} AND p.id = $4`, [...wer(c), id])).length) nein(404, FEHLT);
    const inhalt = JSON.stringify(daten), datei = vorlagenId(c.req.param('vorlage')), groesse = Buffer.byteLength(inhalt);
    const grenze = (await db.q('SELECT speicher_mb FROM firma WHERE id = $1', [c.var.ich.firma_id]))[0].speicher_mb ?? o.speicherMb;
    if (grenze) {
      const { belegt, alt } = (await db.q(`SELECT ${BELEGT} AS belegt, coalesce((SELECT groesse FROM vorlage WHERE projekt_id = $2 AND id = $3), 0) AS alt FROM firma f WHERE f.id = $1`, [c.var.ich.firma_id, id, datei]))[0];
      if (belegt - alt + groesse > grenze * 1e6 && groesse > alt) nein(413, `Der Speicherplatz Ihrer Firma für Pläne, Fotos und abgeschlossene Dokumente ist voll (${grenze} MB).`);
    }
    await db.q('INSERT INTO vorlage (projekt_id, id, daten, groesse) VALUES ($1,$2,$3,$4) ON CONFLICT (projekt_id, id) DO UPDATE SET daten = excluded.daten, groesse = excluded.groesse', [id, datei, inhalt, groesse]);
    return c.json({ ok: true });
  });
  return app;
}
