/** Freiwilliger Nachweis außerhalb des Servers: Zeitstempel nach RFC 3161. Übertragen wird nur die Prüfsumme, nie ein Inhalt. */
const SHA256 = Buffer.from('300d06096086480165030402010500', 'hex');

export function anfrageBauen(summe: string): Buffer {
  const hash = Buffer.from(summe, 'hex'), abdruck = Buffer.concat([Buffer.from([0x30, SHA256.length + 2 + hash.length]), SHA256, Buffer.from([0x04, hash.length]), hash]);
  const inhalt = Buffer.concat([Buffer.from([0x02, 1, 1]), abdruck, Buffer.from([0x01, 1, 0xff])]);
  return Buffer.concat([Buffer.from([0x30, inhalt.length]), inhalt]);
}
/** Antwort im Rohformat; ob sie echt ist, prüft zum Beispiel `openssl ts -verify` */
export async function zeitstempelHolen(url: string, summe: string): Promise<Buffer> {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/timestamp-query' }, body: new Uint8Array(anfrageBauen(summe)), signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw Error(`Zeitstempeldienst antwortet mit ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer());
  if (b.length > 100_000 || !b.includes(Buffer.from(summe, 'hex'))) throw Error('Die Antwort des Zeitstempeldienstes passt nicht zur Anfrage');
  return b;
}
