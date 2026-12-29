/** Welche Grenzwerte gelten: die freigegebene Fassung der Firma, sonst die Regeldatei des Servers. */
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
/** Zur Laufzeit geladen, damit sich Grenzwerte ohne neuen Build austauschen lassen */
export async function regelnLaden() {
  const n = ++lauf, email = z.ablage.art === 'server' ? z.konto?.email ?? '' : '';
  // Nie mit den Werten der vorigen Quelle weiterrechnen
  if (quelle !== email) { quelle = email; z.regeln = null; z.regelSumme = z.regelFehler = ''; }
  let regeln: typeof z.regeln = null, fehler = '';
  try {
    let x = email ? await firmenwerte(email) : null;
    if (!x) {
      const antwort = await fetch('regeln/regeln.json', { cache: 'no-cache' });
      if (!antwort.ok) throw Error(`Regeldatei nicht gefunden (${antwort.status}).`);
      x = await antwort.json();
    }
    regeln = regelnPruefen(x);
  } catch (e) { fehler = e instanceof SyntaxError ? 'Regeldatei: kein gültiges JSON.' : (e as Error).message; }
  if (n !== lauf) return;
  z.regeln = regeln;
  z.regelSumme = regeln ? sha256(JSON.stringify(kanonisch(regeln))) : '';
  z.regelFehler = fehler;
  if (z.P) zeichnen();
}
