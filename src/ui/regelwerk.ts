/** Welche Grenzwerte gelten: die freigegebene Fassung der Firma, sonst die Regeldatei des Servers. */
import { ABSCHNITTE, istDabei, wieVorlage, type Regeldaten } from '../rechnen/regelfelder';
import { sha256 } from '../modell/summe';
import { kanonisch } from '../rechnen/protokoll';
import { regelnPruefen } from '../rechnen/regeln';
import { ruf } from './ablage';
import * as speicher from './speicher';
import { z, zeichnen } from './zustand';

let quelle = '', lauf = 0;
async function firmenwerte(email: string): Promise<unknown> {
  const k = 'regeln/' + email;
  try {
    const { daten } = await ruf<{ daten: unknown }>('GET', 'regeln');
    // Ohne Netz soll mit denselben Werten weitergerechnet werden, auch wenn es keine eigenen sind
    void speicher.merken(k, { daten }).catch(() => {});
    return daten;
  } catch {
    const m = await speicher.holen<{ daten: unknown }>(k).catch(() => undefined);
    if (!m) throw Error('Die Grenzwerte Ihrer Firma sind nicht erreichbar. Bitte einmal mit Verbindung zum Server öffnen.');
    return m.daten;
  }
}
/** Richtwerte liegen nur auf diesem Gerät und gelten, solange die Firma keine eigenen freigegeben hat */
const richtKey = () => 'elektroplaner-richtwerte' + (z.ablage.art === 'server' && z.konto?.email ? '/' + z.konto.email : '');
export const richtwerteLesen = (): Regeldaten | null => { try { const x = JSON.parse(localStorage.getItem(richtKey()) ?? 'null'); return x && typeof x === 'object' ? x : null; } catch { return null; } };
export function richtwerteSetzen(d: Regeldaten | null) {
  if (!d) return localStorage.removeItem(richtKey());
  // Ganz leeres Erdreich ist erlaubt, dann prüft die App dort nichts
  const x = structuredClone(d), s = x.strombelastbarkeit as Record<string, { zweiAdern?: unknown[]; dreiAdern?: unknown[] }>, D = s?.D;
  if (D && [...(D.zweiAdern ?? []), ...(D.dreiAdern ?? [])].every((v) => v == null)) delete s.D;
  const { freigabe, stand, ...rest } = x;
  localStorage.setItem(richtKey(), JSON.stringify({ ...rest, quelle: rest.quelle || 'Eigene Richtwerte ohne Angabe der Herkunft', platzhalter: true, richtwerte: true }));
}
export async function regeldatei(): Promise<Regeldaten> {
  const antwort = await fetch('regeln/regeln.json', { cache: 'no-cache' });
  if (!antwort.ok) throw Error(`Regeldatei nicht gefunden (${antwort.status}).`);
  return antwort.json();
}
/** Angaben, die noch wie in den mitgelieferten Platzhaltern dastehen */
export const erfundene = (d: Regeldaten, datei: Regeldaten) => (datei.platzhalter ? ABSCHNITTE.filter((a) => a.k !== 'anmeldung' && istDabei(d, a)).reduce((n, a) => n + wieVorlage(d, datei, a).length, 0) : 0);

/** Zur Laufzeit geladen, damit sich Grenzwerte ohne neuen Build austauschen lassen */
export async function regelnLaden() {
  const n = ++lauf, email = z.ablage.art === 'server' ? z.konto?.email ?? '' : '';
  // Nie mit den Werten der vorigen Quelle weiterrechnen
  if (quelle !== email) { quelle = email; z.regeln = null; z.regelSumme = z.regelFehler = ''; }
  let regeln: typeof z.regeln = null, fehler = '', erfunden = 0;
  try {
    let x = email ? await firmenwerte(email) : null;
    if (!x) {
      const datei = await regeldatei(), eigene = datei.platzhalter ? richtwerteLesen() : null;
      x = eigene ?? datei;
      if (eigene) erfunden = erfundene(eigene, datei);
    }
    regeln = regelnPruefen(x);
  } catch (e) { fehler = e instanceof SyntaxError ? 'Regeldatei: kein gültiges JSON.' : (e as Error).message; }
  if (n !== lauf) return;
  z.regeln = regeln;
  z.regelSumme = regeln ? sha256(JSON.stringify(kanonisch(regeln))) : '';
  z.regelFehler = fehler;
  z.nochErfunden = erfunden;
  if (z.P) zeichnen();
}
