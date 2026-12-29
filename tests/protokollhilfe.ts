/** Vollständig ausgefülltes und unterschriebenes Prüfprotokoll für Tests */
import regelDatei from '../public/regeln/regeln.json' with { type: 'json' };
import { protokollAnlegen } from '../src/modell/protokoll';
import { VORGABE } from '../src/modell/datennetz';
import { netzVerbinden } from '../src/modell/netz';
import { beispielProjekt, neueId } from '../src/modell/projekt';
import { strecken, streckenVorschlag } from '../src/rechnen/datenmessung';
import type { Messwerte, Netzgeraet, Projekt, Protokoll } from '../src/modell/typen';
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

const dazu = (S: Projekt, k: Netzgeraet['k'], mehr: Partial<Netzgeraet>) => { const n: Netzgeraet = { id: neueId(S), k, w: S.walls[0].id, s: 1, d: 1, h: 0.3, ...mehr }; (S.netz ??= []).push(n); return n; };
/** Verteiler, Doppeldose und Glasfaserdose mit zwei Faserpaaren */
export const datenPlan = () => { const S = beispielProjekt(); S.netzkabel = { ...VORGABE }; dazu(S, 'patch', { h: 1.4, geerdet: true }); dazu(S, 'daten', { s: 2, ports: 2 }); dazu(S, 'lwl', { s: 3 }); netzVerbinden(S); return S; };
export function fertigesDatenprotokoll(S: Projekt, regeln = r): Protokoll {
  const x = protokollAnlegen(S, 'daten', [], '2026-12-29', streckenVorschlag(S, regeln));
  Object.assign(x.angaben, { auftraggeber: 'Muster', ort: 'Musterweg 1', grundlage: 'Ausgabe laut Betrieb', klasse: 'Cat 6A', wellenlaenge: '1310 nm', urteil: 'ohne' });
  for (const q of pruefpunkte(S, allesRechnen(S, regeln), 'daten')) x.punkte[q.k] = { e: 'ok' };
  x.messgeraete = [{ name: 'Testgerät', nr: 'N1', bis: '2027-01-01' }];
  x.messung = Object.fromEntries(strecken(S, regeln).map((k): [string, Messwerte] => [k.k, k.lwl ? { werte: { laenge: 12, daempfung1: 0.4, daempfung2: 0.5 }, verdrahtung: 'ok' } : { werte: { laenge: 12, reserve: 4.2 }, verdrahtung: 'ok', geraet: 'ok' }]));
  x.unterschriften = [{ k: 'pruefer', name: 'Pia', quali: 'Elektromeisterin', zeit: '2026-12-29T10:00:00.000Z', striche: [[10, 10, 200, 100]], summe: inhaltSumme(S, x, regeln) }];
  return x;
}
