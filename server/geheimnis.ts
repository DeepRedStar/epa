/** Passwörter und Zufallsschlüssel. In der Datenbank liegen nur Prüfsummen. */
import { createHash, randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import { isIP } from 'node:net';

const KOSTEN: ScryptOptions = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
/** Eine Berechnung braucht 32 MB und viel Rechenzeit. Mehr als zwei zugleich würden den Server für alle anderen bremsen. */
const ZUGLEICH = 2, WARTEND = 200;
const schlange: (() => void)[] = [];
let laufend = 0;
/** Zu viele Anmeldungen auf einmal */
export class Ausgelastet extends Error {}
async function ableiten(passwort: string, salz: Buffer) {
  if (laufend < ZUGLEICH) laufend++;
  else if (schlange.length >= WARTEND) throw new Ausgelastet('Der Server ist gerade ausgelastet. Bitte gleich noch einmal versuchen.');
  // Wer fertig ist, gibt seinen Platz direkt weiter
  else await new Promise<void>((ok) => schlange.push(ok));
  try {
    return await new Promise<Buffer>((ok, nein) => scrypt(passwort.normalize('NFKC'), salz, 32, KOSTEN, (e, k) => (e ? nein(e) : ok(k))));
  } finally { const naechster = schlange.shift(); if (naechster) naechster(); else laufend--; }
}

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

/** Ein Anschluss mit IPv6 hat unzählige Adressen, gemeinsam ist ihnen die vordere Hälfte. */
export function anschluss(adresse: string) {
  const a = adresse.replace(/^\[([^\]]*)\].*$/, '$1').replace(/%.*$/, '').replace(/^(\d+\.\d+\.\d+\.\d+):\d+$/, '$1').toLowerCase(), v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(a)?.[1];
  if (v4 || isIP(a) !== 6) return v4 ?? a.slice(0, 64);
  const [vorn, hinten] = a.split('::'), l = vorn ? vorn.split(':') : [], r = hinten ? hinten.split(':') : [];
  const alle = hinten === undefined ? l : [...l, ...Array<string>(Math.max(0, 8 - l.length - r.length)).fill('0'), ...r];
  return alle.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

/**
 * Bremst Rateversuche: höchstens `max` je Schlüssel und Zeitfenster. Gezählt wird vor der Prüfung,
 * sonst rutschen gleichzeitige Versuche durch. War einer berechtigt, gibt `zurueck` ihn wieder frei.
 */
export class Bremse {
  private eintraege = new Map<string, { n: number; bis: number }>();
  constructor(private max: number, private fenster = 15 * 60_000) {}
  gesperrt(k: string) {
    const e = this.eintraege.get(k);
    return !!e && e.bis > Date.now() && e.n >= this.max;
  }
  zaehlen(k: string) {
    const jetzt = Date.now(), e = this.eintraege.get(k);
    if (e && e.bis > jetzt) { e.n++; return; }
    if (this.eintraege.size >= 10_000) {
      for (const [x, y] of this.eintraege) if (y.bis <= jetzt) this.eintraege.delete(x);
      // Der Speicher bleibt begrenzt; zuerst gehen die ältesten Einträge
      for (const x of this.eintraege.keys()) { if (this.eintraege.size < 10_000) break; this.eintraege.delete(x); }
    }
    this.eintraege.delete(k);
    this.eintraege.set(k, { n: 1, bis: jetzt + this.fenster });
  }
  zurueck(k: string) { const e = this.eintraege.get(k); if (e && --e.n <= 0) this.eintraege.delete(k); }
  frei(k: string) { this.eintraege.delete(k); }
}
