/** Vollständig ausgefülltes und unterschriebenes Prüfprotokoll für Tests */
import regelDatei from '../public/regeln/regeln.json' with { type: 'json' };
import { protokollAnlegen } from '../src/modell/protokoll';
import type { Projekt, Protokoll } from '../src/modell/typen';
import { allesRechnen, inhaltSumme, kreiszeilen, messfelder, pruefpunkte, umfangVorschlag } from '../src/rechnen/protokoll';
import { regelnPruefen } from '../src/rechnen/regeln';

const r = regelnPruefen(regelDatei);
export function fertigesProtokoll(S: Projekt, regeln = r): Protokoll {
  const p = allesRechnen(S, regeln), x = protokollAnlegen(S, 'pruefung', umfangVorschlag(S, p), '2026-12-29');
  Object.assign(x.angaben, { auftraggeber: 'Muster', ort: 'Musterweg 1', grundlage: 'Ausgabe laut Betrieb', urteil: 'ohne' });
  for (const q of pruefpunkte(S, p, 'pruefung')) x.punkte[q.k] = { e: 'ok' };
  x.messgeraete = [{ name: 'Testgerät', nr: 'S1', bis: '2027-01-01' }];
  x.messung = {};
  for (const k of kreiszeilen(S, p, regeln)) x.messung[k.wurzel] = { werte: Object.fromEntries(messfelder(k).map((g) => [g, { schutzleiter: 0.5, isolation: 200, schleife: 0.4, kurzschluss: 550, fiZeit: 20, fiStrom: 22, spannungsfall: 1 }[g]])), ...(k.dreiphasig ? { drehfeld: 'rechts' as const } : {}) };
  x.unterschriften = [{ k: 'pruefer', name: 'Pia', quali: 'Elektromeisterin', zeit: '2026-12-29T10:00:00.000Z', striche: [[10, 10, 200, 100]], summe: inhaltSumme(S, x, regeln) }];
  return x;
}
