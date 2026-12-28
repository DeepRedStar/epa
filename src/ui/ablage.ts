/** Wo Projekte liegen: im Browser oder auf dem Server. Beide Wege haben dieselbe Schnittstelle. */
import type { GeraeteVorlage, Projekt, Wand } from '../modell/typen';
import { aufNeuenStand } from '../modell/geschosse';
import { $, toast } from './hilfen';
import type { Schritt, VorlagenDatei } from './zustand';

export interface ProjektInfo { id: string; name: string; walls: Wand[]; raeume: number; t: number; besitzer?: string; geteilt?: boolean; bearbeiter?: string | null; nurAnsehen?: boolean; loeschbar?: boolean }

export interface Ablage {
  art: 'browser' | 'server';
  liste(): Promise<ProjektInfo[]>;
  laden(id: string): Promise<{ S: Projekt; step: Schritt }>;
  anlegen(S: Projekt, step: Schritt): Promise<string>;
  /** Kehrt sofort zurück; auf dem Server wird gesammelt und im Hintergrund gespeichert */
  speichern(id: string, S: Projekt, step: Schritt): void;
  /** Wartet auf ausstehende Änderungen; false, wenn etwas offen bleibt */
  sichern(): Promise<boolean>;
  offen(): boolean;
  loeschen(id: string): Promise<void>;
  vorlageLaden(projekt: string, id: string): Promise<VorlagenDatei | null>;
  vorlageSpeichern(projekt: string, id: string, d: VorlagenDatei): Promise<void>;
  /** Eigene Großverbraucher, gemeinsam für alle Projekte */
  geraeteVorlagen(): Promise<GeraeteVorlage[]>;
  /** Gleicher Name ersetzt die vorhandene */
  geraeteVorlageSpeichern(v: Omit<GeraeteVorlage, 'id'>): Promise<void>;
  geraeteVorlageLoeschen(id: string): Promise<void>;
}

/* Browser */

interface Eintrag { id: string; user: string; t: number; S: Projekt; step: Schritt; uebernommen?: boolean }
interface Datenbank { user: string; users: string[]; projects: Eintrag[]; geraete?: GeraeteVorlage[] }
const KEY = 'elektroplaner-2', dateiKey = (id: string) => 'elektroplaner-datei-' + id;

function lokalLaden(): Datenbank {
  try {
    const db = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (db?.projects) {
      for (const p of db.projects) p.S = aufNeuenStand(p.S);
      return db;
    }
  } catch { /* nicht lesbar: leer beginnen */ }
  return { user: '', users: [], projects: [] };
}
export const db = lokalLaden();

let voll = false;
export function dbSpeichern() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
    voll = false;
  } catch {
    if (!voll) toast('Der Browserspeicher ist voll oder gesperrt. Änderungen gehen beim Schließen verloren.');
    voll = true;
  }
}
const finden = (id: string) => db.projects.find((p) => p.id === id);

export const browserAblage: Ablage = {
  art: 'browser',
  liste: async () => db.projects.filter((p) => p.user === db.user).sort((a, b) => b.t - a.t)
    .map((p) => ({ id: p.id, name: p.S.name, walls: p.S.walls, raeume: p.S.labels.length, t: p.t })),
  async laden(id) {
    const p = finden(id);
    if (!p) throw Error('Dieses Projekt gibt es nicht mehr.');
    return { S: p.S, step: p.step };
  },
  async anlegen(S, step) {
    const id = 'p' + Date.now();
    db.projects.push({ id, user: db.user, t: Date.now(), S, step });
    dbSpeichern();
    return id;
  },
  speichern(id, S, step) {
    const p = finden(id);
    if (p) { Object.assign(p, { S, step, t: Date.now() }); dbSpeichern(); }
  },
  sichern: async () => true,
  offen: () => false,
  async loeschen(id) {
    const p = finden(id);
    for (const { bg } of p?.S.geschosse ?? []) if (bg) localStorage.removeItem(dateiKey(bg.id));
    db.projects = db.projects.filter((q) => q !== p);
    dbSpeichern();
  },
  async vorlageLaden(_, id) {
    try { return JSON.parse(localStorage.getItem(dateiKey(id)) ?? 'null'); } catch { return null; }
  },
  async vorlageSpeichern(_, id, d) {
    try { localStorage.setItem(dateiKey(id), JSON.stringify(d)); } catch {
      toast('Die Vorlage ist zu groß für den Browserspeicher und bleibt nur bis zum Schließen sichtbar.');
    }
  },
  geraeteVorlagen: async () => [...(db.geraete ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'de')),
  async geraeteVorlageSpeichern(v) {
    db.geraete = [...(db.geraete ?? []).filter((x) => x.name !== v.name), { ...v, id: 'v' + Date.now() }];
    dbSpeichern();
  },
  async geraeteVorlageLoeschen(id) {
    db.geraete = (db.geraete ?? []).filter((x) => x.id !== id);
    dbSpeichern();
  },
};

