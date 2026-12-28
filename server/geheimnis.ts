/** Passwörter und Zufallsschlüssel. In der Datenbank liegen nur Prüfsummen. */
import { createHash, randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

const KOSTEN: ScryptOptions = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const ableiten = (passwort: string, salz: Buffer) => new Promise<Buffer>((ok, nein) =>
  scrypt(passwort.normalize('NFKC'), salz, 32, KOSTEN, (e, k) => (e ? nein(e) : ok(k))));

export async function passwortHash(passwort: string) {
  const salz = randomBytes(16);
  return `scrypt1$${salz.toString('base64')}$${(await ableiten(passwort, salz)).toString('base64')}`;
}
/** Ohne Hash wird trotzdem gerechnet, damit die Antwortzeit nicht verrät, ob es das Konto gibt. */
export async function passwortStimmt(passwort: string, hash: string | undefined) {
  const [art, salz, soll] = (hash ?? '').split('$');
  const ist = await ableiten(passwort, Buffer.from(salz || 'AAAAAAAAAAAAAAAAAAAAAA==', 'base64'));
  const ziel = Buffer.from(soll ?? '', 'base64');
  return art === 'scrypt1' && ziel.length === ist.length && timingSafeEqual(ist, ziel);
}
export const neuerSchluessel = () => randomBytes(32).toString('base64url');
export const pruefsumme = (s: string) => createHash('sha256').update(s).digest('hex');
export const gleich = (a: string, b: string) => timingSafeEqual(Buffer.from(pruefsumme(a)), Buffer.from(pruefsumme(b)));

/** Bremst Rateversuche: höchstens `max` Fehlversuche je Schlüssel und Zeitfenster */
export class Bremse {
  private eintraege = new Map<string, { n: number; bis: number }>();
  constructor(private max: number, private fenster = 15 * 60_000) {}
  gesperrt(k: string) {
    const e = this.eintraege.get(k);
    return !!e && e.bis > Date.now() && e.n >= this.max;
  }
  fehlversuch(k: string) {
    const jetzt = Date.now(), e = this.eintraege.get(k);
    if (this.eintraege.size > 10_000) for (const [x, y] of this.eintraege) if (y.bis <= jetzt) this.eintraege.delete(x);
    if (e && e.bis > jetzt) e.n++; else this.eintraege.set(k, { n: 1, bis: jetzt + this.fenster });
  }
  frei(k: string) { this.eintraege.delete(k); }
}
