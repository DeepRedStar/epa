/** E-Mail-Versand über einen SMTP-Server des Betreibers. */
import { createTransport } from 'nodemailer';

export type Senden = (an: string, betreff: string, text: string) => Promise<void>;

/** Zugangsdaten nie unverschlüsselt senden, außer der Betreiber legt es in der Adresse anders fest */
export function smtpAdresse(adresse: string) {
  const u = new URL(adresse);
  if (!['smtp:', 'smtps:'].includes(u.protocol)) throw Error('SMTP_URL muss mit smtp:// oder smtps:// beginnen.');
  if (u.protocol === 'smtp:' && u.username && !u.searchParams.has('requireTLS') && !u.searchParams.has('ignoreTLS')) u.searchParams.set('requireTLS', 'true');
  return u.toString();
}

export function postErstellen(adresse: string, absender: string): Senden {
  const t = createTransport(smtpAdresse(adresse));
  t.verify().then(() => console.log('E-Mail-Versand bereit.'), (e: Error) => console.error('E-Mail-Versand nicht möglich:', e.message));
  // Empfänger als Objekt, damit eine Adresse nie als mehrere gelesen wird
  return async (an, betreff, text) => { await t.sendMail({ from: absender, to: { name: '', address: an }, subject: betreff, text }); };
}
