/**
 * Telemetrie, nur nach Zustimmung eines Admins. Gesendet werden Angaben zur Installation in groben Stufen und
 * Fehler als Art und Stelle im Programm. Fehlertexte bleiben hier: Sie können Eingaben enthalten.
 * Aufbau der Nachricht für den Empfänger: docs/telemetrie.md
 */
import { randomUUID } from 'node:crypto';
import type { Datenbank } from './datenbank';

/** Empfänger des Projekts. Solange er leer ist, wird niemand gefragt und nichts gesammelt. */
const EMPFAENGER = '';
const STUNDE = 3_600_000, HOECHSTENS = 50;

/** `TELEMETRIE_URL` ersetzt den Empfänger, `aus` schaltet die Telemetrie ganz ab */
export function empfaengerLesen(v?: string): string | undefined {
  const a = v || EMPFAENGER;
  if (!a || a === 'aus') return undefined;
  if (!/^https:\/\/[^@\s]+$/.test(a)) throw Error('TELEMETRIE_URL muss mit https:// beginnen und darf keine Zugangsdaten enthalten.');
  return a;
}

const stufe = (n: number, grenzen: number[]) => {
  const i = grenzen.findIndex((g) => n <= g);
  if (i < 0) return `mehr als ${grenzen.at(-1)}`;
  const von = i ? grenzen[i - 1] + 1 : 0;
  return i === 0 || von === grenzen[i] ? String(grenzen[i]) : `${von} bis ${grenzen[i]}`;
};

export interface Fehler { art: string; stelle: string; anzahl: number }
/** Behält von einem Fehler nur, was aus dem Programm selbst stammt: Art und bis zu drei Stellen wie `index-Ab12.js:10:200` */
export function fehlerBereinigen(art: unknown, stapel: unknown): Omit<Fehler, 'anzahl'> | undefined {
  const name = typeof art === 'string' && /^[A-Z][A-Za-z]{2,39}$/.test(art) ? art : 'Error';
  const stellen = typeof stapel === 'string' ? [...stapel.slice(0, 20_000).matchAll(/^[ \t]*at .*?[/\\](?:assets|dist-server|server)[/\\]([\w-]{1,60}\.m?js):(\d{1,7}):(\d{1,7})\)?$|^[^\n]{0,200}@\S*\/assets\/([\w-]{1,60}\.m?js):(\d{1,7}):(\d{1,7})$/gm)].slice(0, 3).map((m) => (m[1] ? m.slice(1, 4) : m.slice(4, 7)).join(':')) : [];
  return stellen.length ? { art: name, stelle: stellen.join(' < ') } : undefined;
}

interface Merker { ja: boolean; kennung?: string; seit: string; letzte?: string; versuch?: string }
export interface TelemetrieStand { /** null: noch nicht gefragt */ ja: boolean | null; kennung?: string; letzte?: string; empfaenger: string; naechste: object }
export interface TelemetrieOptionen { empfaenger: string; version: string; art: 'docker' | 'windows'; /** Für die Tests */ holen?: typeof fetch; takt?: number }

export function telemetrieStarten(db: Datenbank, o: TelemetrieOptionen) {
  const fehler = new Map<string, Fehler>();
  const lesen = async (): Promise<Merker | undefined> => (await db.q("SELECT wert FROM betrieb WHERE k = 'telemetrie'"))[0]?.wert;
  const merken = (m: Merker) => db.q("INSERT INTO betrieb VALUES ('telemetrie', $1) ON CONFLICT (k) DO UPDATE SET wert = excluded.wert", [JSON.stringify(m)]);
  let erlaubt = false;

  const nachricht = async (kennung: string) => {
    const n = (await db.q('SELECT (SELECT count(*)::int FROM nutzer WHERE aktiv) AS nutzer, (SELECT count(*)::int FROM projekt) AS projekte'))[0];
    return { format: 1, kennung, version: o.version, art: o.art, nutzer: stufe(n.nutzer, [1, 5, 20, 50]), projekte: stufe(n.projekte, [0, 10, 50, 200, 1000]), fehler: [...fehler.values()] };
  };
  /** Höchstens einmal am Tag. Klappt es nicht, erst am nächsten Tag wieder: Die Daten sind nicht wichtig genug für Wiederholungen. */
  async function senden() {
    const m = await lesen();
    erlaubt = !!m?.ja;
    if (!m?.ja || !m.kennung || Date.now() - Date.parse(m.versuch ?? m.seit) < (m.versuch ? 24 * STUNDE : STUNDE)) return false;
    const inhalt = await nachricht(m.kennung), jetzt = new Date().toISOString();
    // Erst prüfen und merken, dann senden: Wer inzwischen abgeschaltet hat, bei dem geht nichts mehr hinaus
    if (!(await db.q(`UPDATE betrieb SET wert = wert || jsonb_build_object('versuch', $1::text) WHERE k = 'telemetrie' AND wert->>'kennung' = $2 RETURNING 1`, [jetzt, m.kennung])).length) return false;
    try {
      const r = await (o.holen ?? fetch)(o.empfaenger, { method: 'POST', redirect: 'error', credentials: 'omit', headers: { 'content-type': 'application/json', 'user-agent': 'Elektroplaner' }, body: JSON.stringify(inhalt), signal: AbortSignal.timeout(10_000) });
      if (!r.ok) return false;
    } catch { return false; }
    for (const f of inhalt.fehler) { const x = fehler.get(f.art + f.stelle); if (x) fehler.delete(f.art + f.stelle); }
    await db.q(`UPDATE betrieb SET wert = wert || jsonb_build_object('letzte', $1::text) WHERE k = 'telemetrie' AND wert->>'kennung' = $2`, [jetzt, m.kennung]);
    return true;
  }
  const still = (e: Error) => console.error('Telemetrie:', e.message);
  const uhr = setInterval(() => void senden().catch(still), o.takt ?? STUNDE);
  uhr.unref();
  void senden().catch(still);

  return {
    senden,
    /** null: noch nicht gefragt */
    zustimmung: async () => (await lesen())?.ja ?? null,
    async stand(): Promise<TelemetrieStand> {
      const m = await lesen();
      return { ja: m ? m.ja : null, kennung: m?.kennung, letzte: m?.letzte, empfaenger: new URL(o.empfaenger).host, naechste: await nachricht(m?.kennung ?? 'zufällige Kennung, entsteht erst mit Ihrer Zustimmung') };
    },
    /** Abschalten wirft die Kennung und alles Gesammelte weg; ein späteres Ja beginnt mit einer neuen Kennung */
    async entscheiden(ja: boolean) {
      const m = await lesen();
      if (m?.ja === ja) return;
      fehler.clear();
      erlaubt = ja;
      await merken({ ja, seit: new Date().toISOString(), ...(ja ? { kennung: randomUUID() } : {}) });
    },
    fehler(art: unknown, stapel: unknown) {
      const f = erlaubt ? fehlerBereinigen(art, stapel) : undefined;
      if (!f) return;
      const k = f.art + f.stelle, x = fehler.get(k);
      if (x) x.anzahl = Math.min(x.anzahl + 1, 9999); else if (fehler.size < HOECHSTENS) fehler.set(k, { ...f, anzahl: 1 });
    },
    beenden() { clearInterval(uhr); },
  };
}
export type Telemetrie = ReturnType<typeof telemetrieStarten>;
