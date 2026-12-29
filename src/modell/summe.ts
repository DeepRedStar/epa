/** SHA-256 ohne WebCrypto: Das gibt es in Browsern nur mit HTTPS, die Prüfsumme wird aber überall gebraucht. */
const K: number[] = [], H0: number[] = [];
for (let n = 2; K.length < 64; n++) {
  let prim = true;
  for (let i = 2; i * i <= n; i++) if (n % i === 0) { prim = false; break; }
  if (!prim) continue;
  const bruch = (x: number) => ((x - Math.floor(x)) * 2 ** 32) | 0;
  if (H0.length < 8) H0.push(bruch(Math.sqrt(n)));
  K.push(bruch(Math.cbrt(n)));
}
const dreh = (x: number, n: number) => (x >>> n) | (x << (32 - n));

export function sha256(text: string): string {
  const roh = new TextEncoder().encode(text), n = roh.length, daten = new Uint8Array(((n + 72) >> 6) << 6);
  daten.set(roh);
  daten[n] = 128;
  const sicht = new DataView(daten.buffer), h = [...H0], w = new Int32Array(64);
  sicht.setUint32(daten.length - 8, Math.floor(n / 2 ** 29));
  sicht.setUint32(daten.length - 4, (n * 8) >>> 0);
  for (let p = 0; p < daten.length; p += 64) {
    for (let i = 0; i < 16; i++) w[i] = sicht.getInt32(p + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2];
      w[i] = (w[i - 16] + (dreh(a, 7) ^ dreh(a, 18) ^ (a >>> 3)) + w[i - 7] + (dreh(b, 17) ^ dreh(b, 19) ^ (b >>> 10))) | 0;
    }
    let [a, b, c, d, e, f, g, i7] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (i7 + (dreh(e, 6) ^ dreh(e, 11) ^ dreh(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((dreh(a, 2) ^ dreh(a, 13) ^ dreh(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      i7 = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, i7].forEach((x, i) => { h[i] = (h[i] + x) | 0; });
  }
  return h.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
