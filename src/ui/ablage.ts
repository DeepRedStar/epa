/** Wo Projekte liegen: im Browser oder auf dem Server. Beide Wege haben dieselbe Schnittstelle. */
import type { GeraeteVorlage, Projekt, Wand } from '../modell/typen';
import { aufNeuenStand } from '../modell/geschosse';
import { $, toast } from './hilfen';
import * as speicher from './speicher';
import { aufraeumen, dateiHolen, dateienVon, dateiMerken, istNeuesProjekt, mitgenommene, neueProjektId, offeneDateien, projektHolen, projektMerken, projektVergessen, type Mitgenommen } from './unterwegs';
import type { Messgeraet, Schritt, VorlagenDatei } from './zustand';

export interface ProjektInfo { id: string; name: string; walls: Wand[]; raeume: number; t: number; besitzer?: string; geteilt?: boolean; bearbeiter?: string | null; nurAnsehen?: boolean; archiviert?: boolean; /** Nächste Prüfung laut letztem Protokoll */ naechste?: string | null; loeschbar?: boolean; /** Änderungen liegen noch nur auf diesem Gerät */ unterwegs?: boolean }

export interface Ablage {
  art: 'browser' | 'server';
  liste(): Promise<ProjektInfo[]>;
  laden(id: string): Promise<{ S: Projekt; step: Schritt }>;
  anlegen(S: Projekt, step: Schritt): Promise<string>;
  /** Kehrt sofort zurück; auf dem Server wird gesammelt und im Hintergrund gespeichert */
  speichern(id: string, S: Projekt, step: Schritt): void;
  /** Wartet auf ausstehende Änderungen; false, wenn etwas offen bleibt */
  sichern(): Promise<boolean>;
  /** Vor dem Schließen des Projekts: Wie `sichern`, ohne Netz genügt aber die Kopie auf dem Gerät */
  loslassen(): Promise<boolean>;
  offen(): boolean;
  loeschen(id: string): Promise<void>;
  vorlageLaden(projekt: string, id: string): Promise<VorlagenDatei | null>;
  vorlageSpeichern(projekt: string, id: string, d: VorlagenDatei): Promise<void>;
  /** Eigene Großverbraucher, gemeinsam für alle Projekte */
  geraeteVorlagen(): Promise<GeraeteVorlage[]>;
  /** Gleicher Name ersetzt die vorhandene */
  geraeteVorlageSpeichern(v: Omit<GeraeteVorlage, 'id'>): Promise<void>;
  geraeteVorlageLoeschen(id: string): Promise<void>;
  messgeraete(): Promise<Messgeraet[]>;
  /** Gleiche Seriennummer ersetzt */
  messgeraetSpeichern(g: Omit<Messgeraet, 'id'>): Promise<void>;
}

/* Browser */

