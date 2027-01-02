/** Zweiter Faktor mit Einmalcodes aus einer Authenticator-App (TOTP nach RFC 6238) und Ersatzcodes zum Aufschreiben. */
import { createHmac, randomBytes } from 'node:crypto';
import type { Abfrage } from './datenbank';
import { gleich, pruefsumme } from './geheimnis';

const ZEICHEN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', SEKUNDEN = 30, ERSATZCODES = 10;

export function base32(b: Uint8Array) {
  const bits = [...b].map((x) => x.toString(2).padStart(8, '0')).join('');
  return (bits.match(/.{1,5}/g) ?? []).map((x) => ZEICHEN[parseInt(x.padEnd(5, '0'), 2)]).join('');
}
export function vonBase32(s: string) {
  const bits = [...s].map((x) => ZEICHEN.indexOf(x).toString(2).padStart(5, '0')).join('');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((x) => parseInt(x, 2)));
}
export const neuesGeheimnis = () => base32(randomBytes(20));
export const zaehlerJetzt = () => Math.floor(Date.now() / 1000 / SEKUNDEN);
export function einmalcode(geheimnis: string, zaehler: number) {
  const z = Buffer.alloc(8);
  z.writeBigUInt64BE(BigInt(zaehler));
  const h = createHmac('sha1', vonBase32(geheimnis)).update(z).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1e6).padStart(6, '0');
}
/** Zeitabschnitt, zu dem der Code passt. Je einer davor und danach gilt auch, weil Uhren abweichen. */
export const passenderZaehler = (geheimnis: string, code: string, jetzt = zaehlerJetzt()) => [jetzt, jetzt - 1, jetzt + 1].find((n) => gleich(einmalcode(geheimnis, n), code));
/** Liest jede Kamera-App, die Einmalcodes kennt */
export const einrichtungsAdresse = (geheimnis: string, email: string) => `otpauth://totp/${encodeURIComponent('Elektroplaner:' + email)}?secret=${geheimnis}&issuer=Elektroplaner`;

export const codeLesen = (v: unknown) => (typeof v === 'string' ? v.replace(/[\s-]/g, '').toUpperCase().slice(0, 20) : '');

/** Prüft Einmalcode oder Ersatzcode und verbraucht ihn: Jeder gilt nur einmal, auch bei zwei gleichzeitigen Versuchen. */
export async function codeStimmt(a: Abfrage, nutzer: string, geheimnis: string, roh: unknown) {
  const code = codeLesen(roh);
  if (/^\d{6}$/.test(code)) {
    const n = passenderZaehler(geheimnis, code);
    return n !== undefined && (await a.q('UPDATE nutzer SET zf_zaehler = $2 WHERE id = $1 AND zf_zaehler < $2 RETURNING 1', [nutzer, n])).length > 0;
  }
  return (await a.q('DELETE FROM zweitfaktor_code WHERE nutzer_id = $1 AND hash = $2 RETURNING 1', [nutzer, pruefsumme(code)])).length > 0;
}
/** Ersetzt alle bisherigen Ersatzcodes. Gespeichert werden nur Prüfsummen. */
export async function ersatzcodesAnlegen(a: Abfrage, nutzer: string) {
  await a.q('DELETE FROM zweitfaktor_code WHERE nutzer_id = $1', [nutzer]);
  const codes = Array.from({ length: ERSATZCODES }, () => base32(randomBytes(10)).slice(0, 10));
  for (const c of codes) await a.q('INSERT INTO zweitfaktor_code VALUES ($1, $2)', [nutzer, pruefsumme(c)]);
  return codes.map((c) => `${c.slice(0, 5)}-${c.slice(5)}`);
}
export async function zweitfaktorAus(a: Abfrage, nutzer: string) {
  await a.q('UPDATE nutzer SET zf_geheim = NULL, zf_neu = NULL WHERE id = $1', [nutzer]);
  await a.q('DELETE FROM zweitfaktor_code WHERE nutzer_id = $1', [nutzer]);
}