/* Server */

export class ServerFehler extends Error {
  constructor(readonly status: number, text: string) { super(text); }
}
/** Status 0 heißt: Server nicht erreichbar */
export async function ruf<T = unknown>(methode: string, pfad: string, daten?: unknown, keepalive = false): Promise<T> {
  let r: Response;
  try {
    r = await fetch('api/' + pfad, { method: methode, keepalive, ...(daten === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(daten) }) });
  } catch { throw new ServerFehler(0, 'Der Server ist nicht erreichbar.'); }
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new ServerFehler(r.status, d?.fehler ?? 'Der Server antwortet nicht wie erwartet.');
  return d as T;
}

/** Stand der Bearbeitungssperre aus Sicht dieses Fensters */
export interface Sperre {
  meine: boolean; frei: boolean;
  /** Wer gerade bearbeitet, falls nicht dieses Fenster */
  von: string | null;
  /** Derselbe Nutzer in einem anderen Fenster */
  eigen: boolean;
  /** Darf jederzeit übernehmen */
  sofort: boolean;
  bearbeiten: boolean; verwalten: boolean; version: number;
}
/** Unterscheidet mehrere Fenster desselben Nutzers. randomUUID gibt es nur mit HTTPS. */
const fenster = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
export const sperreRufen = (id: string, art: 'schauen' | 'holen' | 'halten' | 'uebernehmen' | 'freigeben', ruhe = 0, keepalive = false) =>
  ruf<Sperre>('POST', `projekte/${id}/sperre`, { art, fenster, ruhe }, keepalive);

/** Zuletzt bestätigter Stand des offenen Projekts */
let stand: { id: string; version: number; text: string } | null = null;
let ausstehend: { id: string; text: string } | null = null, uhr: ReturnType<typeof setTimeout> | undefined, laeuft: Promise<void> | null = null;
/** Version, auf der die Anzeige beruht */
export const geladeneVersion = () => stand?.version ?? 0;
/** Wird gerufen, wenn ein Projekt wegen eines Konflikts als Kopie weiterlebt */
let umzug: (alt: string, neu: string, name: string) => Promise<void> = async () => {};
export const umzugSetzen = (f: typeof umzug) => { umzug = f; };

const anzeigen = (t: string, warnung = false) => { $('stand').textContent = t; $('stand').className = warnung ? 'warn' : ''; };
const packen = (S: Projekt, step: Schritt) => JSON.stringify({ daten: S, schritt: step });

function senden(): Promise<void> {
  return (laeuft ??= (async () => {
    clearTimeout(uhr);
    while (ausstehend && stand && ausstehend.id === stand.id) {
      const { id, text } = ausstehend, inhalt = JSON.parse(text);
      if (text === stand.text) { ausstehend = null; break; }
      anzeigen('Wird gespeichert …');
      try {
        const { version } = await ruf<{ version: number }>('PUT', 'projekte/' + id, { ...inhalt, version: stand.version, fenster });
        stand = { id, version, text };
        if (ausstehend?.text === text) ausstehend = null;
        anzeigen('Gespeichert');
      } catch (e) {
        const s = (e as ServerFehler).status;
        if (s === 409 || s === 404 || s === 403 || s === 423) {
          // Fremde Änderungen nie überschreiben: den eigenen Stand als neues Projekt sichern
          try {
            inhalt.daten.name = inhalt.daten.name.slice(0, 180) + ' (Kopie)';
            const neu = await ruf<{ id: string; version: number }>('POST', 'projekte', inhalt);
            stand = { id: neu.id, version: neu.version, text: JSON.stringify(inhalt) };
            ausstehend = null;
            await umzug(id, neu.id, inhalt.daten.name);
            anzeigen('Als Kopie gespeichert');
            continue;
          } catch { /* weiter unten erneut versuchen */ }
        } else if (s === 400 || s === 413) {
          anzeigen('Nicht gespeichert', true);
          toast((e as Error).message, 7000);
          return;
        }
        anzeigen(s === 401 ? 'Nicht gespeichert: Sitzung abgelaufen, bitte in einem neuen Tab anmelden' : 'Nicht gespeichert, neuer Versuch läuft', true);
        uhr = setTimeout(senden, 5000);
        return;
      }
    }
  })().finally(() => { laeuft = null; }));
}