interface Eintrag { id: string; user: string; t: number; S: Projekt; step: Schritt; uebernommen?: boolean }
interface Datenbank { user: string; users: string[]; projects: Eintrag[]; geraete?: GeraeteVorlage[]; messgeraete?: Messgeraet[] }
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
  loslassen: async () => true,
  offen: () => false,
  async loeschen(id) {
    const p = finden(id);
    for (const d of p ? dateienVon(p.S) : []) { localStorage.removeItem(dateiKey(d)); await speicher.vergessen(dateiKey(d)).catch(() => {}); }
    db.projects = db.projects.filter((q) => q !== p);
    dbSpeichern();
  },
  async vorlageLaden(_, id) {
    // Bis Version 0.16 lagen Vorlagen im kleineren localStorage
    try { return (await speicher.holen<VorlagenDatei>(dateiKey(id)).catch(() => undefined)) ?? JSON.parse(localStorage.getItem(dateiKey(id)) ?? 'null'); } catch { return null; }
  },
  async vorlageSpeichern(_, id, d) {
    try { await speicher.merken(dateiKey(id), d); } catch {
      try { localStorage.setItem(dateiKey(id), JSON.stringify(d)); } catch {
        toast('Die Datei ist zu groß für den Browserspeicher und bleibt nur bis zum Schließen sichtbar.');
      }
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
  messgeraete: async () => db.messgeraete ?? [],
  async messgeraetSpeichern(g) {
    db.messgeraete = [...(db.messgeraete ?? []).filter((x) => x.nr !== g.nr), { ...g, id: 'm' + Date.now() }];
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
  const body = daten === undefined ? undefined : JSON.stringify(daten);
  try {
    // Bei schlechtem Empfang hängen Anfragen sonst minutenlang. Mit Zeitgrenze bräche der Browser sie aber beim Schließen des Fensters ab.
    r = await fetch('api/' + pfad, { method: methode, keepalive, signal: keepalive ? undefined : AbortSignal.timeout((body?.length ?? 0) > 200_000 || /vorlagen/.test(pfad) ? 120_000 : 20_000), ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body }) });
    if ([502, 503, 504].includes(r.status)) throw Error('Zwischenstation ohne Server');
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
export const fensterId = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
/** Kennung vor dem Neuladen; nicht jeder Browser schickt die Freigabe beim Schließen noch ab */
const ALT = 'elektroplaner-fenster';
export const fensterMerken = () => { try { sessionStorage.setItem(ALT, fensterId); } catch { /* gesperrt */ } };
let vorher: string | null = null;
try { vorher = sessionStorage.getItem(ALT); sessionStorage.removeItem(ALT); } catch { /* gesperrt */ }
/** Holt die Sperre und gibt dafür die eigene von vor dem Neuladen frei */
export async function sperreHolen(id: string) {
  const s = await sperreRufen(id, 'holen');
  if (!s.eigen || !vorher) return s;
  await ruf('POST', `projekte/${id}/sperre`, { art: 'freigeben', fenster: vorher, ruhe: 0 });
  return sperreRufen(id, 'holen');
}
export const sperreRufen = (id: string, art: 'schauen' | 'holen' | 'halten' | 'uebernehmen' | 'freigeben', ruhe = 0, keepalive = false) =>
  ruf<Sperre>('POST', `projekte/${id}/sperre`, { art, fenster: fensterId, ruhe }, keepalive);

/** Zuletzt bestätigter Stand des offenen Projekts */
let stand: { id: string; version: number; text: string } | null = null;
let ausstehend: { id: string; text: string } | null = null, uhr: ReturnType<typeof setTimeout> | undefined, laeuft: Promise<void> | null = null;
/** Version, auf der die Anzeige beruht */
export const geladeneVersion = () => stand?.version ?? 0;
/** Wird gerufen, wenn ein Projekt wegen eines Konflikts als Kopie weiterlebt */
let umzug: (alt: string, neu: string, name: string, kopie: boolean) => Promise<void> = async () => {};
export const umzugSetzen = (f: typeof umzug) => { umzug = f; };

/** Angemeldetes Konto; ohne wird nichts auf dem Gerät abgelegt */
let email = '';
export const kontoSetzen = (e: string) => { email = e; };
/** Seit der letzten Antwort des Servers ist die Verbindung abgerissen */
export const netz = { ohne: false, /** Offene Änderungen liegen auf dem Gerät */ lokal: false };
/** Nach einer Unterbrechung, wenn nichts mehr offen ist */
export const wiederVerbunden = () => { if ($('stand').textContent === OHNE_NETZ && !ausstehend) anzeigen(''); };
const merkenLokal = (id: string, text: string, version: number, offen: boolean, bearbeiten = true) => (email ? projektMerken({ id, email, text, version, offen, bearbeiten, t: Date.now() }) : Promise.resolve(false));

/** Nach einer Unterbrechung: Sperre erneuern, auch eine eigene aus der Zeit vor dem Neuladen */
export async function sperreAuffrischen(id: string) {
  let s = await sperreRufen(id, 'holen');
  if (!s.meine && s.eigen) s = await sperreRufen(id, 'uebernehmen');
  netz.ohne = false;
  return s;
}
/** Nimmt Pläne und Fotos in ein anderes Projekt mit; übertragen werden sie danach wie jede offene Datei */
async function dateienUmziehen(alt: string, neu: string, S: Projekt) {
  for (const d of new Set(dateienVon(S))) {
    const v = (await dateiHolen(alt, d)) ?? (istNeuesProjekt(alt) ? null : await ruf<VorlagenDatei>('GET', `projekte/${alt}/vorlagen/${d}`).catch(() => null));
    if (v) await dateiMerken(neu, d, v, true);
  }
  await projektVergessen(alt);
}
async function dateienNachreichen(id: string) {
  for (const { id: d, d: v } of await offeneDateien(id)) {
    await ruf('PUT', `projekte/${id}/vorlagen/${d}`, v);
    await dateiMerken(id, d, v, false);
  }
}
const KONFLIKT = [403, 404, 409, 423];

interface Nachgeholt { fertig: number; kopien: string[]; offen: number; umgezogen?: string }
let reihe: Promise<unknown> = Promise.resolve();
/**
 * Überträgt, was ohne Netz liegen geblieben ist. Hat inzwischen jemand anderes geändert, entsteht eine Kopie.
 * `nur` beschränkt auf ein Projekt; das gerade offene speichert selbst. Läuft nie doppelt.
 */
export function nachholen(nur?: string): Promise<Nachgeholt> {
  const p = reihe.then(async () => {
    const r: Nachgeholt = { fertig: 0, kopien: [], offen: 0 };
    for (const m of await mitgenommene(email)) {
      if (!m.offen || (nur && m.id !== nur) || m.id === stand?.id) continue;
      try { r.umgezogen = await einesNachholen(m, r.kopien); r.fertig++; } catch (e) {
        r.offen++;
        const s = (e as ServerFehler).status;
        if (s === 0) netz.ohne = true;
        if (s === 0 || s === 401) break;
        toast((e as Error).message, 7000);
      }
    }
    return r;
  });
  reihe = p.catch(() => {});
  return p;
}
const alsKopie = (S: Projekt) => { S.name = S.name.slice(0, 180) + ' (Kopie)'; return S.name; };
async function einesNachholen(m: Mitgenommen, kopien: string[]): Promise<string> {
  const inhalt = JSON.parse(m.text) as { daten: Projekt; schritt: Schritt };
  if (!istNeuesProjekt(m.id)) {
    try {
      if ((await sperreAuffrischen(m.id)).meine) {
        await dateienNachreichen(m.id);
        const { version } = await ruf<{ version: number }>('PUT', 'projekte/' + m.id, { ...inhalt, version: m.version, fenster: fensterId });
        await merkenLokal(m.id, m.text, version, false);
        void sperreRufen(m.id, 'freigeben').catch(() => {});
        return m.id;
      }
    } catch (e) { if (!KONFLIKT.includes((e as ServerFehler).status)) throw e; }
    kopien.push(alsKopie(inhalt.daten));
  }
  const { id, version } = await ruf<{ id: string; version: number }>('POST', 'projekte', inhalt);
  // Ab hier gilt das neue Projekt als offen; ein zweiter Versuch legt deshalb kein weiteres an
  const neu: Mitgenommen = { ...m, id, version, text: JSON.stringify(inhalt) };
  await projektMerken(neu);
  await dateienUmziehen(m.id, id, inhalt.daten);
  return einesNachholen(neu, []);
}

const OHNE_NETZ = 'Ohne Netz: auf diesem Gerät gespeichert';
const anzeigen = (t: string, warnung = false) => { $('stand').textContent = t; $('stand').className = warnung ? 'warn' : ''; };
const packen = (S: Projekt, step: Schritt) => JSON.stringify({ daten: S, schritt: step });

function senden(): Promise<void> {
  return (laeuft ??= (async () => {
    clearTimeout(uhr);
    while (ausstehend && stand && ausstehend.id === stand.id) {
      const { id, text } = ausstehend, inhalt = JSON.parse(text) as { daten: Projekt; schritt: Schritt };
      if (text === stand.text) { ausstehend = null; await merkenLokal(id, text, stand.version, false); break; }
      netz.lokal = await merkenLokal(id, text, stand.version, true);
      if (!netz.ohne) anzeigen('Wird gespeichert …');
      /** Lebt unter neuer Kennung weiter; der nächste Durchlauf überträgt Dateien und spätere Änderungen */
      const umziehen = async (kopie: boolean) => {
        const neu = await ruf<{ id: string; version: number }>('POST', 'projekte', inhalt), spaeter = ausstehend?.text;
        stand = { id: neu.id, version: neu.version, text: '' };
        let weiter = JSON.stringify(inhalt);
        if (spaeter && spaeter !== text) {
          const s = JSON.parse(spaeter);
          s.daten.name = inhalt.daten.name;
          weiter = JSON.stringify(s);
        }
        ausstehend = { id: neu.id, text: weiter };
        await merkenLokal(neu.id, weiter, neu.version, true);
        await dateienUmziehen(id, neu.id, inhalt.daten);
        await umzug(id, neu.id, inhalt.daten.name, kopie);
      };
      try {
        if (istNeuesProjekt(id)) { await umziehen(false); netz.ohne = false; continue; }
        if (netz.ohne) await sperreAuffrischen(id);
        await dateienNachreichen(id);
        const { version } = await ruf<{ version: number }>('PUT', 'projekte/' + id, { ...inhalt, version: stand.version, fenster: fensterId });
        stand = { id, version, text };
        if (ausstehend?.text === text) { ausstehend = null; await merkenLokal(id, text, version, false); }
        anzeigen('Gespeichert');
      } catch (e) {
        let s = (e as ServerFehler).status;
        if (KONFLIKT.includes(s) && !istNeuesProjekt(id)) {
          // Fremde Änderungen nie überschreiben: den eigenen Stand als neues Projekt sichern
          alsKopie(inhalt.daten);
          try { await umziehen(true); continue; } catch (x) { s = (x as ServerFehler).status; }
        }
        if (s === 400 || s === 402 || s === 413) {
          anzeigen('Nicht gespeichert', true);
          toast((e as Error).message, 7000);
          return;
        }
        if (s === 0) netz.ohne = true;
        anzeigen(s === 0 && netz.lokal ? OHNE_NETZ : s === 401 ? 'Nicht gespeichert: Sitzung abgelaufen, bitte in einem neuen Tab anmelden' : 'Nicht gespeichert, neuer Versuch läuft', true);
        uhr = setTimeout(senden, 5000);
        return;
      }
    }
  })().finally(() => { laeuft = null; }));
}

const vomServer = async () => (await ruf<{ id: string; name: string; walls: Wand[]; raeume: number; geaendert: string; besitzer: string; eigenes: boolean; verwalten: boolean; bearbeiten: boolean; geteilt: boolean; bearbeiter: string | null; archiviert: boolean; naechste: string | null }[]>('GET', 'projekte'))
    .map((p): ProjektInfo => ({ id: p.id, name: p.name, walls: p.walls, raeume: p.raeume, t: Date.parse(p.geaendert), besitzer: p.eigenes ? undefined : p.besitzer, geteilt: p.geteilt, bearbeiter: p.bearbeiter, archiviert: p.archiviert, naechste: p.naechste, nurAnsehen: !p.bearbeiten, loeschbar: p.verwalten }));

const eintrag = (m: Mitgenommen): ProjektInfo => {
  const S = (JSON.parse(m.text) as { daten: Projekt }).daten;
  return { id: m.id, name: S.name, walls: S.walls, raeume: S.labels.length, t: m.t, nurAnsehen: !m.bearbeiten, loeschbar: istNeuesProjekt(m.id), unterwegs: m.offen };
};

export const serverAblage: Ablage = {
  art: 'server',
  liste: async () => {
    try {
      const l = await vomServer();
      netz.ohne = false;
      // Noch nicht Übertragenes nie verstecken, auch wenn der Server es nicht (mehr) kennt
      for (const m of await mitgenommene(email)) {
        if (!m.offen) continue;
        const p = l.find((x) => x.id === m.id);
        if (p) p.unterwegs = true; else l.unshift(eintrag(m));
      }
      return l;
    } catch (e) {
      if ((e as ServerFehler).status !== 0) throw e;
      netz.ohne = true;
      return (await mitgenommene(email)).map(eintrag);
    }
  },
  async laden(id) {
    const m = await projektHolen(id), lokal = () => {
      const { daten, schritt } = JSON.parse(m!.text) as { daten: Projekt; schritt: Schritt }, S = aufNeuenStand(daten);
      stand = { id, version: m!.version, text: m!.offen ? '' : packen(S, schritt) };
      ausstehend = m!.offen ? { id, text: m!.text } : null;
      netz.lokal = true;
      anzeigen(OHNE_NETZ);
      if (ausstehend) uhr = setTimeout(senden, 1000);
      return { S, step: schritt };
    };
    const meins = m?.email === email;
    // Was noch nicht übertragen ist, darf der Stand vom Server nicht überdecken
    if (meins && m.offen) return lokal();
    try {
      const p = await ruf<{ daten: Projekt; schritt: Schritt; version: number; bearbeiten: boolean }>('GET', 'projekte/' + id), S = aufNeuenStand(p.daten);
      stand = { id, version: p.version, text: packen(S, p.schritt) };
      ausstehend = null;
      anzeigen('');
      void merkenLokal(id, stand.text, p.version, false, p.bearbeiten).then(() => aufraeumen(email, id));
      return { S, step: p.schritt };
    } catch (e) {
      if ((e as ServerFehler).status !== 0 || !meins) throw e;
      netz.ohne = true;
      return lokal();
    }
  },
  async anlegen(S, step) {
    let p: { id: string; version: number };
    try { p = await ruf('POST', 'projekte', { daten: S, schritt: step }); } catch (e) {
      const id = neueProjektId(), text = packen(S, step);
      if ((e as ServerFehler).status !== 0 || !(await merkenLokal(id, text, 0, true))) throw e;
      netz.ohne = true;
      stand = { id, version: 0, text: '' };
      ausstehend = { id, text };
      anzeigen(OHNE_NETZ);
      uhr = setTimeout(senden, 5000);
      return id;
    }
    void merkenLokal(p.id, packen(S, step), p.version, false);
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
    // Gleich auf dem Gerät sichern, falls der Akku leer ist, bevor der Server antwortet
    void merkenLokal(id, text, stand.version, true);
  },
  async sichern() {
    await laeuft;
    await senden();
    return !ausstehend;
  },
  async loslassen() {
    if ((await serverAblage.sichern()) || !ausstehend) return true;
    // Ohne Netz genügt die Kopie auf dem Gerät; `nachholen` überträgt sie später
    const m = netz.ohne ? await projektHolen(ausstehend.id) : undefined;
    if (!m?.offen || m.text !== ausstehend.text) return false;
    clearTimeout(uhr);
    ausstehend = stand = null;
    anzeigen('');
    return true;
  },
  offen: () => !!ausstehend,
  loeschen: async (id) => { if (!istNeuesProjekt(id)) await ruf('DELETE', 'projekte/' + id); await projektVergessen(id); },
  async vorlageLaden(projekt, id) {
    // Dateien ändern sich unter ihrer Kennung nicht, die Kopie auf dem Gerät gilt also immer
    const da = await dateiHolen(projekt, id);
    if (da) return da;
    try {
      const d = await ruf<VorlagenDatei>('GET', `projekte/${projekt}/vorlagen/${id}`);
      if (email) void dateiMerken(projekt, id, d, false);
      return d;
    } catch (e) {
      if ([0, 404].includes((e as ServerFehler).status)) return null;
      throw e;
    }
  },
  async vorlageSpeichern(projekt, id, d) {
    if (istNeuesProjekt(projekt)) { await dateiMerken(projekt, id, d, true); return; }
    try {
      await ruf('PUT', `projekte/${projekt}/vorlagen/${id}`, d);
      if (email) void dateiMerken(projekt, id, d, false);
    } catch (e) {
      if ((e as ServerFehler).status !== 0 || !(await dateiMerken(projekt, id, d, true))) throw e;
      netz.ohne = true;
    }
  },
  geraeteVorlagen: () => ruf<GeraeteVorlage[]>('GET', 'geraetevorlagen'),
  geraeteVorlageSpeichern: async (v) => { await ruf('POST', 'geraetevorlagen', v); },
  geraeteVorlageLoeschen: async (id) => { await ruf('DELETE', 'geraetevorlagen/' + id); },
  // Beim Messen fehlt oft das Netz, deshalb bleibt die letzte Liste auf dem Gerät
  async messgeraete() {
    try {
      const l = await ruf<Messgeraet[]>('GET', 'messgeraete');
      if (email) void speicher.merken('messgeraete/' + email, l).catch(() => {});
      return l;
    } catch (e) { return (await speicher.holen<Messgeraet[]>('messgeraete/' + email).catch(() => undefined)) ?? Promise.reject(e); }
  },
  messgeraetSpeichern: async (g) => { await ruf('POST', 'messgeraete', g); },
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
      for (const d of dateienVon(p.S)) {
        const v = await browserAblage.vorlageLaden(p.id, d);
        if (v) await ruf('PUT', `projekte/${id}/vorlagen/${d}`, v);
      }
      p.uebernommen = true;
      n++;
    } catch (e) { fehler.push(`${p.S.name}: ${(e as Error).message}`); }
  }
  dbSpeichern();
  return { n, fehler };
}