export const serverAblage: Ablage = {
  art: 'server',
  liste: async () => (await ruf<{ id: string; name: string; walls: Wand[]; raeume: number; geaendert: string; besitzer: string; eigenes: boolean; verwalten: boolean; bearbeiten: boolean; geteilt: boolean; bearbeiter: string | null }[]>('GET', 'projekte'))
    .map((p) => ({ id: p.id, name: p.name, walls: p.walls, raeume: p.raeume, t: Date.parse(p.geaendert), besitzer: p.eigenes ? undefined : p.besitzer, geteilt: p.geteilt, bearbeiter: p.bearbeiter, nurAnsehen: !p.bearbeiten, loeschbar: p.verwalten })),
  async laden(id) {
    const p = await ruf<{ daten: Projekt; schritt: Schritt; version: number }>('GET', 'projekte/' + id), S = aufNeuenStand(p.daten);
    stand = { id, version: p.version, text: packen(S, p.schritt) };
    ausstehend = null;
    anzeigen('');
    return { S, step: p.schritt };
  },
  async anlegen(S, step) {
    const p = await ruf<{ id: string; version: number }>('POST', 'projekte', { daten: S, schritt: step });
    stand = { id: p.id, version: p.version, text: packen(S, step) };
    ausstehend = null;
    anzeigen('');
    return p.id;
  },
  speichern(id, S, step) {
    const text = packen(S, step);
    if (stand?.id !== id || (!ausstehend && text === stand.text)) return;
    ausstehend = { id, text };
    clearTimeout(uhr);
    uhr = setTimeout(senden, 700);
  },
  async sichern() {
    await laeuft;
    await senden();
    return !ausstehend;
  },
  offen: () => !!ausstehend,
  loeschen: async (id) => { await ruf('DELETE', 'projekte/' + id); },
  async vorlageLaden(projekt, id) {
    try { return await ruf<VorlagenDatei>('GET', `projekte/${projekt}/vorlagen/${id}`); } catch (e) {
      if ((e as ServerFehler).status === 404) return null;
      throw e;
    }
  },
  vorlageSpeichern: async (projekt, id, d) => { await ruf('PUT', `projekte/${projekt}/vorlagen/${id}`, d); },
  geraeteVorlagen: () => ruf<GeraeteVorlage[]>('GET', 'geraetevorlagen'),
  geraeteVorlageSpeichern: async (v) => { await ruf('POST', 'geraetevorlagen', v); },
  geraeteVorlageLoeschen: async (id) => { await ruf('DELETE', 'geraetevorlagen/' + id); },
};

/** Projekte, die noch nur in diesem Browser liegen */
export const nurLokal = () => db.projects.filter((p) => !p.uebernommen && p.user !== 'Demo');

/** Kopiert Browser-Projekte auf den Server; die Originale bleiben im Browser liegen. */
export async function lokaleUebernehmen() {
  let n = 0;
  const fehler: string[] = [];
  for (const p of nurLokal()) {
    try {
      const { id } = await ruf<{ id: string }>('POST', 'projekte', { daten: p.S, schritt: p.step });
      for (const { bg } of p.S.geschosse) {
        const v = bg && (await browserAblage.vorlageLaden(p.id, bg.id));
        if (v) await ruf('PUT', `projekte/${id}/vorlagen/${bg.id}`, v);
      }
      p.uebernommen = true;
      n++;
    } catch (e) { fehler.push(`${p.S.name}: ${(e as Error).message}`); }
  }
  dbSpeichern();
  return { n, fehler };
}
